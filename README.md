# Steam Kit

Dark-themed toolkit hub for grabbing Steam store assets.

**Live (Cloudflare):** https://steam-kit.pages.dev/  
**Tool:** https://steam-kit.pages.dev/steam/  
**GitHub mirror:** https://voidwomp.github.io/steam-kit/  
**Repo:** https://github.com/voidwomp/steam-kit

**Steam Kit tool:** search any game (or paste a Steam store link), then pull:

- Logo
- Store info card
- Price tag
- Cover art + case mockup
- All trailers, with **Download MP4 (highest quality)**
- Page art gallery — click any image to view + download

Typeahead search hits Cloudflare Functions (`/api/search`) so suggestions appear as you type.

## Quick start (local)

```bash
cd steam-kit
npm install
npm run dev
```

Open the URL Wrangler prints (usually `http://localhost:8788`).

## Deploy to Cloudflare Pages

```bash
npm install
npx wrangler login
npm run deploy
```

Or connect the GitHub repo in **Workers & Pages** with build output directory `public` (no build command).

Pages Functions in `/functions` power `/api/*` (Steam search, app details, downloads).

## Stack

- Static HTML / CSS / JS
- Cloudflare Pages Functions for Steam API proxying
