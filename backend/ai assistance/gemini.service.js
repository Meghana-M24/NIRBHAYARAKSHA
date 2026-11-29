import { config } from '../config/env.js';

const GEMINI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 10_000;

const SYSTEM_PROMPT = [
  "You are the NIRBHAYARAKSHA safety assistant.",
  'Give brief, calm, practical, non-judgmental safety guidance.',
  'Keep replies under 150 words.',
  'Never ask for or repeat passwords, PINs, exact home addresses, or other sensitive personal data.',
  'If the user describes immediate danger, tell them to contact local emergency services right away and use the app SOS feature.',
  'You cannot call anyone, send messages, share location, or perform app actions. Say so if asked.',
].join(' ');

export function isGeminiConfigured() {
  return config.hasGemini;
}

export async function askGemini(message) {
  if (!config.hasGemini) {
    const error = new Error('Gemini API key is not configured');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(
    config.geminiModel
  )}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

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
        contents: [
          {
            role: 'user',
            parts: [{ text: message }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 400,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = '';

      try {
        const body = await response.json();
        detail = body?.error?.message ?? '';
      } catch {
        detail = '';
      }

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
      .filter((part) => typeof part?.text === 'string')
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
      const wrapped = new Error('Gemini request timed out');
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
  } finally {
    clearTimeout(timeout);
  }
}
