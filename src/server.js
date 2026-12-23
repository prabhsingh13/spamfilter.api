import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createProfileChecker } from './lib/upstream.js';
import { makeApiRouter } from './routes/checkProfile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true); // behind nginx on Hostinger

// Minimal security headers for the served page and API.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  setCors(req, res);
  next();
});

app.options('/api/checkProfile', (req, res) => res.status(204).end());

// Small in-memory limiter protects the RapidAPI quota on a single-node host.
const hits = new Map();
app.use('/api', (req, res, next) => {
  const id = req.ip || 'unknown';
  const now = Date.now();
  const entry = hits.get(id);
  if (!entry || now >= entry.reset) {
    hits.set(id, { count: 1, reset: now + config.rateLimit.windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > config.rateLimit.maxPerWindow) {
    return res.status(429).json({ error: 'Too many requests, slow down' });
  }
  next();
});

const checkProfile = createProfileChecker({
  keys: config.rapidApiKeys,
  host: config.upstreamHost,
  timeoutMs: config.upstreamTimeoutMs,
});
app.use('/api', makeApiRouter(checkProfile));

// One static UI: index.html + js/app.js served from public/.
app.use(
  express.static(path.join(__dirname, '..', 'public'), {
    maxAge: '1h',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  }),
);
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html')),
);

app.listen(config.port, '0.0.0.0', () => {
  console.log(`spamfilter listening on port ${config.port}`);
});

function setCors(req, res) {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}
