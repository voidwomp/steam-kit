const T = window.SteamKitTools;
const els = {
  title: document.getElementById("title"),
  subtitle: document.getElementById("subtitle"),
  accent: document.getElementById("accent"),
  style: document.getElementById("style"),
  bar: document.getElementById("bar"),
  card: document.getElementById("card"),
  titlePreview: document.getElementById("title-preview"),
  subtitlePreview: document.getElementById("subtitle-preview"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

function render() {
  const accent = els.accent.value || "#ff7a18";
  els.titlePreview.textContent = els.title.value.trim() || "Title";
  els.subtitlePreview.textContent = els.subtitle.value.trim() || "";
  els.bar.style.background = accent;
  els.bar.style.display = els.style.value === "bar" ? "block" : "none";
  if (els.style.value === "pill") {
    els.card.style.borderRadius = "999px";
    els.bar.style.display = "none";
  } else if (els.style.value === "split") {
    els.card.style.borderRadius = "4px";
    els.bar.style.display = "block";
    els.bar.style.height = "100%";
    els.bar.style.width = "8px";
    els.card.style.gridTemplateColumns = "8px 1fr";
    els.card.style.display = "grid";
  } else {
    els.card.style.borderRadius = "4px";
    els.card.style.display = "grid";
    els.card.style.gridTemplateColumns = "";
    els.bar.style.height = "8px";
    els.bar.style.width = "100%";
  }
}

async function downloadPng() {
  const accent = els.accent.value || "#ff7a18";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = 1280;
  canvas.height = 220;
  T.roundRect(ctx, 40, 40, 1100, 140, els.style.value === "pill" ? 70 : 8, "rgba(10,12,16,0.92)");
  if (els.style.value === "split") {
    ctx.fillStyle = accent;
    ctx.fillRect(40, 40, 12, 140);
  } else if (els.style.value === "bar") {
    ctx.fillStyle = accent;
    ctx.fillRect(40, 40, 1100, 10);
  }
  ctx.fillStyle = "#fff";
  ctx.font = "800 44px Plus Jakarta Sans, Arial";
  ctx.fillText(els.title.value.trim() || "Title", 70, 115);
  ctx.fillStyle = "#9aa3b5";
  ctx.font = "600 26px Plus Jakarta Sans, Arial";
  ctx.fillText(els.subtitle.value.trim() || "", 70, 155);
  await T.downloadCanvas(canvas, `${T.slugify(els.title.value)}-lower-third.png`);
}

for (const el of [els.title, els.subtitle, els.accent, els.style]) {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
}
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () => T.copyText(`${els.title.value}\n${els.subtitle.value}`));
render();
