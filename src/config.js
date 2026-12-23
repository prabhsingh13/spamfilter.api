import 'dotenv/config';

const DEFAULT_ORIGINS = [
  'https://pscheapsmm.com',
  'https://www.pscheapsmm.com',
  'https://toxicsmm.com',
  'https://www.toxicsmm.com',
];

export const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  rapidApiKeys: [process.env.RAPIDAPI_KEY_1, process.env.RAPIDAPI_KEY_2]
    .filter((key) => typeof key === 'string' && key.length > 0),
  allowedOrigins: parseOrigins(process.env.ALLOWED_ORIGINS) ?? DEFAULT_ORIGINS,
  upstreamHost: 'instagram-scraper-api2.p.rapidapi.com',
  upstreamTimeoutMs: 10_000,
  rateLimit: { windowMs: 60_000, maxPerWindow: 30 },
};

function parseOrigins(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const list = raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length ? list : null;
}
