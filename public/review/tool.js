const T = window.SteamKitTools;
const els = {
  username: document.getElementById("username"),
  verdict: document.getElementById("verdict"),
  hours: document.getElementById("hours"),
  helpful: document.getElementById("helpful"),
  date: document.getElementById("date"),
  review: document.getElementById("review"),
  thumb: document.getElementById("thumb"),
  verdictLabel: document.getElementById("verdict-label"),
  hoursLabel: document.getElementById("hours-label"),
  dateLabel: document.getElementById("date-label"),
  body: document.getElementById("body"),
  userLabel: document.getElementById("user-label"),
  helpfulLabel: document.getElementById("helpful-label"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

function render() {
  const up = els.verdict.value === "up";
  const hours = Number(els.hours.value || 0);
  const helpful = Number(els.helpful.value || 0);
  els.thumb.className = `thumb ${up ? "up" : "down"}`;
  els.thumb.textContent = up ? "👍" : "👎";
  els.verdictLabel.className = `verdict ${up ? "up" : "down"}`;
  els.verdictLabel.textContent = up ? "Recommended" : "Not Recommended";
  els.hoursLabel.textContent = `${hours.toLocaleString(undefined, {
    maximumFractionDigits: 1,
  })} hrs on record`;
  els.dateLabel.textContent = els.date.value.trim() || "Posted recently";
  els.body.textContent = els.review.value;
  els.userLabel.textContent = els.username.value.trim() || "Player";
  els.helpfulLabel.textContent = `${helpful.toLocaleString()} people found this review helpful`;
}

async function downloadPng() {
  const up = els.verdict.value === "up";
  const text = els.review.value || "";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const width = 1100;
  const pad = 36;
  ctx.font = "28px Arial";
  const bodyH = T.measureWrap(ctx, text, width - pad * 2, 40);
  canvas.width = width;
  canvas.height = 220 + bodyH + 70;
  ctx.fillStyle = "#1b2838";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(0, 0, canvas.width, 170);
  T.roundRect(ctx, pad, 34, 110, 110, 4, up ? "#66c0f4" : "#a34c25");
  ctx.fillStyle = up ? "#1b2838" : "#fff";
  ctx.font = "700 54px Arial";
  ctx.fillText(up ? "▲" : "▼", pad + 34, 108);
  ctx.fillStyle = up ? "#66c0f4" : "#c35c2c";
  ctx.font = "700 34px Arial";
  ctx.fillText(up ? "Recommended" : "Not Recommended", 170, 70);
  ctx.fillStyle = "#8f98a0";
  ctx.font = "24px Arial";
  ctx.fillText(`${Number(els.hours.value || 0)} hrs on record`, 170, 110);
  ctx.fillText(els.date.value.trim() || "Posted recently", 170, 145);
  ctx.fillStyle = "#c6d4df";
  ctx.font = "28px Arial";
  const y = T.wrapText(ctx, text, pad, 220, width - pad * 2, 40);
  ctx.fillStyle = "#c6d4df";
  ctx.font = "700 24px Arial";
  ctx.fillText(els.username.value.trim() || "Player", pad, y + 36);
  ctx.fillStyle = "#8f98a0";
  ctx.font = "22px Arial";
  ctx.fillText(
    `${Number(els.helpful.value || 0).toLocaleString()} people found this review helpful`,
    pad + 260,
    y + 36
  );
  await T.downloadCanvas(canvas, `${T.slugify(els.username.value)}-steam-review.png`);
}

for (const el of [els.username, els.verdict, els.hours, els.helpful, els.date, els.review]) {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
}
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () =>
  T.copyText(`${els.verdictLabel.textContent}\n${els.hoursLabel.textContent}\n\n${els.review.value}`)
);
render();
