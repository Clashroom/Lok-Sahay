import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isLangfuseConfigured, isLangfuseEnabled } = require('../src/lib/telemetry/init.ts');

function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = vars[key];
    }
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(vars)) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  }
}

test('disables Langfuse when LANGFUSE_ENABLED=false', () => {
  withEnv(
    {
      LANGFUSE_ENABLED: 'false',
      LANGFUSE_BASE_URL: 'http://localhost:3000',
      LANGFUSE_PUBLIC_KEY: 'pk-lf-test',
      LANGFUSE_SECRET_KEY: 'sk-lf-test',
    },
    () => {
      assert.equal(isLangfuseConfigured(), false);
    },
  );
});

test('disables Langfuse when credentials are missing', () => {
  withEnv(
    {
      LANGFUSE_ENABLED: 'true',
      LANGFUSE_BASE_URL: 'http://localhost:3000',
      LANGFUSE_PUBLIC_KEY: '',
      LANGFUSE_SECRET_KEY: '',
    },
    () => {
      assert.equal(isLangfuseConfigured(), false);
    },
  );
});

test('disables Langfuse when LANGFUSE_BASE_URL is missing or invalid', () => {
  for (const baseUrl of [undefined, '', 'not-a-url', 'ftp://localhost:3000']) {
    withEnv(
      {
        LANGFUSE_ENABLED: 'true',
        LANGFUSE_BASE_URL: baseUrl,
        LANGFUSE_PUBLIC_KEY: 'pk-lf-test',
        LANGFUSE_SECRET_KEY: 'sk-lf-test',
      },
      () => {
        assert.equal(isLangfuseConfigured(), false);
      },
    );
  }
});

test('explicitly refuses Langfuse Cloud hostnames', () => {
  for (const baseUrl of [
    'https://cloud.langfuse.com',
    'https://us.cloud.langfuse.com',
    'https://hipaa.cloud.langfuse.com',
  ]) {
    withEnv(
      {
        LANGFUSE_ENABLED: 'true',
        LANGFUSE_BASE_URL: baseUrl,
        LANGFUSE_PUBLIC_KEY: 'pk-lf-test',
        LANGFUSE_SECRET_KEY: 'sk-lf-test',
      },
      () => {
        assert.equal(isLangfuseConfigured(), false);
      },
    );
  }
});

test('accepts explicit self-hosted HTTP/HTTPS URL with credentials', () => {
  withEnv(
    {
      LANGFUSE_ENABLED: 'true',
      LANGFUSE_BASE_URL: 'http://localhost:3000',
      LANGFUSE_PUBLIC_KEY: 'pk-lf-test',
      LANGFUSE_SECRET_KEY: 'sk-lf-test',
    },
    () => {
      assert.equal(isLangfuseConfigured(), true);
    },
  );
});

test('isLangfuseEnabled is false when SDK has not been started', () => {
  assert.equal(isLangfuseEnabled(), false);
});
