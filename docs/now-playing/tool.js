const T = window.SteamKitTools;
const els = {
  game: document.getElementById("game"),
  status: document.getElementById("status"),
  label: document.getElementById("label"),
  accent: document.getElementById("accent"),
  cover: document.getElementById("cover"),
  labelPreview: document.getElementById("label-preview"),
  titlePreview: document.getElementById("title-preview"),
  statusPreview: document.getElementById("status-preview"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

function render() {
  const accent = els.accent.value || "#ff7a18";
  els.labelPreview.textContent = els.label.value.trim() || "Now Playing";
  els.labelPreview.style.color = accent;
  els.titlePreview.textContent = els.game.value.trim() || "Untitled";
  els.statusPreview.textContent = els.status.value.trim() || "";
  els.cover.style.background = `linear-gradient(145deg, ${accent}, #1b2838)`;
}

async function downloadPng() {
  const accent = els.accent.value || "#ff7a18";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = 980;
  canvas.height = 220;
  T.roundRect(ctx, 0, 0, canvas.width, canvas.height, 28, "rgba(12,14,18,0.92)");
  const grd = ctx.createLinearGradient(36, 36, 160, 160);
  grd.addColorStop(0, accent);
  grd.addColorStop(1, "#1b2838");
  T.roundRect(ctx, 36, 48, 124, 124, 18, grd);
  ctx.fillStyle = accent;
  ctx.font = "800 20px Plus Jakarta Sans, Arial";
  ctx.fillText((els.label.value.trim() || "Now Playing").toUpperCase(), 190, 78);
  ctx.fillStyle = "#fff";
  ctx.font = "800 40px Plus Jakarta Sans, Arial";
  ctx.fillText(els.game.value.trim() || "Untitled", 190, 128);
  ctx.fillStyle = "#9aa3b5";
  ctx.font = "600 24px Plus Jakarta Sans, Arial";
  ctx.fillText(els.status.value.trim() || "", 190, 168);
  await T.downloadCanvas(canvas, `${T.slugify(els.game.value)}-now-playing.png`);
}

for (const el of [els.game, els.status, els.label, els.accent]) {
  el.addEventListener("input", render);
}
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () =>
  T.copyText(`${els.label.value}: ${els.game.value} — ${els.status.value}`)
);
render();
