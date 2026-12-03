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
  infoStyle: document.getElementById("info-style"),
  steamInfoCard: document.getElementById("steam-info-card"),
  steamInfoHeader: document.getElementById("steam-info-header"),
  steamInfoDesc: document.getElementById("steam-info-desc"),
  steamInfoRows: document.getElementById("steam-info-rows"),
  steamTagsWrap: document.getElementById("steam-tags-wrap"),
  steamTags: document.getElementById("steam-tags"),
  priceLogo: document.getElementById("price-logo"),
  priceAmount: document.getElementById("price-amount"),
  priceWas: document.getElementById("price-was"),
  priceTag: document.getElementById("price-tag"),
  priceStyle: document.getElementById("price-style"),
  steamPriceWrap: document.getElementById("steam-price-wrap"),
  steamBuy: document.getElementById("steam-buy"),
  steamBuyPrice: document.getElementById("steam-buy-price"),
  priceBg: document.getElementById("price-bg"),
  priceBgLabel: document.getElementById("price-bg-label"),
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
  infoStyle: "custom",
  priceStyle: "custom",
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

// Cloudflare Pages hosts the Steam proxy Functions. Same-origin on *.pages.dev / localhost;
// GitHub Pages falls back to this production API so typeahead keeps working.
const CF_API = "https://steam-kit.pages.dev";

function apiOrigin() {
  const host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".pages.dev")) {
    return "";
  }
  return CF_API;
}

function apiUrl(path) {
  return `${apiOrigin()}${path}`;
}

async function fetchJsonFast(targetPath, { signal, timeoutMs = 6000 } = {}) {
  const urls = [apiUrl(targetPath)];
  // If we're already on the CF host, also try relative just in case.
  if (apiOrigin() && !urls.includes(targetPath)) urls.push(targetPath);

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
  const key = `${term.toLowerCase()}:${els.currency.value || "US"}`;
  if (state.cache.has(key)) return state.cache.get(key);

  const cc = els.currency.value || "US";
  const data = await fetchJsonFast(
    `/api/search?term=${encodeURIComponent(term)}&cc=${encodeURIComponent(cc)}`,
    { signal, timeoutMs: 5000 }
  );
  if (data?.error && !Array.isArray(data.items)) {
    throw new Error(data.error);
  }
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
  const data = await fetchJsonFast(
    `/api/app?appids=${encodeURIComponent(appId)}&cc=${encodeURIComponent(cc)}`,
    { timeoutMs: 8000 }
  );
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
    apiUrl(`/api/download?url=${encodeURIComponent(safeUrl)}&filename=${encodeURIComponent(filename)}`),
    apiUrl(`/api/proxy?url=${encodeURIComponent(safeUrl)}`),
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
  const all = data.steamkit_reviews?.all;
  if (all?.score_desc) {
    const count = all.total ? ` (${all.total.toLocaleString()})` : "";
    return `${all.score_desc}${count}`;
  }
  const rec = data.recommendations?.total;
  if (!rec) return "—";
  return `${rec.toLocaleString()} reviews`;
}

function steamReviewLine(summary) {
  if (!summary?.score_desc) return "—";
  const count = summary.total ? ` (${summary.total.toLocaleString()})` : "";
  return { label: summary.score_desc, count, html: `${summary.score_desc}${count}` };
}

function priceText(data) {
  if (data.is_free) return "Free To Play";
  return data.price_overview?.final_formatted || "N/A";
}

function collectSteamTags(data) {
  const tags = [];
  const seen = new Set();
  const push = (value) => {
    const text = String(value || "").trim();
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    tags.push(text);
  };
  for (const tag of data.steamkit_tags || []) push(tag);
  for (const genre of data.genres || []) push(genre.description);
  for (const cat of data.categories || []) push(cat.description);
  return tags.slice(0, 5);
}

function setStyleToggle(groupEl, style) {
  for (const btn of groupEl.querySelectorAll(".seg-btn")) {
    btn.classList.toggle("active", btn.dataset.style === style);
  }
}

function applyInfoStyle(style = state.infoStyle) {
  state.infoStyle = style;
  setStyleToggle(els.infoStyle, style);
  els.infoCard.hidden = style !== "custom";
  els.steamInfoCard.hidden = style !== "steam";
}

function applyPriceStyle(style = state.priceStyle) {
  state.priceStyle = style;
  setStyleToggle(els.priceStyle, style);
  els.priceTag.hidden = style !== "custom";
  els.steamPriceWrap.hidden = style !== "steam";
  els.priceBgLabel.hidden = style !== "custom";
}

function renderSteamInfo(data, headerUrl) {
  els.steamInfoHeader.src = headerUrl;
  els.steamInfoDesc.textContent = stripHtml(data.short_description) || "No description.";

  const recent = steamReviewLine(data.steamkit_reviews?.recent);
  const all = steamReviewLine(data.steamkit_reviews?.all);
  const recentLabel = data.steamkit_reviews?.recent?.label || "Recent Reviews";
  const allLabel = data.steamkit_reviews?.all?.label || "All Reviews";
  const developers = data.developers || [];
  const publishers = data.publishers || [];

  const row = (label, valueHtml) => `
    <div class="steam-info-row">
      <div class="label">${escapeHtml(label)}</div>
      <div class="value">${valueHtml}</div>
    </div>`;

  const linkList = (items, kind) =>
    items.length
      ? items
          .map(
            (name) =>
              `<a class="linkish" href="https://store.steampowered.com/search/?${kind}=${encodeURIComponent(
                name
              )}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`
          )
          .join(", ")
      : "—";

  const recentHtml =
    recent === "—"
      ? "—"
      : `<span class="linkish">${escapeHtml(recent.label)}</span>${escapeHtml(recent.count)}`;
  const allHtml =
    all === "—"
      ? "—"
      : `<span class="linkish">${escapeHtml(all.label)}</span>${escapeHtml(all.count)}`;

  els.steamInfoRows.innerHTML = [
    row(recentLabel, recentHtml),
    row(allLabel, allHtml),
    row("Release Date", escapeHtml(formatDate(data.release_date))),
    row("Developer", linkList(developers, "developer")),
    row("Publisher", linkList(publishers, "publisher")),
  ].join("");

  const tags = collectSteamTags(data);
  if (!tags.length) {
    els.steamTagsWrap.hidden = true;
    els.steamTags.innerHTML = "";
    return;
  }
  els.steamTagsWrap.hidden = false;
  els.steamTags.innerHTML =
    tags.map((tag) => `<span class="steam-tag">${escapeHtml(tag)}</span>`).join("") +
    `<span class="steam-tag plus">+</span>`;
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

  const headerUrl = normalizeAssetUrl(
    data.header_image || `${CDN}/${appId}/capsule_616x353.jpg` || coverUrl
  );
  els.infoHeader.src = headerUrl;
  els.infoDesc.textContent = stripHtml(data.short_description) || "No description.";
  els.infoMeta.innerHTML = `
    <div><dt>Reviews</dt><dd>${escapeHtml(reviewLabel(data))}</dd></div>
    <div><dt>Release</dt><dd>${escapeHtml(formatDate(data.release_date))}</dd></div>
    <div><dt>Developer</dt><dd>${escapeHtml((data.developers || []).join(", ") || "—")}</dd></div>
    <div><dt>Publisher</dt><dd>${escapeHtml((data.publishers || []).join(", ") || "—")}</dd></div>
  `;
  renderSteamInfo(data, headerUrl);
  applyInfoStyle(state.infoStyle);

  els.priceLogo.src = logoUrl;
  const amount = priceText(data);
  els.priceAmount.textContent = amount;
  els.steamBuyPrice.textContent = amount;
  if (data.price_overview?.discount_percent > 0) {
    els.priceWas.hidden = false;
    els.priceWas.textContent = data.price_overview.initial_formatted || "";
  } else {
    els.priceWas.hidden = true;
  }
  applyPriceStyle(state.priceStyle);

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

async function downloadCustomPriceTag() {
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

async function downloadSteamPriceTag() {
  const price = els.steamBuyPrice.textContent || "—";
  const padX = 24;
  const height = 64;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = '400 28px "Motiva Sans", Arial, Helvetica, sans-serif';
  const priceW = Math.ceil(ctx.measureText(price).width) + padX * 2;
  const btnW = Math.ceil(ctx.measureText("Add to Cart").width) + padX * 2 + 8;
  canvas.width = priceW + btnW;
  canvas.height = height;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, priceW, height);

  const grd = ctx.createLinearGradient(0, 0, 0, height);
  grd.addColorStop(0, "#a4d007");
  grd.addColorStop(1, "#536904");
  ctx.fillStyle = grd;
  ctx.fillRect(priceW, 0, btnW, height);
  ctx.strokeStyle = "#172407";
  ctx.lineWidth = 2;
  ctx.strokeRect(priceW + 1, 1, btnW - 2, height - 2);

  ctx.fillStyle = "#ffffff";
  ctx.font = '400 28px "Motiva Sans", Arial, Helvetica, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(price, padX, height / 2 + 1);

  ctx.fillStyle = "#d2e885";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  ctx.fillText("Add to Cart", priceW + padX, height / 2 + 1);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  await downloadBlob(blob, `${slugify(els.gameTitle.textContent)}-steam-price-tag.png`);
}

async function downloadPriceTag() {
  if (state.priceStyle === "steam") {
    await downloadSteamPriceTag();
    return;
  }
  await downloadCustomPriceTag();
}

async function downloadCustomInfoCard() {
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

async function downloadSteamInfoCard() {
  const data = state.current;
  if (!data) return;

  const width = 920;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = '"Motiva Sans", Arial, Helvetica, sans-serif';

  let header;
  try {
    header = await loadImage(els.steamInfoHeader.src);
  } catch (err) {
    showError(err.message || "Could not render Steam info card.");
    return;
  }

  const headerH = Math.round(width * (215 / 460));
  const desc = stripHtml(data.short_description) || "No description.";
  const recent = steamReviewLine(data.steamkit_reviews?.recent);
  const all = steamReviewLine(data.steamkit_reviews?.all);
  const recentLabel = (data.steamkit_reviews?.recent?.label || "Recent Reviews").toUpperCase();
  const allLabel = (data.steamkit_reviews?.all?.label || "All Reviews").toUpperCase();
  const tags = collectSteamTags(data);

  const rows = [
    [recentLabel, recent === "—" ? "—" : `${recent.label}${recent.count}`],
    [allLabel, all === "—" ? "—" : `${all.label}${all.count}`],
    ["RELEASE DATE", formatDate(data.release_date)],
    ["DEVELOPER", (data.developers || []).join(", ") || "—"],
    ["PUBLISHER", (data.publishers || []).join(", ") || "—"],
  ];

  // Measure body height.
  ctx.font = `300 26px ${font}`;
  const descLines = measureWrap(ctx, desc, width - 56, 34);
  let bodyH = 28 + descLines.length * 34 + 24 + rows.length * 30 + 18;
  if (tags.length) bodyH += 56;
  bodyH += 20;

  canvas.width = width;
  canvas.height = headerH + bodyH;

  ctx.fillStyle = "#1b2838";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.drawImage(header, 0, 0, width, headerH);

  let y = headerH + 34;
  ctx.fillStyle = "#c6d4df";
  ctx.font = `300 26px ${font}`;
  y = wrapText(ctx, desc, 28, y, width - 56, 34) + 28;

  for (const [label, value] of rows) {
    ctx.fillStyle = "#8f98a0";
    ctx.font = `400 18px ${font}`;
    ctx.fillText(label, 28, y);
    const isLink = label.includes("REVIEW") || label === "DEVELOPER" || label === "PUBLISHER";
    if (isLink && value !== "—") {
      const score = value.match(/^([^()]+)/)?.[1]?.trim() || value;
      const rest = value.slice(score.length);
      ctx.fillStyle = "#67c1f5";
      ctx.font = `400 22px ${font}`;
      ctx.fillText(score, 250, y);
      ctx.fillStyle = "#acb2b8";
      ctx.fillText(rest, 250 + ctx.measureText(score).width, y);
    } else {
      ctx.fillStyle = "#acb2b8";
      ctx.font = `400 22px ${font}`;
      ctx.fillText(value, 250, y);
    }
    y += 30;
  }

  if (tags.length) {
    y += 10;
    ctx.fillStyle = "#8f98a0";
    ctx.font = `400 18px ${font}`;
    ctx.fillText("Popular user-defined tags for this product:", 28, y);
    y += 18;
    let x = 28;
    ctx.font = `400 18px ${font}`;
    for (const tag of [...tags, "+"]) {
      const tw = Math.ceil(ctx.measureText(tag).width) + 16;
      ctx.fillStyle = "rgba(103, 193, 245, 0.2)";
      ctx.fillRect(x, y, tw, 26);
      ctx.fillStyle = "#67c1f5";
      ctx.fillText(tag, x + 8, y + 18);
      x += tw + 4;
    }
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  await downloadBlob(blob, `${slugify(els.gameTitle.textContent)}-steam-info-card.png`);
}

function measureWrap(ctx, text, maxWidth, lineHeight) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

async function downloadInfoCard() {
  if (state.infoStyle === "steam") {
    await downloadSteamInfoCard();
    return;
  }
  await downloadCustomInfoCard();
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

els.infoStyle.addEventListener("click", (event) => {
  const btn = event.target.closest(".seg-btn");
  if (!btn) return;
  applyInfoStyle(btn.dataset.style);
});

els.priceStyle.addEventListener("click", (event) => {
  const btn = event.target.closest(".seg-btn");
  if (!btn) return;
  applyPriceStyle(btn.dataset.style);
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
