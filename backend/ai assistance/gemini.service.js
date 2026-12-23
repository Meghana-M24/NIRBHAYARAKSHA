import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

const GEMINI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';
// Bounded ceiling: fail clearly instead of hanging indefinitely on upstream
// slowness. Safe phase-level logs distinguish connection, headers, and body.
const REQUEST_TIMEOUT_MS = 30_000;
// The system prompt asks for replies under 150 words (~200 tokens).
const MAX_OUTPUT_TOKENS = 512;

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

const MINIMAL_THINKING_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-helium',
]);
const GEMINI_3_OR_4_MODEL_PATTERN = /^gemini-(3|4)([.-]|$)/;
const SAFE_ERROR_CODE_PATTERN = /^[A-Z0-9_]{1,64}$/;

function safeErrorCode(value) {
  return typeof value === 'string' &&
    SAFE_ERROR_CODE_PATTERN.test(value)
    ? value
    : undefined;
}

function buildGenerationConfig(model) {
  const generationConfig = {
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  };

  // These models support MINIMAL thinking for low latency. Other Gemini 3/4
  // models use their provider defaults; older models use a fixed temperature.
  if (MINIMAL_THINKING_MODELS.has(model)) {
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

async function callGemini(url, contents, context) {
  const controller = new AbortController();
  const startedAt = Date.now();
  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );
  let headersReceivedAt = null;

  try {
    const response = await fetch(url, {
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

    headersReceivedAt = Date.now();
    const headersMs = headersReceivedAt - startedAt;

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      const diagnostics = {
        requestId: context.requestId,
        model: config.geminiModel,
        status: response.status,
        errorStatus: safeErrorCode(errorBody?.error?.status),
        errorReason: safeErrorCode(
          errorBody?.error?.details?.[0]?.reason
        ),
        headersMs,
        elapsedMs: Date.now() - startedAt,
      };

      logger.warn('Gemini upstream error', diagnostics);

      const error = new Error(
        `Gemini request failed with status ${response.status}` +
          (diagnostics.errorStatus
            ? `: ${diagnostics.errorStatus}`
            : '')
      );
      error.code = 'AI_UPSTREAM_ERROR';
      error.status = response.status;
      error.thoughtSignatureRejected = /thought[_ ]?signature/i.test(
        errorBody?.error?.message ?? ''
      );
      error.diagnostics = diagnostics;
      throw error;
    }

    const body = await response.json();

    logger.info('Gemini response received', {
      requestId: context.requestId,
      model: config.geminiModel,
      status: response.status,
      headersMs,
      elapsedMs: Date.now() - startedAt,
    });

    return body;
  } catch (error) {
    if (error?.name === 'AbortError') {
      const phase = headersReceivedAt
        ? 'response_body'
        : 'connection_or_headers';
      const diagnostics = {
        requestId: context.requestId,
        model: config.geminiModel,
        phase,
        elapsedMs: Date.now() - startedAt,
      };

      logger.error('Gemini request timed out', diagnostics);

      const wrapped = new Error(
        `Gemini request timed out after ${REQUEST_TIMEOUT_MS}ms`
      );
      wrapped.code = 'AI_TIMEOUT';
      wrapped.diagnostics = diagnostics;
      throw wrapped;
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function isGeminiConfigured() {
  return config.hasGemini;
}

export async function askGemini(message, history = [], options = {}) {
  if (!config.hasGemini) {
    const error = new Error('Gemini API key is not configured');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const context = { requestId: options.requestId };
  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(
    config.geminiModel
  )}:generateContent`;

  logger.debug('Gemini request started', {
    requestId: context.requestId,
    model: config.geminiModel,
    generationConfig: buildGenerationConfig(config.geminiModel),
  });

  try {
    let body;

    try {
      body = await callGemini(
        url,
        buildContents(message, history),
        context
      );
    } catch (error) {
      // Gemini 3 with MINIMAL thinking requires thought signatures for
      // multi-turn content. If the upstream rejects history without them,
      // retry once with the prior turns flattened into a single user turn.
      const retryAsSingleTurn =
        error?.code === 'AI_UPSTREAM_ERROR' &&
        error.status === 400 &&
        error.thoughtSignatureRejected &&
        history.length > 0;

      if (!retryAsSingleTurn) {
        throw error;
      }

      logger.info('Gemini retrying with single-turn history', {
        requestId: context.requestId,
        model: config.geminiModel,
        reason: 'thought_signature_required',
      });

      body = await callGemini(
        url,
        buildSingleTurnContents(message, history),
        context
      );
    }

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
    if (error?.code) {
      throw error;
    }

    logger.error('Gemini request failed', {
      requestId: context.requestId,
      model: config.geminiModel,
      errorName: error?.name,
    });

    const wrapped = new Error('Gemini request failed');
    wrapped.code = 'AI_REQUEST_FAILED';
    wrapped.cause = error;
    throw wrapped;
  }
}
