import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFromOtherWebsite } from '../src/origin.js';

const isRefused = (headers) => isFromOtherWebsite({ headers });

test('this website and programs are let in', () => {
  assert.equal(isRefused({ host: 'localhost:8080' }), false);
  assert.equal(isRefused({ host: 'localhost:8080', origin: 'http://localhost:8080' }), false);
  assert.equal(isRefused({ host: 'localhost:8080', 'x-forwarded-host': 'name-8080.app.github.dev', origin: 'https://name-8080.app.github.dev' }), false);
});

test('other websites are refused, also on another port or when they hide', () => {
  for (const origin of ['https://example.com', 'http://localhost:9000', 'http://127.0.0.1:8080', 'null', '']) {
    assert.equal(isRefused({ host: 'localhost:8080', origin }), true, origin);
  }
});
