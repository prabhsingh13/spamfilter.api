# 🚀 Instagram Spam Filter API

This project provides an **API to check Instagram profile details**, including:
- **Public/Private status**
- **Spam Follower Protection status**
- **Flag for Review status**

Deployed on **Vercel** for smooth integration and future updates. 🔥

## 🌟 Features
✅ Check if an Instagram profile is **public** or **private**
✅ Verify if **Spam Follower Protection** is enabled
✅ Fast & reliable API response
✅ **Easy to integrate** with any website

---

## 🚀 Live Demo
[🔗 Click here to test](https://spamfilter-api.vercel.app)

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
 ┃ ┗ 📜 index.html         # Same-origin demo/test page (Module 2 logic)
 ┣ 📜 index.html           # Client snippet (Module 2) for the SMM order form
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
