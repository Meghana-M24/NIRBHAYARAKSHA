import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const backendDir = path.dirname(
  path.dirname(fileURLToPath(import.meta.url))
);

const BASE_ENV = {
  PATH: process.env.PATH,
  NODE_ENV: 'test',
  JWT_SECRET:
    'test-only-placeholder-not-a-real-secret-0123456789abcdef',
  CORS_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'error',
};

function runConfig(envOverrides) {
  const script = [
    'const { config } = await import("./config/env.js");',
    'console.log("TRUST_PROXY=" + config.trustProxy);',
  ].join('\n');

  return execFileAsync(
    process.execPath,
    ['--input-type=module', '-e', script],
    {
      cwd: backendDir,
      env: { ...BASE_ENV, ...envOverrides },
    }
  );
}

test('trusts one proxy hop automatically on Render', async () => {
  const { stdout } = await runConfig({ RENDER: 'true' });
  assert.match(stdout, /TRUST_PROXY=1/);
});

test('keeps trust proxy false outside Render by default', async () => {
  const { stdout } = await runConfig({});
  assert.match(stdout, /TRUST_PROXY=false/);
});

test('explicit TRUST_PROXY overrides the Render default', async () => {
  const explicitFalse = await runConfig({
    RENDER: 'true',
    TRUST_PROXY: 'false',
  });
  assert.match(explicitFalse.stdout, /TRUST_PROXY=false/);

  const explicitHops = await runConfig({
    RENDER: 'true',
    TRUST_PROXY: '2',
  });
  assert.match(explicitHops.stdout, /TRUST_PROXY=2/);

  await assert.rejects(
    runConfig({ RENDER: 'true', TRUST_PROXY: 'true' }),
    /TRUST_PROXY must be "false", a hop count, or a list of trusted IPs\/subnets, not "true"/
  );
});

test('express-rate-limit resolves client IPs behind Render without validation errors', async () => {
  const script = [
    'const { default: app } = await import("./app.js");',
    'const { config } = await import("./config/env.js");',
    'console.log("TRUST_PROXY=" + config.trustProxy);',
    'const server = app.listen(0, "127.0.0.1", async () => {',
    '  const { port } = server.address();',
    '  const response = await fetch(`http://127.0.0.1:${port}/api/health`, {',
    '    headers: { "X-Forwarded-For": "203.0.113.10" },',
    '  });',
    '  console.log("HEALTH_STATUS=" + response.status);',
    '  server.close(() => process.exit(0));',
    '});',
  ].join('\n');

  const { stdout, stderr } = await execFileAsync(
    process.execPath,
    ['--input-type=module', '-e', script],
    {
      cwd: backendDir,
      env: {
        ...BASE_ENV,
        RENDER: 'true',
        LOG_LEVEL: 'debug',
      },
    }
  );

  const output = `${stdout}\n${stderr}`;

  assert.match(output, /TRUST_PROXY=1/);
  assert.match(output, /HEALTH_STATUS=200/);
  assert.doesNotMatch(
    output,
    /ERR_ERL_UNEXPECTED_X_FORWARDED_FOR/
  );
  assert.match(output, /"ip":"203\.0\.113\.10"/);
  assert.doesNotMatch(output, /test-only-placeholder-not-a-real-secret/);
});
