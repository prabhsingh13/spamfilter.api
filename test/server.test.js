import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApiRouter } from '../src/routes/checkProfile.js';

// Drives the Express router with mock req/res objects: no sockets, no listen().

function runRequest(router, query) {
  const req = {
    method: 'GET',
    url: '/checkProfile',
    query,
    headers: {},
    ip: '127.0.0.1',
  };
  const res = {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    end() { return this; },
  };
  router(req, res, () => { });
  return res;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test('valid username returns the normalized data contract', async () => {
  const router = makeApiRouter(async () => ({
    code: 200,
    data: { username: 'someuser', is_private: true, spam_follower_setting_enabled: false },
  }));
  const res = runRequest(router, { username: '@someuser' });
  await settle();
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    data: { username: 'someuser', is_private: true, spam_follower_setting_enabled: false },
  });
});

test('invalid or missing username is rejected with 400', async () => {
  const router = makeApiRouter(async () => ({ code: 200, data: {} }));
  const bad = runRequest(router, { username: 'a<b>/../x' });
  await settle();
  assert.equal(bad.statusCode, 400);

  const missing = runRequest(router, {});
  await settle();
  assert.equal(missing.statusCode, 400);
});

test('upstream failures map to their status codes', async () => {
  const cases = [
    [{ code: 404, error: 'Profile not found' }, 404],
    [{ code: 429, error: 'Rate limited, try again shortly' }, 429],
    [{ code: 502, error: 'Profile check unavailable' }, 502],
    [{ code: 500, error: 'Server misconfiguration' }, 500],
  ];
  for (const [result, expected] of cases) {
    const router = makeApiRouter(async () => result);
    const res = runRequest(router, { username: 'someuser' });
    await settle();
    assert.equal(res.statusCode, expected);
    assert.equal(res.body.error, result.error);
  }
});

test('nonexistent API paths return 404 JSON', async () => {
  const router = makeApiRouter(async () => ({ code: 200, data: {} }));
  const req = { method: 'GET', url: '/nope', query: {}, headers: {}, ip: '127.0.0.1' };
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(p) { this.body = p; return this; }, end() { return this; } };
  router(req, res, () => { });
  await settle();
  assert.equal(res.statusCode, 404);
});
