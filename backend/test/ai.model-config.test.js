import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test-only-placeholder-not-a-real-secret-0123456789abcdef';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.LOG_LEVEL = 'error';
process.env.GEMINI_API_KEY = 'test-only-gemini-key';
process.env.GEMINI_MODEL = 'gemini-3.8-flash';

const { postAssistantMessage } = await import(
  '../ai assistance/ai.controller.js'
);

const originalFetch = globalThis.fetch;

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(t, handler) {
  globalThis.fetch = handler;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
}

test('does not send MINIMAL thinking to a model that does not support it', async (t) => {
  let captured;

  stubFetch(t, async (url, options) => {
    captured = { url, options };
    return jsonResponse(200, {
      candidates: [
        {
          content: {
            parts: [{ text: 'Stay in a well-lit area.' }],
          },
        },
      ],
    });
  });

  const res = makeResponse();

  await postAssistantMessage({ body: { message: 'hello' } }, res);

  assert.equal(res.statusCode, 200);
  assert.match(
    captured.url,
    /\/models\/gemini-3\.8-flash:generateContent$/
  );

  const payload = JSON.parse(captured.options.body);

  assert.deepEqual(payload.generationConfig, {
    maxOutputTokens: 1024,
  });
  assert.equal(
    Object.hasOwn(payload.generationConfig, 'thinkingConfig'),
    false
  );
  assert.equal(
    Object.hasOwn(payload.generationConfig, 'temperature'),
    false
  );
});
