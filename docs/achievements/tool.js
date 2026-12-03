const T = window.SteamKitTools;
const els = {
  game: document.getElementById("game"),
  title: document.getElementById("title"),
  desc: document.getElementById("desc"),
  rare: document.getElementById("rare"),
  icon: document.getElementById("icon"),
  iconPreview: document.getElementById("icon-preview"),
  titlePreview: document.getElementById("title-preview"),
  descPreview: document.getElementById("desc-preview"),
  rarePreview: document.getElementById("rare-preview"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

function render() {
  els.iconPreview.textContent = els.icon.value || "🏆";
  els.titlePreview.textContent = els.title.value.trim() || "Achievement";
  els.descPreview.textContent = els.desc.value.trim() || "";
  els.rarePreview.textContent = `${Number(els.rare.value || 0)}% of players have this achievement`;
}

async function downloadPng() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = 900;
  canvas.height = 220;
  const grd = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grd.addColorStop(0, "#2a475e");
  grd.addColorStop(1, "#1b2838");
  T.roundRect(ctx, 0, 0, canvas.width, canvas.height, 10, grd);
  T.roundRect(ctx, 28, 40, 120, 120, 8, "#5d7b20");
  ctx.fillStyle = "#fff";
  ctx.font = "64px Arial";
  ctx.fillText(els.icon.value || "🏆", 54, 122);
  ctx.fillStyle = "#acdbf5";
  ctx.font = "22px Arial";
  ctx.fillText("Achievement Unlocked", 180, 70);
  ctx.fillStyle = "#fff";
  ctx.font = "700 34px Arial";
  ctx.fillText(els.title.value.trim() || "Achievement", 180, 116);
  ctx.fillStyle = "#c6d4df";
  ctx.font = "24px Arial";
  ctx.fillText(els.desc.value.trim() || "", 180, 152);
  ctx.fillStyle = "#8f98a0";
  ctx.font = "20px Arial";
  ctx.fillText(`${Number(els.rare.value || 0)}% of players have this achievement`, 180, 186);
  await T.downloadCanvas(
    canvas,
    `${T.slugify(els.game.value || "game")}-${T.slugify(els.title.value)}-achievement.png`
  );
}

for (const el of [els.game, els.title, els.desc, els.rare, els.icon]) {
  el.addEventListener("input", render);
}
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () =>
  T.copyText(`Achievement Unlocked\n${els.title.value}\n${els.desc.value}`)
);
render();
