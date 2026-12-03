const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps";

const els = {
  query: document.getElementById("query"),
  currency: document.getElementById("currency"),
  getAssets: document.getElementById("get-assets"),
  suggestions: document.getElementById("suggestions"),
  searchPulse: document.getElementById("search-pulse"),
  status: document.getElementById("status"),
  statusText: document.getElementById("status-text"),
  error: document.getElementById("error"),
  results: document.getElementById("results"),
  gameTitle: document.getElementById("game-title"),
  steamLink: document.getElementById("steam-link"),
  logoImg: document.getElementById("logo-img"),
  infoHeader: document.getElementById("info-header"),
  infoDesc: document.getElementById("info-desc"),
  infoMeta: document.getElementById("info-meta"),
  infoCard: document.getElementById("info-card"),
  priceLogo: document.getElementById("price-logo"),
  priceAmount: document.getElementById("price-amount"),
  priceWas: document.getElementById("price-was"),
  priceTag: document.getElementById("price-tag"),
  priceBg: document.getElementById("price-bg"),
  coverImg: document.getElementById("cover-img"),
  caseCanvas: document.getElementById("case-canvas"),
  caseMode: document.getElementById("case-mode"),
  trailers: document.getElementById("trailers"),
  artGrid: document.getElementById("art-grid"),
  downloadLogo: document.getElementById("download-logo"),
  downloadInfo: document.getElementById("download-info"),
  copyInfo: document.getElementById("copy-info"),
  downloadPrice: document.getElementById("download-price"),
  downloadCover: document.getElementById("download-cover"),
  downloadCase: document.getElementById("download-case"),
  viewer: document.getElementById("viewer"),
  viewerTitle: document.getElementById("viewer-title"),
  viewerBody: document.getElementById("viewer-body"),
  viewerDownload: document.getElementById("viewer-download"),
  viewerClose: document.getElementById("viewer-close"),
};

const state = {
  selectedAppId: null,
  searchTimer: null,
  searchAbort: null,
  searchSeq: 0,
  activeSuggestion: -1,
  cache: new Map(),
  appCache: new Map(),
  current: null,
  coverUrl: "",
  logoUrl: "",
  caseMode: "front",
  coverImage: null,
  assets: [],
  viewerAsset: null,
};

function showError(message) {
  els.error.textContent = message;
  els.error.classList.add("visible");
}

function clearError() {
  els.error.textContent = "";
  els.error.classList.remove("visible");
}

function setLoading(on, text = "Building editing kit…") {
  els.status.classList.toggle("visible", on);
  els.statusText.textContent = text;
  els.getAssets.disabled = on;
}

function setSearchBusy(on) {
  els.searchPulse.hidden = !on;
}

function parseAppId(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  if (/^\d{1,10}$/.test(raw)) return raw;
  const patterns = [
    /store\.steampowered\.com\/app\/(\d+)/i,
    /steamcommunity\.com\/app\/(\d+)/i,
    /steamdb\.info\/app\/(\d+)/i,
    /[?&]appid=(\d+)/i,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function normalizeAssetUrl(url) {
  if (!url) return "";
  return String(url).replace(/^http:\/\//i, "https://");
}

function slugify(value) {
  return (
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "steam-asset"
  );
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function stripHtml(value) {
  return String(value || "").replace(/<[^>]+>/g, "").trim();
}

function filenameFromUrl(url, fallback) {
  try {
    const base = new URL(url).pathname.split("/").pop();
    if (base && base.includes(".")) return base.split("?")[0];
  } catch {
    /* ignore */
  }
  return fallback;
}

function proxyCandidates(target) {
  const list = [
    `https://corsproxy.io/?${encodeURIComponent(target)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
  ];
  if (!location.hostname.endsWith("github.io")) {
    list.unshift(`/api/proxy?url=${encodeURIComponent(target)}`);
  }
  return list;
}

async function fetchJsonFast(target, { signal, timeoutMs = 4500 } = {}) {
  const urls = [];

  // Prefer same-origin Cloudflare Functions when available.
  if (!location.hostname.endsWith("github.io")) {
    const storeSearch = target.match(/store\.steampowered\.com\/api\/storesearch\/?\?(.*)$/i);
    const appDetails = target.match(/store\.steampowered\.com\/api\/appdetails\?(.*)$/i);
    const community = target.match(/steamcommunity\.com\/actions\/SearchApps\/(.+)$/i);
    if (storeSearch) urls.push(`/api/search?${storeSearch[1]}`);
    if (appDetails) urls.push(`/api/app?${appDetails[1]}`);
    if (community || storeSearch || appDetails) urls.push(`/api/proxy?url=${encodeURIComponent(target)}`);
  }

  urls.push(...proxyCandidates(target));

  return await new Promise((resolve, reject) => {
    let settled = false;
    let failures = 0;
    const controllers = [];

    const fail = () => {
      failures += 1;
      if (!settled && failures >= urls.length) {
        reject(new Error("Steam request failed. Try again in a moment."));
      }
    };

    for (const url of urls) {
      const ctrl = new AbortController();
      controllers.push(ctrl);
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      if (signal) {
        if (signal.aborted) ctrl.abort();
        else signal.addEventListener("abort", () => ctrl.abort(), { once: true });
      }

      fetch(url, { signal: ctrl.signal })
        .then(async (res) => {
          const type = res.headers.get("content-type") || "";
          if (!res.ok || type.includes("text/html")) throw new Error("bad response");
          const data = await res.json();
          if (settled) return;
          settled = true;
          for (const other of controllers) {
            if (other !== ctrl) other.abort();
          }
          resolve(data);
        })
        .catch(fail)
        .finally(() => clearTimeout(timer));
    }
  });
}

async function searchGames(term, signal) {
  const key = term.toLowerCase();
  if (state.cache.has(key)) return state.cache.get(key);

  // Fast community endpoint first (via proxy race).
  const communityUrl = `https://steamcommunity.com/actions/SearchApps/${encodeURIComponent(term)}`;
  try {
    const community = await fetchJsonFast(communityUrl, { signal, timeoutMs: 2500 });
    if (Array.isArray(community) && community.length) {
      const items = community.slice(0, 8).map((item) => ({
        id: String(item.appid),
        name: item.name,
        tiny_image: normalizeAssetUrl(item.logo || item.icon || ""),
      }));
      state.cache.set(key, items);
      return items;
    }
  } catch {
    /* storesearch fallback */
  }

  const cc = els.currency.value || "US";
  const storeUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=${cc}`;
  const data = await fetchJsonFast(storeUrl, { signal, timeoutMs: 4500 });
  const items = (Array.isArray(data.items) ? data.items : []).slice(0, 8).map((item) => ({
    id: String(item.id),
    name: item.name,
    tiny_image: normalizeAssetUrl(item.tiny_image || ""),
  }));
  state.cache.set(key, items);
  return items;
}

async function getAppDetails(appId) {
  const cc = els.currency.value || "US";
  const cacheKey = `${appId}:${cc}`;
  if (state.appCache.has(cacheKey)) return state.appCache.get(cacheKey);
  const url = `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&l=english&cc=${cc}`;
  const data = await fetchJsonFast(url, { timeoutMs: 7000 });
  const entry = data?.[appId];
  if (!entry?.success || !entry.data) {
    throw new Error("Game not found on Steam. Check the App ID or link.");
  }
  state.appCache.set(cacheKey, entry.data);
  return entry.data;
}

function loadImage(url, { crossOrigin = true } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = normalizeAssetUrl(url);
  });
}

async function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

async function downloadUrl(url, filename) {
  const safeUrl = normalizeAssetUrl(url);
  const attempts = [
    `/api/download?url=${encodeURIComponent(safeUrl)}&filename=${encodeURIComponent(filename)}`,
    ...proxyCandidates(safeUrl),
    safeUrl,
  ];

  for (const attempt of attempts) {
    try {
      const res = await fetch(attempt);
      const type = res.headers.get("content-type") || "";
      if (!res.ok || type.includes("text/html")) continue;
      await downloadBlob(await res.blob(), filename);
      return;
    } catch {
      /* try next */
    }
  }
  window.open(safeUrl, "_blank", "noopener,noreferrer");
}

function renderSuggestions(items) {
  if (!items.length) {
    els.suggestions.classList.remove("open");
    els.suggestions.innerHTML = `<div class="suggestion" style="cursor:default"><div><strong>No matches</strong><span>Try another title</span></div></div>`;
    els.suggestions.classList.add("open");
    state.activeSuggestion = -1;
    return;
  }

  els.suggestions.innerHTML = items
    .map(
      (item, index) => `
      <button class="suggestion" type="button" role="option" data-id="${item.id}" data-index="${index}">
        <img src="${item.tiny_image || ""}" alt="" loading="lazy" />
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>App ID ${item.id}</span>
        </div>
        <span>Select</span>
      </button>`
    )
    .join("");
  els.suggestions.classList.add("open");
  state.activeSuggestion = -1;
}

function trailerMp4Url(movie) {
  const legacy = normalizeAssetUrl(movie.mp4?.max || movie.mp4?.["480"] || "");
  if (legacy) return legacy;
  if (!movie?.id) return "";
  return `${CDN}/${movie.id}/movie_max.mp4`;
}

function formatDate(raw) {
  return raw?.date || "—";
}

function reviewLabel(data) {
  const rec = data.recommendations?.total;
  if (!rec) return "—";
  return `${rec.toLocaleString()} reviews`;
}

function priceText(data) {
  if (data.is_free) return "Free";
  return data.price_overview?.final_formatted || "N/A";
}

function collectArt(appId, data) {
  const cover2x = `${CDN}/${appId}/library_600x900_2x.jpg`;
  const cover1x = `${CDN}/${appId}/library_600x900.jpg`;
  const logo2x = `${CDN}/${appId}/logo_2x.png`;
  const logo1x = `${CDN}/${appId}/logo.png`;

  const list = [
    { key: "logo", label: "Logo", url: logo2x, contain: true },
    { key: "logo1x", label: "Logo", url: logo1x, contain: true },
    { key: "cover", label: "Library cover", url: cover2x },
    { key: "cover1x", label: "Library cover", url: cover1x },
    { key: "hero", label: "Library hero", url: `${CDN}/${appId}/library_hero.jpg` },
    { key: "header", label: "Header", url: `${CDN}/${appId}/header.jpg` },
    { key: "capsule", label: "Capsule", url: `${CDN}/${appId}/capsule_616x353.jpg` },
    { key: "page_bg", label: "Page background", url: `${CDN}/${appId}/page_bg_generated_v6b.jpg` },
  ];

  if (data.header_image) {
    list.unshift({
      key: "store_header",
      label: "Store header",
      url: normalizeAssetUrl(data.header_image),
    });
  }

  for (const [index, shot] of (data.screenshots || []).entries()) {
    list.push({
      key: `screenshot-${index + 1}`,
      label: `Screenshot ${index + 1}`,
      url: normalizeAssetUrl(shot.path_full),
      thumb: normalizeAssetUrl(shot.path_thumbnail),
    });
  }

  const seen = new Set();
  return list.filter((item) => {
    if (!item.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function drawCase(mode = state.caseMode) {
  const canvas = els.caseCanvas;
  const ctx = canvas.getCtx ? canvas.getCtx() : canvas.getContext("2d");
  const img = state.coverImage;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!img) {
    ctx.fillStyle = "#1a1f29";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#667086";
    ctx.font = "28px Plus Jakarta Sans, sans-serif";
    ctx.fillText("Cover loading…", 48, h / 2);
    return;
  }

  if (mode === "front") {
    const caseX = 110;
    const caseY = 40;
    const caseW = 500;
    const caseH = 820;
    roundRect(ctx, caseX, caseY, caseW, caseH, 18, "#0a0a0a");
    roundRect(ctx, caseX + 18, caseY + 18, caseW - 36, caseH - 36, 10, "#111");
    ctx.save();
    roundedClip(ctx, caseX + 28, caseY + 28, caseW - 56, caseH - 56, 8);
    ctx.drawImage(img, caseX + 28, caseY + 28, caseW - 56, caseH - 56);
    ctx.restore();
    return;
  }

  if (mode === "angled") {
    ctx.save();
    ctx.translate(90, 70);
    ctx.transform(1, 0.02, -0.28, 1, 0, 0);
    roundRect(ctx, 0, 0, 470, 760, 16, "#090909");
    roundRect(ctx, 16, 16, 438, 728, 10, "#151515");
    ctx.save();
    roundedClip(ctx, 26, 26, 418, 708, 8);
    ctx.drawImage(img, 26, 26, 418, 708);
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(0, 0, 40, 760);
    ctx.restore();
    return;
  }

  // Steam-style case: thicker spine + slight perspective.
  ctx.save();
  ctx.translate(70, 50);
  ctx.transform(1, 0.015, -0.18, 1, 0, 0);
  roundRect(ctx, 0, 0, 520, 800, 14, "#050505");
  // spine
  ctx.fillStyle = "#101010";
  ctx.fillRect(0, 0, 58, 800);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(52, 0, 6, 800);
  ctx.save();
  roundedClip(ctx, 70, 24, 426, 752, 8);
  ctx.drawImage(img, 70, 24, 426, 752);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(70, 24, 426, 40);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function roundedClip(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.clip();
}

function renderTrailers(data, appName) {
  const movies = data.movies || [];
  if (!movies.length) {
    els.trailers.innerHTML = `<p class="empty-note">No trailers listed on the Steam page.</p>`;
    return;
  }

  els.trailers.innerHTML = movies
    .map((movie, index) => {
      const mp4 = trailerMp4Url(movie);
      const poster = normalizeAssetUrl(movie.thumbnail || "");
      const title = movie.name || `Trailer ${index + 1}`;
      const file = `${slugify(appName)}-trailer-${index + 1}.mp4`;
      const featured = movie.highlight
        ? `<span class="chip featured">Featured</span>`
        : "";
      return `
        <article class="trailer-row">
          <img src="${poster}" alt="" loading="lazy" />
          <div class="trailer-meta">
            <strong>${escapeHtml(title)}</strong>
            <div class="meta-line">
              <span>MP4 · max quality</span>
              ${featured}
            </div>
          </div>
          <button
            class="btn btn-soft trailer-download"
            type="button"
            data-url="${mp4}"
            data-filename="${file}"
            ${mp4 ? "" : "disabled"}
          >
            Download MP4
          </button>
        </article>`;
    })
    .join("");
}

function renderArt(assets) {
  state.assets = assets;
  if (!assets.length) {
    els.artGrid.innerHTML = `<p class="empty-note">No extra artwork found.</p>`;
    return;
  }

  els.artGrid.innerHTML = assets
    .map((asset, index) => {
      const src = asset.thumb || asset.url;
      const containClass = asset.contain ? " contain" : "";
      return `
        <button class="asset-card" type="button" data-index="${index}">
          <div class="thumb${containClass}">
            <img src="${src}" alt="${escapeHtml(asset.label)}" loading="lazy" onerror="this.closest('.asset-card')?.remove()" />
          </div>
          <div class="meta">
            <strong>${escapeHtml(asset.label)}</strong>
            <span>View / download</span>
          </div>
        </button>`;
    })
    .join("");
}

async function renderKit(appId, data) {
  const assets = collectArt(appId, data);
  const coverUrl =
    assets.find((a) => a.key === "cover" || a.key === "cover1x")?.url ||
    `${CDN}/${appId}/library_600x900.jpg`;
  const logoUrl =
    assets.find((a) => a.key === "logo" || a.key === "logo1x")?.url ||
    normalizeAssetUrl(data.header_image);

  state.current = data;
  state.coverUrl = coverUrl;
  state.logoUrl = logoUrl;

  els.gameTitle.textContent = data.name || `App ${appId}`;
  els.steamLink.href = `https://store.steampowered.com/app/${appId}/`;

  els.logoImg.src = logoUrl;
  els.logoImg.onerror = () => {
    els.logoImg.src = normalizeAssetUrl(data.header_image);
  };

  els.infoHeader.src = normalizeAssetUrl(data.header_image || coverUrl);
  els.infoDesc.textContent = stripHtml(data.short_description) || "No description.";
  els.infoMeta.innerHTML = `
    <div><dt>Reviews</dt><dd>${escapeHtml(reviewLabel(data))}</dd></div>
    <div><dt>Release</dt><dd>${escapeHtml(formatDate(data.release_date))}</dd></div>
    <div><dt>Developer</dt><dd>${escapeHtml((data.developers || []).join(", ") || "—")}</dd></div>
    <div><dt>Publisher</dt><dd>${escapeHtml((data.publishers || []).join(", ") || "—")}</dd></div>
  `;

  els.priceLogo.src = logoUrl;
  els.priceAmount.textContent = priceText(data);
  if (data.price_overview?.discount_percent > 0) {
    els.priceWas.hidden = false;
    els.priceWas.textContent = data.price_overview.initial_formatted || "";
  } else {
    els.priceWas.hidden = true;
  }

  els.coverImg.src = coverUrl;
  els.coverImg.onerror = () => {
    els.coverImg.src = normalizeAssetUrl(data.header_image);
  };

  renderTrailers(data, data.name);
  renderArt(assets);

  try {
    state.coverImage = await loadImage(coverUrl);
  } catch {
    try {
      state.coverImage = await loadImage(normalizeAssetUrl(data.header_image));
    } catch {
      state.coverImage = null;
    }
  }
  drawCase(state.caseMode);
}

async function loadGame(appId) {
  clearError();
  setLoading(true, "Building editing kit…");
  els.results.hidden = true;
  els.suggestions.classList.remove("open");

  try {
    const data = await getAppDetails(appId);
    await renderKit(appId, data);
    state.selectedAppId = String(appId);
    els.results.hidden = false;
    history.replaceState(null, "", `?appid=${appId}`);
  } catch (err) {
    showError(err.message || "Something went wrong while loading Steam data.");
  } finally {
    setLoading(false);
  }
}

async function handleGetAssets() {
  clearError();
  const value = els.query.value.trim();
  if (!value) {
    showError("Enter a game name or paste a Steam store link.");
    return;
  }

  const directId = parseAppId(value);
  if (directId) {
    state.selectedAppId = directId;
    await loadGame(directId);
    return;
  }

  if (state.selectedAppId && !els.suggestions.classList.contains("open")) {
    await loadGame(state.selectedAppId);
    return;
  }

  setLoading(true, "Searching Steam…");
  try {
    const items = await searchGames(value);
    if (!items.length) {
      showError("No games matched that search.");
      setLoading(false);
      return;
    }
    state.selectedAppId = String(items[0].id);
    els.query.value = items[0].name;
    await loadGame(state.selectedAppId);
  } catch (err) {
    showError(err.message || "Search failed.");
    setLoading(false);
  }
}

function queueSearch(value) {
  clearTimeout(state.searchTimer);
  state.searchAbort?.abort();

  const directId = parseAppId(value);
  state.selectedAppId = directId;

  if (directId || value.length < 1) {
    setSearchBusy(false);
    els.suggestions.classList.remove("open");
    els.suggestions.innerHTML = "";
    return;
  }

  // Start suggesting from the first character.
  setSearchBusy(true);
  state.searchTimer = setTimeout(async () => {
    const seq = ++state.searchSeq;
    const ctrl = new AbortController();
    state.searchAbort = ctrl;
    try {
      const items = await searchGames(value, ctrl.signal);
      if (seq !== state.searchSeq) return;
      renderSuggestions(items);
    } catch (err) {
      if (err.name === "AbortError") return;
      if (seq !== state.searchSeq) return;
      els.suggestions.classList.remove("open");
    } finally {
      if (seq === state.searchSeq) setSearchBusy(false);
    }
  }, 90);
}

async function downloadLogo() {
  if (!state.logoUrl) return;
  await downloadUrl(state.logoUrl, `${slugify(els.gameTitle.textContent)}-logo.png`);
}

async function downloadCover() {
  if (!state.coverUrl) return;
  await downloadUrl(state.coverUrl, `${slugify(els.gameTitle.textContent)}-cover.jpg`);
}

async function downloadCasePng() {
  drawCase(state.caseMode);
  const blob = await new Promise((resolve) => els.caseCanvas.toBlob(resolve, "image/png"));
  if (!blob) {
    showError("Could not export case mockup. The cover may be blocked by CORS.");
    return;
  }
  await downloadBlob(blob, `${slugify(els.gameTitle.textContent)}-case-${state.caseMode}.png`);
}

async function downloadPriceTag() {
  const width = 1200;
  const height = 520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const withBg = els.priceBg.checked;

  if (withBg) {
    const grd = ctx.createLinearGradient(0, 0, width, height);
    grd.addColorStop(0, "#141821");
    grd.addColorStop(1, "#0b0e14");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  try {
    const logo = await loadImage(state.logoUrl);
    const maxW = 520;
    const maxH = 280;
    const scale = Math.min(maxW / logo.width, maxH / logo.height);
    const lw = logo.width * scale;
    const lh = logo.height * scale;
    ctx.drawImage(logo, 80, (height - lh) / 2, lw, lh);
  } catch {
    /* skip logo */
  }

  ctx.fillStyle = "#9aa3b5";
  ctx.font = "700 28px Plus Jakarta Sans, sans-serif";
  ctx.fillText("STEAM", 700, 190);
  ctx.fillStyle = "#b4e414";
  ctx.font = "800 96px Plus Jakarta Sans, sans-serif";
  ctx.fillText(els.priceAmount.textContent || "—", 700, 300);
  if (!els.priceWas.hidden && els.priceWas.textContent) {
    ctx.fillStyle = "#667086";
    ctx.font = "600 32px Plus Jakarta Sans, sans-serif";
    ctx.fillText(els.priceWas.textContent, 700, 350);
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  await downloadBlob(blob, `${slugify(els.gameTitle.textContent)}-price-tag.png`);
}

async function downloadInfoCard() {
  const width = 760;
  const height = 1100;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#10141c";
  ctx.fillRect(0, 0, width, height);

  try {
    const header = await loadImage(els.infoHeader.src);
    const headerH = Math.round(width * 0.5625);
    ctx.drawImage(header, 0, 0, width, headerH);

    let y = headerH + 36;
    ctx.fillStyle = "#f4f6fb";
    ctx.font = "800 42px Plus Jakarta Sans, sans-serif";
    wrapText(ctx, els.gameTitle.textContent, 36, y, width - 72, 48);
    y += 90;

    ctx.fillStyle = "#c8d0e0";
    ctx.font = "500 28px Plus Jakarta Sans, sans-serif";
    y = wrapText(ctx, els.infoDesc.textContent, 36, y, width - 72, 38) + 36;

    const rows = [
      ["Reviews", reviewLabel(state.current)],
      ["Release", formatDate(state.current?.release_date)],
      ["Developer", (state.current?.developers || []).join(", ") || "—"],
      ["Publisher", (state.current?.publishers || []).join(", ") || "—"],
      ["Price", priceText(state.current || {})],
    ];

    for (const [label, value] of rows) {
      ctx.fillStyle = "#9aa3b5";
      ctx.font = "700 24px Plus Jakarta Sans, sans-serif";
      ctx.fillText(label, 36, y);
      ctx.fillStyle = "#f4f6fb";
      ctx.font = "600 26px Plus Jakarta Sans, sans-serif";
      wrapText(ctx, value, 220, y, width - 256, 34);
      y += 56;
    }
  } catch (err) {
    showError(err.message || "Could not render info card.");
    return;
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  await downloadBlob(blob, `${slugify(els.gameTitle.textContent)}-info-card.png`);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let cursor = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = word;
      cursor += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cursor);
  return cursor;
}

async function copyInfoText() {
  const data = state.current;
  if (!data) return;
  const text = [
    data.name,
    stripHtml(data.short_description),
    `Reviews: ${reviewLabel(data)}`,
    `Release: ${formatDate(data.release_date)}`,
    `Developer: ${(data.developers || []).join(", ") || "—"}`,
    `Publisher: ${(data.publishers || []).join(", ") || "—"}`,
    `Price: ${priceText(data)}`,
    els.steamLink.href,
  ].join("\n");
  await navigator.clipboard.writeText(text);
  els.copyInfo.textContent = "Copied";
  setTimeout(() => {
    els.copyInfo.textContent = "Copy text";
  }, 1200);
}

function openViewer(asset) {
  state.viewerAsset = asset;
  els.viewerTitle.textContent = asset.label;
  els.viewerBody.innerHTML = "";
  const img = document.createElement("img");
  img.src = asset.url;
  img.alt = asset.label;
  els.viewerBody.appendChild(img);
  els.viewer.classList.add("open");
}

function closeViewer() {
  els.viewer.classList.remove("open");
  els.viewerBody.innerHTML = "";
  state.viewerAsset = null;
}

els.query.addEventListener("input", () => {
  queueSearch(els.query.value.trim());
});

els.query.addEventListener("keydown", (event) => {
  const options = [...els.suggestions.querySelectorAll(".suggestion[data-id]")];
  if (!options.length || !els.suggestions.classList.contains("open")) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleGetAssets();
    }
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    state.activeSuggestion = (state.activeSuggestion + 1) % options.length;
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    state.activeSuggestion = (state.activeSuggestion - 1 + options.length) % options.length;
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (state.activeSuggestion >= 0) options[state.activeSuggestion].click();
    else handleGetAssets();
    return;
  } else if (event.key === "Escape") {
    els.suggestions.classList.remove("open");
    return;
  } else {
    return;
  }

  options.forEach((el, index) => {
    el.setAttribute("aria-selected", index === state.activeSuggestion ? "true" : "false");
  });
});

els.suggestions.addEventListener("click", (event) => {
  const button = event.target.closest(".suggestion[data-id]");
  if (!button) return;
  state.selectedAppId = button.dataset.id;
  els.query.value = button.querySelector("strong")?.textContent || "";
  els.suggestions.classList.remove("open");
  loadGame(state.selectedAppId);
});

els.getAssets.addEventListener("click", handleGetAssets);

els.currency.addEventListener("change", () => {
  state.appCache.clear();
  if (state.selectedAppId) loadGame(state.selectedAppId);
});

els.caseMode.addEventListener("click", (event) => {
  const btn = event.target.closest(".seg-btn");
  if (!btn) return;
  state.caseMode = btn.dataset.mode;
  for (const el of els.caseMode.querySelectorAll(".seg-btn")) {
    el.classList.toggle("active", el === btn);
  }
  drawCase(state.caseMode);
});

els.downloadLogo.addEventListener("click", downloadLogo);
els.downloadCover.addEventListener("click", downloadCover);
els.downloadCase.addEventListener("click", downloadCasePng);
els.downloadPrice.addEventListener("click", downloadPriceTag);
els.downloadInfo.addEventListener("click", downloadInfoCard);
els.copyInfo.addEventListener("click", copyInfoText);
els.priceBg.addEventListener("change", () => {
  els.priceTag.style.background = els.priceBg.checked ? "" : "transparent";
});

els.trailers.addEventListener("click", (event) => {
  const button = event.target.closest(".trailer-download");
  if (!button || button.disabled) return;
  downloadUrl(button.dataset.url, button.dataset.filename);
});

els.artGrid.addEventListener("click", (event) => {
  const card = event.target.closest(".asset-card");
  if (!card) return;
  const asset = state.assets[Number(card.dataset.index)];
  if (asset) openViewer(asset);
});

els.viewerDownload.addEventListener("click", () => {
  if (!state.viewerAsset) return;
  const name = `${slugify(els.gameTitle.textContent)}-${slugify(state.viewerAsset.label)}`;
  const filename = filenameFromUrl(state.viewerAsset.url, `${name}.jpg`);
  downloadUrl(state.viewerAsset.url, filename);
});

els.viewerClose.addEventListener("click", closeViewer);
els.viewer.addEventListener("click", (event) => {
  if (event.target === els.viewer) closeViewer();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && els.viewer.classList.contains("open")) closeViewer();
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".search-wrap")) {
    els.suggestions.classList.remove("open");
  }
});

const params = new URLSearchParams(location.search);
const bootId = params.get("appid") || parseAppId(params.get("url") || "");
if (bootId) {
  els.query.value = bootId;
  loadGame(bootId);
}
