const T = window.SteamKitTools;
const els = {
  channel: document.getElementById("channel"),
  time: document.getElementById("time"),
  likes: document.getElementById("likes"),
  replies: document.getElementById("replies"),
  comment: document.getElementById("comment"),
  pinned: document.getElementById("pinned"),
  hearted: document.getElementById("hearted"),
  verified: document.getElementById("verified"),
  avatar: document.getElementById("avatar"),
  pinnedBadge: document.getElementById("pinned-badge"),
  name: document.getElementById("name"),
  timeLabel: document.getElementById("time-label"),
  text: document.getElementById("text"),
  likesLabel: document.getElementById("likes-label"),
  repliesLabel: document.getElementById("replies-label"),
  heart: document.getElementById("heart"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

function formatCount(n) {
  const num = Number(n || 0);
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function render() {
  const channel = els.channel.value.trim() || "@viewer";
  els.avatar.textContent = T.initials(channel.replace("@", ""));
  els.avatar.style.background = T.hashColor(channel);
  els.name.textContent = channel + (els.verified.checked ? " ✓" : "");
  els.timeLabel.textContent = els.time.value.trim() || "now";
  els.text.textContent = els.comment.value;
  els.likesLabel.textContent = formatCount(els.likes.value);
  els.repliesLabel.textContent = `${Number(els.replies.value || 0).toLocaleString()} replies`;
  els.pinnedBadge.hidden = !els.pinned.checked;
  els.heart.hidden = !els.hearted.checked;
}

async function downloadPng() {
  const channel = els.channel.value.trim() || "@viewer";
  const text = els.comment.value || "";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const width = 1200;
  ctx.font = "28px Roboto, Arial";
  const bodyH = T.measureWrap(ctx, text, width - 170, 40);
  canvas.width = width;
  canvas.height = 160 + bodyH + 50;
  ctx.fillStyle = "#0f0f0f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  ctx.arc(70, 70, 36, 0, Math.PI * 2);
  ctx.fillStyle = T.hashColor(channel);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "700 22px Roboto, Arial";
  ctx.fillText(T.initials(channel.replace("@", "")), 54, 78);
  let x = 130;
  if (els.pinned.checked) {
    T.roundRect(ctx, x, 42, 90, 28, 14, "#3ea6ff");
    ctx.fillStyle = "#0f0f0f";
    ctx.font = "700 16px Roboto, Arial";
    ctx.fillText("Pinned", x + 18, 62);
    x += 104;
  }
  ctx.fillStyle = "#aaa";
  ctx.font = "500 24px Roboto, Arial";
  ctx.fillText(channel + (els.verified.checked ? " ✓" : ""), x, 62);
  ctx.fillText(els.time.value.trim() || "now", x + ctx.measureText(channel).width + 28, 62);
  ctx.fillStyle = "#f1f1f1";
  ctx.font = "28px Roboto, Arial";
  const y = T.wrapText(ctx, text, 130, 110, width - 170, 40);
  ctx.fillStyle = "#aaa";
  ctx.font = "22px Roboto, Arial";
  ctx.fillText(formatCount(els.likes.value), 130, y + 28);
  ctx.fillText(`${Number(els.replies.value || 0).toLocaleString()} replies`, 230, y + 28);
  if (els.hearted.checked) {
    ctx.fillStyle = "#ff4e45";
    ctx.fillText("❤", 430, y + 28);
  }
  await T.downloadCanvas(canvas, `${T.slugify(channel)}-youtube-comment.png`);
}

for (const el of [
  els.channel,
  els.time,
  els.likes,
  els.replies,
  els.comment,
  els.pinned,
  els.hearted,
  els.verified,
]) {
  el.addEventListener("input", render);
  el.addEventListener("change", render);
}
els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () => T.copyText(`${els.channel.value}: ${els.comment.value}`));
render();
