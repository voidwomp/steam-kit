const CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps";

const els = {
  query: document.getElementById("query"),
  getAssets: document.getElementById("get-assets"),
  suggestions: document.getElementById("suggestions"),
  status: document.getElementById("status"),
  statusText: document.getElementById("status-text"),
  error: document.getElementById("error"),
  results: document.getElementById("results"),
  coverImg: document.getElementById("cover-img"),
  logoImg: document.getElementById("logo-img"),
  gameTitle: document.getElementById("game-title"),
  gameDesc: document.getElementById("game-desc"),
  gameTags: document.getElementById("game-tags"),
  priceAmount: document.getElementById("price-amount"),
  priceDiscount: document.getElementById("price-discount"),
  priceSub: document.getElementById("price-sub"),
  trailers: document.getElementById("trailers"),
  artGrid: document.getElementById("art-grid"),
  viewer: document.getElementById("viewer"),
  viewerTitle: document.getElementById("viewer-title"),
  viewerBody: document.getElementById("viewer-body"),
  viewerDownload: document.getElementById("viewer-download"),
  viewerClose: document.getElementById("viewer-close"),
};

let selectedAppId = null;
let searchTimer = null;
let activeSuggestion = -1;
let currentAssets = [];
let viewerAsset = null;

function showError(message) {
  els.error.textContent = message;
  els.error.classList.add("visible");
}

function clearError() {
  els.error.textContent = "";
  els.error.classList.remove("visible");
}

function setLoading(on, text = "Fetching Steam assets…") {
  els.status.classList.toggle("visible", on);
  els.statusText.textContent = text;
  els.getAssets.disabled = on;
}

function parseAppId(input) {
  const raw = input.trim();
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

async function steamFetch(path) {
  const localUrl = `/api/${path}`;
  try {
    const res = await fetch(localUrl);
    const type = res.headers.get("content-type") || "";
    if (res.ok && type.includes("application/json")) {
      return res.json();
    }
    if (res.ok && !type.includes("application/json")) {
      // Static hosts may serve HTML for unknown /api routes — use fallback.
    } else if (res.status !== 404) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Steam request failed (${res.status})`);
    }
  } catch (err) {
    if (err instanceof TypeError || String(err.message || "").includes("Failed to fetch")) {
      // Fall through to public CORS bridge for static hosts without Functions.
    } else if (!String(err.message || "").includes("404")) {
      throw err;
    }
  }

  const target =
    path.startsWith("search?")
      ? `https://store.steampowered.com/api/storesearch/?${path.slice("search?".length)}&l=english&cc=US`
      : path.startsWith("app?")
        ? `https://store.steampowered.com/api/appdetails?${path.slice("app?".length)}&l=english&cc=US`
        : null;

  if (!target) throw new Error("Unknown Steam request");

  const proxied = `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`;
  const res = await fetch(proxied);
  if (!res.ok) throw new Error(`Steam request failed (${res.status})`);
  return res.json();
}

async function searchGames(term) {
  const data = await steamFetch(`search?term=${encodeURIComponent(term)}`);
  return Array.isArray(data.items) ? data.items : [];
}

async function getAppDetails(appId) {
  const data = await steamFetch(`app?appids=${encodeURIComponent(appId)}`);
  const entry = data?.[appId];
  if (!entry?.success || !entry.data) {
    throw new Error("Game not found on Steam. Check the App ID or link.");
  }
  return entry.data;
}

async function urlExists(url) {
  try {
    const res = await fetch(`/api/exists?url=${encodeURIComponent(url)}`);
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.ok);
    }
  } catch {
    /* ignore and probe directly */
  }
  try {
    const res = await fetch(url, { method: "HEAD", mode: "cors" });
    return res.ok;
  } catch {
    // Many Steam CDN responses block CORS HEAD; assume candidate exists and let img onerror clean up.
    return true;
  }
}

function normalizeAssetUrl(url) {
  if (!url) return "";
  return String(url).replace(/^http:\/\//i, "https://");
}

function filenameFromUrl(url, fallback) {
  try {
    const path = new URL(url).pathname;
    const base = path.split("/").pop();
    if (base && base.includes(".")) return base.split("?")[0];
  } catch {
    /* ignore */
  }
  return fallback;
}

async function downloadUrl(url, filename) {
  const safeUrl = normalizeAssetUrl(url);
  try {
    const proxy = `/api/download?url=${encodeURIComponent(safeUrl)}&filename=${encodeURIComponent(filename)}`;
    let res = await fetch(proxy);
    const type = res.headers.get("content-type") || "";
    if (!res.ok || type.includes("text/html")) {
      res = await fetch(safeUrl);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  } catch {
    window.open(safeUrl, "_blank", "noopener,noreferrer");
  }
}

function renderSuggestions(items) {
  if (!items.length) {
    els.suggestions.classList.remove("open");
    els.suggestions.innerHTML = "";
    activeSuggestion = -1;
    return;
  }

  els.suggestions.innerHTML = items
    .slice(0, 8)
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
  activeSuggestion = -1;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderPrice(data) {
  const overview = data.price_overview;
  const isFree = data.is_free;

  els.priceDiscount.hidden = true;
  els.priceSub.textContent = "";

  if (isFree) {
    els.priceAmount.textContent = "Free";
    els.priceAmount.classList.add("free");
    return;
  }

  els.priceAmount.classList.remove("free");

  if (!overview) {
    els.priceAmount.textContent = "N/A";
    els.priceSub.textContent = "Price unavailable for this region";
    return;
  }

  els.priceAmount.textContent = overview.final_formatted || "—";
  if (overview.discount_percent > 0) {
    els.priceDiscount.hidden = false;
    els.priceDiscount.textContent = `-${overview.discount_percent}%`;
    els.priceSub.textContent = `Was ${overview.initial_formatted}`;
  }
}

async function collectAssets(appId, data) {
  const candidates = [
    { key: "logo", label: "Logo", url: `${CDN}/${appId}/logo.png`, contain: true },
    { key: "logo2x", label: "Logo @2x", url: `${CDN}/${appId}/logo_2x.png`, contain: true },
    { key: "cover", label: "Library cover", url: `${CDN}/${appId}/library_600x900_2x.jpg` },
    { key: "cover1x", label: "Library cover", url: `${CDN}/${appId}/library_600x900.jpg` },
    { key: "hero", label: "Library hero", url: `${CDN}/${appId}/library_hero.jpg` },
    { key: "hero2x", label: "Library hero @2x", url: `${CDN}/${appId}/library_hero_2x.jpg` },
    { key: "header", label: "Header", url: `${CDN}/${appId}/header.jpg` },
    { key: "capsule", label: "Capsule", url: `${CDN}/${appId}/capsule_616x353.jpg` },
    { key: "hero_capsule", label: "Hero capsule", url: `${CDN}/${appId}/hero_capsule.jpg` },
    { key: "page_bg", label: "Page background", url: `${CDN}/${appId}/page_bg_generated_v6b.jpg` },
    {
      key: "page_bg_raw",
      label: "Raw background",
      url: normalizeAssetUrl(data.background_raw || data.background),
    },
  ].filter((item) => item.url);

  if (data.header_image) {
    candidates.unshift({
      key: "store_header",
      label: "Store header",
      url: normalizeAssetUrl(data.header_image),
    });
  }

  const screenshots = (data.screenshots || []).map((shot, index) => ({
    key: `screenshot-${index + 1}`,
    label: `Screenshot ${index + 1}`,
    url: normalizeAssetUrl(shot.path_full),
    thumb: normalizeAssetUrl(shot.path_thumbnail),
  }));

  const unique = [];
  const seen = new Set();
  for (const item of [...candidates, ...screenshots]) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    unique.push({
      ...item,
      url: normalizeAssetUrl(item.url),
      thumb: item.thumb ? normalizeAssetUrl(item.thumb) : undefined,
    });
  }

  const checked = [];
  for (const item of unique) {
    if (item.key.startsWith("screenshot")) {
      checked.push(item);
      continue;
    }
    const ok = await urlExists(item.url);
    if (ok) checked.push(item);
  }

  return checked;
}

function renderArt(assets) {
  currentAssets = assets;
  if (!assets.length) {
    els.artGrid.innerHTML = `<p class="empty-note">No artwork found for this title.</p>`;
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
            <span>Click to view</span>
          </div>
        </button>`;
    })
    .join("");
}

function trailerMp4Url(movie) {
  const legacy = normalizeAssetUrl(movie.mp4?.max || movie.mp4?.["480"] || "");
  if (legacy) return legacy;
  if (!movie?.id) return "";
  // Steam still hosts progressive MP4s under the movie/depot id even when
  // appdetails only returns HLS/DASH manifests.
  return `${CDN}/${movie.id}/movie_max.mp4`;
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
      const webm = normalizeAssetUrl(movie.webm?.max || movie.webm?.["480"] || "");
      const poster = normalizeAssetUrl(movie.thumbnail || "");
      const hls = normalizeAssetUrl(movie.hls_h264 || "");
      const title = movie.name || `Trailer ${index + 1}`;
      const safeName = slugify(appName || "steam-game");
      const file = `${safeName}-trailer-${index + 1}.mp4`;
      const playable = mp4 || webm;
      return `
        <article class="trailer-card">
          ${
            playable
              ? `<video class="poster" controls preload="metadata" poster="${poster}" src="${playable}"></video>`
              : `<img class="poster" src="${poster}" alt="${escapeHtml(title)}" />`
          }
          <div class="trailer-body">
            <h4>${escapeHtml(title)}</h4>
            <p>Highest quality progressive MP4 from Steam${hls ? " (HLS also listed on store)." : "."}</p>
            <div class="trailer-actions">
              <button
                class="btn btn-ghost btn-download trailer-download"
                type="button"
                data-url="${mp4}"
                data-filename="${file}"
                ${mp4 ? "" : "disabled"}
              >
                Download MP4 (highest quality)
              </button>
            </div>
          </div>
        </article>`;
    })
    .join("");
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "steam-asset";
}

function openViewer(asset) {
  viewerAsset = asset;
  els.viewerTitle.textContent = asset.label;
  els.viewerBody.innerHTML = "";
  if (asset.type === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.src = asset.url;
    els.viewerBody.appendChild(video);
  } else {
    const img = document.createElement("img");
    img.src = asset.url;
    img.alt = asset.label;
    els.viewerBody.appendChild(img);
  }
  els.viewer.classList.add("open");
}

function closeViewer() {
  els.viewer.classList.remove("open");
  els.viewerBody.innerHTML = "";
  viewerAsset = null;
}

async function loadGame(appId) {
  clearError();
  setLoading(true, "Pulling store page assets…");
  els.results.classList.remove("visible");
  els.suggestions.classList.remove("open");

  try {
    const data = await getAppDetails(appId);
    const assets = await collectAssets(appId, data);

    const cover =
      assets.find((a) => a.key === "cover" || a.key === "cover1x")?.url ||
      `${CDN}/${appId}/library_600x900.jpg`;
    const logo =
      assets.find((a) => a.key === "logo" || a.key === "logo2x")?.url ||
      data.header_image;

    els.coverImg.src = cover;
    els.coverImg.onerror = () => {
      els.coverImg.src = data.header_image;
    };

    els.logoImg.src = logo;
    els.logoImg.onerror = () => {
      els.logoImg.style.display = "none";
    };
    els.logoImg.onload = () => {
      els.logoImg.style.display = "";
    };

    els.gameTitle.textContent = data.name || `App ${appId}`;
    els.gameDesc.textContent = (data.short_description || "").replace(/<[^>]+>/g, "") || "No description.";
    els.gameTags.innerHTML = (data.genres || [])
      .slice(0, 5)
      .map((g) => `<span class="tag">${escapeHtml(g.description)}</span>`)
      .join("");

    renderPrice(data);
    renderTrailers(data, data.name);
    renderArt(assets);

    selectedAppId = appId;
    els.results.classList.add("visible");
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
    selectedAppId = directId;
    await loadGame(directId);
    return;
  }

  if (selectedAppId && !els.suggestions.classList.contains("open")) {
    await loadGame(selectedAppId);
    return;
  }

  setLoading(true, "Searching Steam…");
  try {
    const items = await searchGames(value);
    if (!items.length) {
      showError("No games matched that search.");
      return;
    }
    selectedAppId = String(items[0].id);
    els.query.value = items[0].name;
    await loadGame(selectedAppId);
  } catch (err) {
    showError(err.message || "Search failed.");
    setLoading(false);
  }
}

els.query.addEventListener("input", () => {
  const value = els.query.value.trim();
  selectedAppId = parseAppId(value);
  clearTimeout(searchTimer);

  if (selectedAppId || value.length < 2) {
    els.suggestions.classList.remove("open");
    els.suggestions.innerHTML = "";
    return;
  }

  searchTimer = setTimeout(async () => {
    try {
      const items = await searchGames(value);
      renderSuggestions(items);
    } catch {
      els.suggestions.classList.remove("open");
    }
  }, 280);
});

els.query.addEventListener("keydown", (event) => {
  const options = [...els.suggestions.querySelectorAll(".suggestion")];
  if (!options.length || !els.suggestions.classList.contains("open")) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleGetAssets();
    }
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeSuggestion = (activeSuggestion + 1) % options.length;
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeSuggestion = (activeSuggestion - 1 + options.length) % options.length;
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (activeSuggestion >= 0) options[activeSuggestion].click();
    else handleGetAssets();
    return;
  } else if (event.key === "Escape") {
    els.suggestions.classList.remove("open");
    return;
  } else {
    return;
  }

  options.forEach((el, index) => {
    el.setAttribute("aria-selected", index === activeSuggestion ? "true" : "false");
  });
});

els.suggestions.addEventListener("click", (event) => {
  const button = event.target.closest(".suggestion");
  if (!button) return;
  selectedAppId = button.dataset.id;
  const name = button.querySelector("strong")?.textContent || "";
  els.query.value = name;
  els.suggestions.classList.remove("open");
  loadGame(selectedAppId);
});

els.getAssets.addEventListener("click", handleGetAssets);

els.artGrid.addEventListener("click", (event) => {
  const card = event.target.closest(".asset-card");
  if (!card) return;
  const asset = currentAssets[Number(card.dataset.index)];
  if (asset) openViewer(asset);
});

els.trailers.addEventListener("click", (event) => {
  const button = event.target.closest(".trailer-download");
  if (!button || button.disabled) return;
  downloadUrl(button.dataset.url, button.dataset.filename);
});

els.viewerDownload.addEventListener("click", () => {
  if (!viewerAsset) return;
  const name = `${slugify(els.gameTitle.textContent)}-${slugify(viewerAsset.label)}${
    viewerAsset.type === "video" ? ".mp4" : ""
  }`;
  const filename = filenameFromUrl(viewerAsset.url, name.includes(".") ? name : `${name}.jpg`);
  downloadUrl(viewerAsset.url, filename);
});

els.viewerClose.addEventListener("click", closeViewer);
els.viewer.addEventListener("click", (event) => {
  if (event.target === els.viewer) closeViewer();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && els.viewer.classList.contains("open")) closeViewer();
});

const params = new URLSearchParams(location.search);
const bootId = params.get("appid") || parseAppId(params.get("url") || "");
if (bootId) {
  els.query.value = bootId;
  loadGame(bootId);
}
