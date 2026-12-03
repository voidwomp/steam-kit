const T = window.SteamKitTools;
const els = {
  type: document.getElementById("type"),
  title: document.getElementById("title"),
  text: document.getElementById("text"),
  source: document.getElementById("source"),
  sourcePreview: document.getElementById("source-preview"),
  iconPreview: document.getElementById("icon-preview"),
  titlePreview: document.getElementById("title-preview"),
  textPreview: document.getElementById("text-preview"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

const presets = {
  wishlist: {
    icon: "⭐",
    title: "Added to your wishlist",
    text: "Hades II has been added to your wishlist.",
  },
  friend: {
    icon: "🟢",
    title: "Friend now online",
    text: "co_op_casey is now online and ready to party.",
  },
  trade: {
    icon: "🔁",
    title: "New trade offer",
    text: "You received a trade offer from itemhoarder.",
  },
  sale: {
    icon: "🏷",
    title: "Wishlist item on sale",
    text: "Balatro is now 20% off for a limited time.",
  },
  invite: {
    icon: "🎮",
    title: "Game invite",
    text: "raidqueen invited you to play Deep Rock Galactic.",
  },
};

function render() {
  els.sourcePreview.textContent = els.source.value.trim() || "Steam";
  els.titlePreview.textContent = els.title.value.trim() || "Notification";
  els.textPreview.textContent = els.text.value.trim() || "";
  els.iconPreview.textContent = presets[els.type.value]?.icon || "🔔";
}

els.type.addEventListener("change", () => {
  const preset = presets[els.type.value];
  if (!preset) return;
  els.title.value = preset.title;
  els.text.value = preset.text;
  render();
});

async function downloadPng() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = 760;
  canvas.height = 220;
  T.roundRect(ctx, 0, 0, canvas.width, canvas.height, 8, "#1b2838");
  ctx.fillStyle = "#171a21";
  ctx.fillRect(0, 0, canvas.width, 44);
  ctx.fillStyle = "#8f98a0";
  ctx.font = "18px Arial";
  ctx.fillText(els.source.value.trim() || "Steam", 20, 28);
  ctx.fillText("now", canvas.width - 60, 28);
  T.roundRect(ctx, 20, 68, 90, 90, 6, "#2a475e");
  ctx.font = "42px Arial";
  ctx.fillText(presets[els.type.value]?.icon || "🔔", 42, 128);
  ctx.fillStyle = "#fff";
  ctx.font = "700 26px Arial";
  ctx.fillText(els.title.value.trim() || "Notification", 140, 100);
  ctx.fillStyle = "#c6d4df";
  ctx.font = "22px Arial";
  T.wrapText(ctx, els.text.value.trim() || "", 140, 136, 580, 30);
  await T.downloadCanvas(canvas, `${T.slugify(els.type.value)}-steam-alert.png`);
}

for (const el of [els.title, els.text, els.source]) el.addEventListener("input", render);
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () => T.copyText(`${els.title.value}\n${els.text.value}`));
render();
