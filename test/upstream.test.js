import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfileChecker,
  sanitizeUsername,
  normalizeProfile,
} from '../src/lib/upstream.js';

const HOST = 'instagram-scraper-api2.p.rapidapi.com';

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('sanitizeUsername trims, strips @, and enforces the charset', async () => {
  assert.equal(sanitizeUsername('  @Some_User.1 '), 'Some_User.1');
  assert.equal(sanitizeUsername('abc'), 'abc');
  assert.equal(sanitizeUsername('a<b>/../x'), null);
  assert.equal(sanitizeUsername('thisusernameisfartoolongtobevalid'), null);
  assert.equal(sanitizeUsername(undefined), null);
  assert.equal(sanitizeUsername(''), null);
});

test('normalizeProfile coerces to the exact client contract', async () => {
  assert.deepEqual(
    normalizeProfile({ username: 'u', is_private: true, spam_follower_setting_enabled: 'no' }, 'fb'),
    { username: 'u', is_private: true, spam_follower_setting_enabled: false },
  );
  assert.deepEqual(normalizeProfile(null, 'fb'), {
    username: 'fb',
    is_private: false,
    spam_follower_setting_enabled: false,
  });
});

test('checker returns normalized 200 data for a public profile', async () => {
  const fetchImpl = async () =>
    jsonResponse(200, { data: { username: 'pub', is_private: false, spam_follower_setting_enabled: false } });
  const check = createProfileChecker({ keys: ['k1'], host: HOST, fetchImpl });
  const result = await check('pub');
  assert.deepEqual(result, {
    code: 200,
    data: { username: 'pub', is_private: false, spam_follower_setting_enabled: false },
  });
});

test('checker falls back to the second key on 429', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return calls === 1
      ? jsonResponse(429, {})
      : jsonResponse(200, { data: { username: 'x', is_private: false, spam_follower_setting_enabled: false } });
  };
  const check = createProfileChecker({ keys: ['k1', 'k2'], host: HOST, fetchImpl });
  const result = await check('x');
  assert.equal(result.code, 200);
  assert.equal(calls, 2);
});

test('checker maps upstream 404 to a client 404 without retrying', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return jsonResponse(404, {});
  };
  const check = createProfileChecker({ keys: ['k1', 'k2'], host: HOST, fetchImpl });
  assert.deepEqual(await check('gone'), { code: 404, error: 'Profile not found' });
  assert.equal(calls, 1);
});

test('checker returns 429 when every key is rate limited', async () => {
  const fetchImpl = async () => jsonResponse(429, {});
  const check = createProfileChecker({ keys: ['k1', 'k2'], host: HOST, fetchImpl });
  assert.deepEqual(await check('x'), { code: 429, error: 'Rate limited, try again shortly' });
});

test('checker returns 502 when upstream payloads are unusable', async () => {
  const badPayload = fetchImplFactory([jsonResponse(200, { data: null }), jsonResponse(500, {})]);
  const check = createProfileChecker({ keys: ['k1', 'k2'], host: HOST, fetchImpl: badPayload });
  assert.deepEqual(await check('x'), { code: 502, error: 'Profile check unavailable' });
});

test('checker survives network errors on all keys', async () => {
  const fetchImpl = async () => {
    throw new Error('network down');
  };
  const check = createProfileChecker({ keys: ['k1', 'k2'], host: HOST, fetchImpl });
  assert.deepEqual(await check('x'), { code: 502, error: 'Profile check unavailable' });
});

test('checker reports misconfiguration when no keys are present', async () => {
  const check = createProfileChecker({ keys: [], host: HOST, fetchImpl: async () => jsonResponse(200, {}) });
  assert.deepEqual(await check('x'), { code: 500, error: 'Server misconfiguration' });
});

function fetchImplFactory(responses) {
  let i = 0;
  return async () => {
    const response = responses[Math.min(i, responses.length - 1)];
    i += 1;
    return response;
  };
}
