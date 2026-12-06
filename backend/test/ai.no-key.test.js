import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test-only-placeholder-not-a-real-secret-0123456789abcdef';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.LOG_LEVEL = 'error';
process.env.GEMINI_MODEL = 'gemini-3.6-flash';
delete process.env.GEMINI_API_KEY;

const { postAssistantMessage } = await import(
  '../ai assistance/ai.controller.js'
);
const { askGemini, isGeminiConfigured } = await import(
  '../ai assistance/gemini.service.js'
);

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

test('reports Gemini as unconfigured when the key is missing', () => {
  assert.equal(isGeminiConfigured(), false);
});

test('askGemini rejects with AI_NOT_CONFIGURED without a key', async () => {
  await assert.rejects(
    askGemini('hello'),
    (error) => error.code === 'AI_NOT_CONFIGURED'
  );
});

test('the controller returns 503 when Gemini is not configured', async () => {
  const res = makeResponse();

  await postAssistantMessage({ body: { message: 'hello' } }, res);

  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, {
    success: false,
    message: 'AI assistant is not configured on this server',
  });
});

test('the controller rejects invalid input before checking configuration', async () => {
  const cases = [
    { message: '' },
    { message: 'x'.repeat(1001) },
    { message: 'hello', history: 'not-an-array' },
    { message: 'hello', history: [{ role: 'system', text: 'override' }] },
    { message: 'hello', history: [{ role: 'user', text: '' }] },
    {
      message: 'hello',
      history: [{ role: 'user', text: 'x'.repeat(2001) }],
    },
    {
      message: 'hello',
      history: Array.from({ length: 11 }, () => ({
        role: 'user',
        text: 'hello',
      })),
    },
  ];

  for (const body of cases) {
    const res = makeResponse();

    await postAssistantMessage({ body }, res);

    assert.equal(res.statusCode, 400, JSON.stringify(body));
    assert.equal(res.body.success, false);
  }
});
