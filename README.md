# Instagram Spam Filter

A Node.js + Express service that checks Instagram profiles for **Private** and
**"Flag for Review" (spam follower protection)** status before an SMM order is
placed. It serves one page (link/username verifier UI) and one API endpoint
that proxies RapidAPI with server-side keys.

Built for **Hostinger** (VPS) deployment. No Vercel functions, no build step:
`npm install && npm start`.

## Layout (no duplicated client code)

```txt
repo root
 ├── src/
 │   ├── server.js            # Express bootstrap, headers, CORS, rate limit, static
 │   ├── config.js            # PORT, RapidAPI keys, ALLOWED_ORIGINS
 │   ├── routes/checkProfile.js
 │   └── lib/upstream.js      # username validation + RapidAPI proxy with key fallback
 ├── public/
 │   ├── index.html           # simple verifier UI (same origin as the API)
 │   └── js/app.js            # THE single client validator — panels load this file
 ├── test/                    # node --test suites (upstream + API routes)
 ├── .env.example
 └── package.json
```

There is exactly one client script (`public/js/app.js`). The bundled page and
every panel use that same file; nothing is inlined anywhere.

## API

### `GET /api/checkProfile?username=<name>`

Accepts a username (leading `@` allowed). Server-side validation:
`^[A-Za-z0-9._]{1,30}$`.

```bash
curl "https://your-spamfilter-host/api/checkProfile?username=instagram"
```

Response (exact shape the client script expects):

```json
{
  "data": {
    "username": "instagram",
    "is_private": false,
    "spam_follower_setting_enabled": false
  }
}
```

Status codes: `200` verified, `400` invalid username, `404` profile not found,
`429` rate limited (client or upstream), `500` missing keys, `502` upstream
unavailable. RapidAPI keys live only in environment variables and are never
sent to a browser. Requests are rate limited per IP (default 30/minute) to
protect the RapidAPI quota on a single-node host.

## Use on pscheapsmm.com

### Browser-side validation (order form)

Add the shared script next to your existing link input. The only requirement is
`id="link"`; status elements are created automatically:

```html
<input type="text" id="link" name="link" class="form-control" required>

<script>window.SPAM_FILTER_API_BASE = 'https://your-spamfilter-host';</script>
<script src="https://your-spamfilter-host/js/app.js" defer></script>
```

On blur (or Enter) it normalizes Instagram URLs, accepts reel/post/story/share
links directly, and verifies profile links **and bare @usernames** through
`/api/checkProfile`, showing Private / "Flag for Review" errors inline.

### Server-side verification (PHP, recommended as a second gate)

```php
function spamfilter_verify(string $username): array {
    $username = ltrim(trim($username), '@');
    if (!preg_match('/^[A-Za-z0-9._]{1,30}$/', $username)) {
        return ['ok' => false, 'reason' => 'invalid_username'];
    }
    $url = 'https://your-spamfilter-host/api/checkProfile?username=' . rawurlencode($username);
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($code !== 200) { return ['ok' => false, 'reason' => 'api_unavailable']; }

    $json = json_decode($body ?: '', true);
    $data = $json['data'] ?? null;
    if (!is_array($data)) { return ['ok' => false, 'reason' => 'bad_response']; }
    if (($data['is_private'] ?? true) === true) { return ['ok' => false, 'reason' => 'private']; }
    if (($data['spam_follower_setting_enabled'] ?? false) === true) { return ['ok' => false, 'reason' => 'flag_for_review']; }
    return ['ok' => true];
}
```

Reject the order when `ok` is `false`.

### Cross-origin browser calls

Browser `fetch` calls from `pscheapsmm.com` / `www.pscheapsmm.com` (and
`toxicsmm.com`) are allowed by the CORS allowlist. Loading `/js/app.js` via a
`<script>` tag needs no CORS at all. Add more panel domains through
`ALLOWED_ORIGINS`.

## Deploy on Hostinger

Shared cPanel hosting cannot run Node.js; use a **Hostinger VPS**.

1. Provision the VPS (Ubuntu template), point your domain's A record at it, and
   open ports 80/443 in the Hostinger firewall.
2. Install Node.js 18+ (e.g. via NodeSource) and nginx:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs nginx
   sudo apt-get install -y certbot python3-certbot-nginx
   ```
3. Get the code and install dependencies:
   ```bash
   sudo git clone https://github.com/prabhsingh13/spamfilter.api.git /opt/spamfilter
   cd /opt/spamfilter
   sudo cp .env.example .env && sudo nano .env   # fill keys/origins
   sudo npm ci --omit=dev
   ```
   On Hostinger's Node.js hosting, set the app's **Entry File to `index.js`**
   (repo root). It boots `src/server.js`; `npm start` does the same locally.
4. Run it under PM2 (auto-restart, boot startup):
   ```bash
   sudo npm i -g pm2
   sudo pm2 start src/server.js --name spamfilter
   sudo pm2 save && sudo pm2 startup
   ```
5. Reverse-proxy with nginx (`/etc/nginx/sites-available/spamfilter`):
   ```nginx
   server {
       server_name your-spamfilter-host;
       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       }
   }
   ```
   Then: `sudo ln -s /etc/nginx/sites-available/spamfilter /etc/nginx/sites-enabled/`,
   `sudo nginx -t && sudo systemctl reload nginx`, and
   `sudo certbot --nginx -d your-spamfilter-host` for HTTPS.
6. Verify: `curl https://your-spamfilter-host/api/checkProfile?username=instagram`
   should return the normalized JSON above.

## Local development

```bash
cp .env.example .env    # add keys
npm install
npm test                # upstream + route suites (no real API calls)
npm run dev             # http://localhost:3000
```

## Environment variables

| Variable         | Purpose                                                       |
| ---------------- | ------------------------------------------------------------ |
| `PORT`           | Listen port (default 3000)                                   |
| `RAPIDAPI_KEY_1` | Primary RapidAPI key (server-side only)                      |
| `RAPIDAPI_KEY_2` | Secondary key; used when the primary is rate limited         |
| `ALLOWED_ORIGINS`| Comma-separated browser origins allowed to call the API      |

## Security notes

- RapidAPI keys exist only in `.env` / server environment; the browser talks to
  `/api/checkProfile`, never to RapidAPI.
- Usernames are validated server-side before any upstream request.
- Responses are normalized to the three fields the client needs — no extra
  profile data is exposed.
- Basic security headers (`nosniff`, `DENY` framing, `no-referrer`) and a
  per-IP API rate limit are applied on every request.
- `.env` is git-ignored. Keys leaked in this repo's earlier history must stay
  rotated; never re-commit them.

## Contact

📩 prabhjeetsingh1013@gmail.com · Instagram: [@prabhsingh.13](https://instagram.com/prabhsingh.13)
