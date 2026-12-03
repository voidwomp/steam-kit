# Steam Kit

Dark-themed toolkit hub for grabbing Steam store assets.

**Live demo:** https://voidwomp.github.io/steam-kit/  
**Repo:** https://github.com/voidwomp/steam-kit

**Steam Kit tool:** search any game (or paste a Steam store link), then pull:

- Logo
- Store info card
- Price tag
- Cover art
- All trailers, with **Download MP4 (highest quality)**
- Page art gallery — click any image to view + download

## Quick start (local)

```bash
cd steam-kit
npm install
npm run dev
```

Open the URL Wrangler prints (usually `http://localhost:8788`).

## Deploy to Cloudflare Pages

1. Push this repo to GitHub.
2. In Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → connect the repo.
3. Build settings:
   - **Build command:** _(leave empty)_
   - **Build output directory:** `public`
4. Deploy. Pages Functions in `/functions` power `/api/*` (Steam search, app details, downloads).

Or from your machine (Cloudflare account required):

```bash
npm install
npx wrangler login
npm run deploy
```

## GitHub Pages fallback

The static UI works on GitHub Pages too. Without Cloudflare Functions it uses a public CORS bridge for Steam JSON, so search may be slower or rate-limited. Prefer Cloudflare Pages for the full experience.

## Stack

- Static HTML / CSS / JS
- Cloudflare Pages Functions for Steam API proxying
