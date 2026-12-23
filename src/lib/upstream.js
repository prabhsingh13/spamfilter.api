// Upstream RapidAPI access for Instagram profile lookups.
// Returns normalized results only; raw provider payloads never leave the server.

export const USERNAME_RE = /^[A-Za-z0-9._]{1,30}$/;

export function sanitizeUsername(raw) {
  if (typeof raw !== 'string') return null;
  const username = raw.trim().replace(/^@/, '');
  return USERNAME_RE.test(username) ? username : null;
}

export function normalizeProfile(data, fallbackUsername) {
  const source = data && typeof data === 'object' ? data : null;
  return {
    username: typeof source?.username === 'string' ? source.username : fallbackUsername,
    is_private: source?.is_private === true,
    spam_follower_setting_enabled: source?.spam_follower_setting_enabled === true,
  };
}

/**
 * Builds a checkProfile(username) function over the configured RapidAPI keys.
 * Dependencies (fetch implementation) are injectable for tests.
 *
 * Resolves to one of:
 *   { code: 200, data: { username, is_private, spam_follower_setting_enabled } }
 *   { code: 404, error: 'Profile not found' }
 *   { code: 429, error: 'Rate limited, try again shortly' }
 *   { code: 502, error: 'Profile check unavailable' }
 *   { code: 500, error: 'Server misconfiguration' }
 */
export function createProfileChecker({
  keys,
  host,
  timeoutMs = 10_000,
  fetchImpl = globalThis.fetch,
}) {
  if (!Array.isArray(keys) || keys.length === 0) {
    return async () => ({ code: 500, error: 'Server misconfiguration' });
  }
  if (typeof fetchImpl !== 'function') {
    return async () => ({ code: 500, error: 'Server misconfiguration' });
  }

  return async function checkProfile(username) {
    const url = `https://${host}/v1/info?username_or_id_or_url=${encodeURIComponent(username)}`;
    let sawRateLimit = false;

    for (const key of keys) {
      const response = await timedFetch(url, key, host, timeoutMs, fetchImpl);

      if (response === null) continue; // timeout / network error -> next key

      if (response.status === 429) {
        sawRateLimit = true;
        continue;
      }

      // Definitive upstream answers: retrying on another key cannot change them.
      if ([400, 401, 403, 404].includes(response.status)) {
        return response.status === 404
          ? { code: 404, error: 'Profile not found' }
          : { code: 502, error: 'Profile check unavailable' };
      }

      if (!response.ok) continue; // 5xx etc. -> next key

      let payload;
      try {
        payload = await response.json();
      } catch {
        continue;
      }

      const data = payload && typeof payload === 'object' ? payload.data : null;
      if (!data || typeof data !== 'object') continue;

      return { code: 200, data: normalizeProfile(data, username) };
    }

    return sawRateLimit
      ? { code: 429, error: 'Rate limited, try again shortly' }
      : { code: 502, error: 'Profile check unavailable' };
  };
}

async function timedFetch(url, key, host, timeoutMs, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      method: 'GET',
      headers: {
        'x-rapidapi-key': key,
        'x-rapidapi-host': host,
      },
      signal: controller.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
