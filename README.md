# 🚀 Instagram Spam Filter API

This project provides an **API to check Instagram profile details**, including:
- **Public/Private status**
- **Spam Follower Protection status**
- **Flag for Review status**

Deployed on **Vercel** for smooth integration and future updates. 🔥

## 🌟 Features
✅ Check if an Instagram profile is **public** or **private**
✅ Verify if **Spam Follower Protection / Flag for Review** is enabled
✅ **One shared validator script** (`public/spamfilter.module.js`) used by the
   demo page and by every panel — no duplicated client code to keep in sync
✅ Verify **profile links and bare @usernames** from the order form itself
✅ Fast & reliable API response
✅ **Easy to integrate** with any website

---

## 🚀 Live Demo
[🔗 Click here to test](https://spamfilter-api.vercel.app)

---

## 🔌 Use on pscheapsmm.com (or any panel)

### Browser-side validation (order form)
Add the shared module next to your existing link input. The only requirement is
`id="link"`; the status elements are created automatically:

```html
<input type="text" id="link" name="link" class="form-control" required>

<script>window.SPAM_FILTER_API_BASE = 'https://spamfilter-api.vercel.app';</script>
<script src="https://spamfilter-api.vercel.app/spamfilter.module.js" defer></script>
```

What it does on blur/Enter: normalizes Instagram URLs, accepts reel/post/story/
share links directly, and verifies profile links **and bare @usernames** through
`/api/checkProfile`, showing Private / "Flag for Review" errors next to the
input. Panel pages never see a RapidAPI key.

### Server-side verification (PHP, recommended as a second gate)
`pscheapsmm.com` can also verify usernames on the server when an order is
submitted — no CORS involved at all:

```php
function spamfilter_verify(string $username): array {
    $username = ltrim(trim($username), '@');
    if (!preg_match('/^[A-Za-z0-9._]{1,30}$/', $username)) {
        return ['ok' => false, 'reason' => 'invalid_username'];
    }
    $url = 'https://spamfilter-api.vercel.app/api/checkProfile?username=' . rawurlencode($username);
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

Reject the order when `ok` is `false`; `reason` maps to the same messages the
browser script shows.

### Cross-origin browser calls
`pscheapsmm.com` (and `www.pscheapsmm.com`) are already in the CORS allowlist,
so `fetch` calls from panel pages succeed. To allow additional panel domains,
add them to the `ALLOWED_ORIGINS` environment variable shown below.

---

## 🛠️ Setup Instructions
### 1️⃣ Clone the Repository
```bash
git clone https://github.com/prabhsingh13/spamfilter.api.git
cd spamfilter.api
```

### 2️⃣ Install Dependencies
```bash
npm install
```

### 3️⃣ Add Environment Variables
Create a `.env` file for local runs (it is git-ignored) and set the same
variables in **Vercel → Project → Settings → Environment Variables**:
```env
RAPIDAPI_KEY_1=your_first_api_key
RAPIDAPI_KEY_2=your_second_api_key
ALLOWED_ORIGINS=https://pscheapsmm.com,https://toxicsmm.com
```

`ALLOWED_ORIGINS` (optional) is a comma-separated list of the exact origins
allowed to call `/api/checkProfile` from a browser. When it is not set, the
built-in allowlist (`pscheapsmm.com`, `toxicsmm.com`, and this deployment)
applies. Unknown origins receive no CORS headers, so browsers cannot read the
response cross-site.

### 4️⃣ Run Locally
```bash
vercel dev
```

---

## 📌 API Usage
### **Endpoint:** `/api/checkProfile?username={username}`

#### ✅ **Example Request:**
```bash
GET https://spamfilter-api.vercel.app/api/checkProfile?username=instagram
```

#### 📜 **Example Response:**
```json
{
  "data": {
    "username": "instagram",
    "is_private": false,
    "spam_follower_setting_enabled": false
  }
}
```

---

## 📂 Project Structure
```
📦 repo root (github.com/prabhsingh13/spamfilter.api)
 ┣ 📂 api
 ┃ ┗ 📜 checkProfile.js    # /api/checkProfile Vercel function (key-safe proxy)
 ┣ 📂 public
 ┃ ┣ 📜 index.html             # Same-origin demo/test page (loads the module)
 ┃ ┗ 📜 spamfilter.module.js   # THE validator — panels load this from the deployment
 ┣ 📜 index.html               # Panel integration snippet + live preview of it
 ┣ 📜 .env                 # Local-only, git-ignored — never commit
 ┣ 📜 package.json
 ┣ 📜 vercel.json
 ┣ 📜 .gitignore
 ┗ 📜 README.md
```

---

## 🔐 Security Notes
- RapidAPI keys exist **only** as environment variables on the server. No key
  is ever sent to the browser; the client calls this proxy instead.
- The `username` query parameter is validated server-side against
  `^[A-Za-z0-9._]{1,30}$` before any upstream request is made.
- Upstream responses are normalized to the three fields the client needs, so
  no extra profile data is exposed.
- `.env` is git-ignored. If keys were ever committed, rotate them on RapidAPI
  and update the Vercel environment variables — removing the file does not
  remove them from git history.

## 🚀 Deploy on Vercel
1. **Push your code to GitHub**
2. **Go to Vercel Dashboard**
3. **Connect the GitHub Repository**
4. **Set environment variables** (same as `.env` file)
5. **Deploy & Get Live URL** 🎉

---

## 📧 Contact
For queries or support, feel free to reach out:
📩 Email: prabhjeetsingh1013@gmail.com  
📷 Instagram: [@prabshingh.13](https://instagram.com/prabhsingh.13)

---

⭐ **If you find this project useful, don't forget to give it a star on GitHub!** ⭐
