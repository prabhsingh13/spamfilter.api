// GET /api/checkProfile?username=<instagram username>
// Server-side proxy for the RapidAPI Instagram profile lookup.
// RapidAPI keys live only in environment variables on Vercel and are never
// sent to the browser. The response is normalized to the exact shape the
// Module 2 client script expects:
//   { data: { username, is_private, spam_follower_setting_enabled } }

const USERNAME_RE = /^[A-Za-z0-9._]{1,30}$/;
const UPSTREAM_HOST = 'instagram-scraper-api2.p.rapidapi.com';
const UPSTREAM_URL = `https://${UPSTREAM_HOST}/v1/info`;
const UPSTREAM_TIMEOUT_MS = 10000;

// Origins allowed to call this API from a browser. Override with the
// ALLOWED_ORIGINS env var (comma separated, full origin including scheme).
const DEFAULT_ORIGINS = [
  'https://pscheapsmm.com',
  'https://www.pscheapsmm.com',
  'https://toxicsmm.com',
  'https://www.toxicsmm.com',
  'https://spamfilter-api.vercel.app',
];

function allowedOrigins() {
  const fromEnv = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(fromEnv.length ? fromEnv : DEFAULT_ORIGINS);
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && allowedOrigins().has(origin)) {
    // Echo only verified origins; unknown origins get no CORS headers at all,
    // so browsers refuse to read the response cross-origin.
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}

function sanitizeUsername(raw) {
  if (typeof raw !== 'string') return null;
  const username = raw.trim().replace(/^@/, '');
  return USERNAME_RE.test(username) ? username : null;
}

async function fetchUpstream(username, key) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const url = `${UPSTREAM_URL}?username_or_id_or_url=${encodeURIComponent(username)}`;
    return await fetch(url, {
      method: 'GET',
      headers: {
        'x-rapidapi-key': key,
        'x-rapidapi-host': UPSTREAM_HOST,
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  setCors(req, res);

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const username = sanitizeUsername(req.query.username);
  if (!username) {
    return res.status(400).json({ error: 'Invalid username' });
  }

  const apiKeys = [process.env.RAPIDAPI_KEY_1, process.env.RAPIDAPI_KEY_2].filter(Boolean);
  if (!apiKeys.length) {
    console.error('Configuration error: no RapidAPI keys in environment');
    return res.status(500).json({ error: 'Server misconfiguration' });
  }

  let sawRateLimit = false;

  for (const key of apiKeys) {
    let response;
    try {
      response = await fetchUpstream(username, key);
    } catch (error) {
      const reason = error && error.name === 'AbortError' ? 'timeout' : 'network error';
      console.error(`Upstream request failed (${reason})`);
      continue; // fall through to the next key
    }

    if (response.status === 429) {
      sawRateLimit = true;
      continue; // rate limited on this key, try the next one
    }

    // A definitive upstream answer (profile missing, bad request, auth).
    // Trying the second key cannot change it, so do not burn quota.
    if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 404) {
      const message =
        response.status === 404 ? 'Profile not found' : 'Profile check unavailable';
      return res.status(502).json({ error: message });
    }

    if (!response.ok) continue; // 5xx etc., try the next key

    let payload;
    try {
      payload = await response.json();
    } catch {
      console.error('Upstream returned a non-JSON body');
      continue;
    }

    const data = payload && typeof payload === 'object' ? payload.data : null;
    if (!data || typeof data !== 'object') {
      console.error('Upstream response missing data object');
      continue;
    }

    // Normalize: the client only needs these three fields, and booleans are
    // always present so `=== true` checks behave predictably.
    return res.status(200).json({
      data: {
        username: typeof data.username === 'string' ? data.username : username,
        is_private: data.is_private === true,
        spam_follower_setting_enabled: data.spam_follower_setting_enabled === true,
      },
    });
  }

  const status = sawRateLimit ? 429 : 502;
  return res.status(status).json({ error: 'Profile check unavailable' });
}
