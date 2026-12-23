import { config } from '../config/env.js';

const GEMINI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';
// Gemini 3.x Flash can occasionally take longer than 10s to respond,
// especially with thinking enabled or on a cold network connection.
const REQUEST_TIMEOUT_MS = 30_000;

const SYSTEM_PROMPT = [
  "You are the NIRBHAYARAKSHA safety assistant.",
  'Give brief, calm, practical, non-judgmental safety guidance.',
  'Keep replies under 150 words.',
  'Never ask for or repeat passwords, PINs, exact home addresses, or other sensitive personal data.',
  'If the user describes immediate danger, tell them to contact local emergency services right away and use the app SOS feature.',
  'You cannot call anyone, send messages, share location, or perform app actions. Say so if asked.',
].join(' ');

const GEMINI_ROLE_BY_APP_ROLE = Object.freeze({
  user: 'user',
  assistant: 'model',
});

const MINIMAL_THINKING_MODEL = 'gemini-3.6-flash';
const GEMINI_3_OR_4_MODEL_PATTERN = /^gemini-(3|4)([.-]|$)/;

function buildGenerationConfig(model) {
  const generationConfig = {
    maxOutputTokens: 1024,
  };

  // Only gemini-3.6-flash currently supports MINIMAL thinking. Other
  // Gemini 3/4 models use their provider defaults and would reject an
  // unsupported thinking level.
  if (model === MINIMAL_THINKING_MODEL) {
    generationConfig.thinkingConfig = {
      thinkingLevel: 'MINIMAL',
    };
  } else if (!GEMINI_3_OR_4_MODEL_PATTERN.test(model)) {
    generationConfig.temperature = 0.4;
  }

  return generationConfig;
}

function buildContents(message, history) {
  const contents = [];

  for (const entry of history) {
    const role = GEMINI_ROLE_BY_APP_ROLE[entry?.role];
    const text =
      typeof entry?.text === 'string' ? entry.text.trim() : '';

    if (!role || !text) {
      continue;
    }

    const last = contents[contents.length - 1];

    if (last?.role === role) {
      last.parts[0].text = `${last.parts[0].text}\n\n${text}`;
      continue;
    }

    contents.push({ role, parts: [{ text }] });
  }

  // Gemini conversations should start with a user turn. Drop the local
  // assistant greeting or any other leading model-only context.
  while (contents.length > 0 && contents[0].role !== 'user') {
    contents.shift();
  }

  const last = contents[contents.length - 1];

  if (last?.role === 'user') {
    last.parts[0].text = `${last.parts[0].text}\n\n${message}`;
  } else {
    contents.push({ role: 'user', parts: [{ text: message }] });
  }

  return contents;
}

function buildSingleTurnContents(message, history) {
  const lines = [];

  for (const entry of history) {
    const role = GEMINI_ROLE_BY_APP_ROLE[entry?.role];
    const text =
      typeof entry?.text === 'string' ? entry.text.trim() : '';

    if (!role || !text) {
      continue;
    }

    if (lines.length === 0 && role === 'model') {
      continue;
    }

    lines.push(`${role === 'user' ? 'User' : 'Assistant'}: ${text}`);
  }

  lines.push(`User: ${message}`);

  return [{ role: 'user', parts: [{ text: lines.join('\n\n') }] }];
}

async function readErrorDetail(response) {
  try {
    const body = await response.json();
    return body?.error?.message ?? '';
  } catch {
    return '';
  }
}

async function callGemini(url, contents) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents,
        generationConfig: buildGenerationConfig(config.geminiModel),
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export function isGeminiConfigured() {
  return config.hasGemini;
}

export async function askGemini(message, history = []) {
  if (!config.hasGemini) {
    const error = new Error('Gemini API key is not configured');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(
    config.geminiModel
  )}:generateContent`;

  try {
    let response = await callGemini(
      url,
      buildContents(message, history)
    );

    let detail = response.ok ? '' : await readErrorDetail(response);

    if (!response.ok) {
      // Gemini 3 with MINIMAL thinking requires thought signatures for
      // multi-turn content. If the upstream rejects history without them,
      // retry once with the prior turns flattened into a single user turn.
      const retryAsSingleTurn =
        response.status === 400 &&
        /thought[_ ]?signature/i.test(detail) &&
        history.length > 0;

      if (retryAsSingleTurn) {
        response = await callGemini(
          url,
          buildSingleTurnContents(message, history)
        );
        detail = response.ok ? '' : await readErrorDetail(response);
      }
    }

    if (!response.ok) {
      const error = new Error(
        `Gemini request failed with status ${response.status}` +
          (detail ? `: ${detail}` : '')
      );
      error.code = 'AI_UPSTREAM_ERROR';
      error.status = response.status;
      throw error;
    }

    const body = await response.json();
    const reply = (body?.candidates?.[0]?.content?.parts ?? [])
      .filter(
        (part) =>
          typeof part?.text === 'string' && part.thought !== true
      )
      .map((part) => part.text)
      .join('\n')
      .trim();

    if (!reply) {
      const error = new Error('Gemini returned an empty response');
      error.code = 'AI_EMPTY_RESPONSE';
      throw error;
    }

    return reply;
  } catch (error) {
    if (error?.name === 'AbortError') {
      const wrapped = new Error(
        `Gemini request timed out after ${REQUEST_TIMEOUT_MS}ms`
      );
      wrapped.code = 'AI_TIMEOUT';
      throw wrapped;
    }

    if (error?.code) {
      throw error;
    }

    const wrapped = new Error('Gemini request failed');
    wrapped.code = 'AI_REQUEST_FAILED';
    wrapped.cause = error;
    throw wrapped;
  }
}
