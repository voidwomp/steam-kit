const T = window.SteamKitTools;
const els = {
  user: document.getElementById("user"),
  badge: document.getElementById("badge"),
  color: document.getElementById("color"),
  message: document.getElementById("message"),
  add: document.getElementById("add"),
  clear: document.getElementById("clear"),
  demo: document.getElementById("demo"),
  live: document.getElementById("live"),
  editorList: document.getElementById("editor-list"),
  chat: document.getElementById("chat"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

let messages = [
  { user: "nightbot", badge: "mod", color: "#00ad03", text: "Follow for more chaotic runs!" },
  { user: "pogchamp42", badge: "sub", color: "#9146ff", text: "WAIT HE ACTUALLY HIT THAT" },
  { user: "clipit", badge: "vip", color: "#e005b9", text: "CLIP IT CLIP IT CLIP IT" },
];
let liveTimer = null;
const demoPool = [
  ["lurkerlynn", "sub", "#ff7f50", "I've been lurking for 40 minutes and this is peak"],
  ["bossdiff", "", "#1e90ff", "skill issue but entertaining"],
  ["subhype", "sub", "#9146ff", "KEKW"],
  ["modden", "mod", "#00ad03", "Keep it civil chat"],
  ["vipqueen", "vip", "#e005b9", "new viewer? welcome to the pain"],
];

function badgeHtml(badge) {
  if (!badge) return "";
  return `<span class="badge ${badge}">${badge.toUpperCase()}</span>`;
}

function render() {
  els.chat.innerHTML = messages
    .map(
      (m) =>
        `<div class="msg">${badgeHtml(m.badge)}<span class="user" style="color:${m.color}">${escapeHtml(
          m.user
        )}</span>: ${escapeHtml(m.text)}</div>`
    )
    .join("");
  els.chat.scrollTop = els.chat.scrollHeight;
  els.editorList.innerHTML = messages
    .map(
      (m, i) =>
        `<div class="msg-row"><div><strong style="color:${m.color}">${escapeHtml(m.user)}</strong>: ${escapeHtml(
          m.text
        )}</div><button class="btn btn-ghost" data-remove="${i}" type="button">Remove</button></div>`
    )
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function addMessage(entry) {
  messages.push(entry);
  if (messages.length > 40) messages = messages.slice(-40);
  render();
}

els.add.addEventListener("click", () => {
  addMessage({
    user: els.user.value.trim() || "viewer",
    badge: els.badge.value,
    color: els.color.value || "#efeff1",
    text: els.message.value.trim() || "...",
  });
  els.message.value = "";
  els.message.focus();
});

els.message.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    els.add.click();
  }
});

els.clear.addEventListener("click", () => {
  messages = [];
  render();
});

els.demo.addEventListener("click", () => {
  messages = [
    { user: "nightbot", badge: "mod", color: "#00ad03", text: "Follow for more chaotic runs!" },
    { user: "pogchamp42", badge: "sub", color: "#9146ff", text: "WAIT HE ACTUALLY HIT THAT" },
    { user: "clipit", badge: "vip", color: "#e005b9", text: "CLIP IT CLIP IT CLIP IT" },
    { user: "lurkerlynn", badge: "sub", color: "#ff7f50", text: "I've been lurking for 40 minutes and this is peak" },
  ];
  render();
});

els.editorList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove]");
  if (!btn) return;
  messages.splice(Number(btn.dataset.remove), 1);
  render();
});

els.live.addEventListener("change", () => {
  clearInterval(liveTimer);
  if (!els.live.checked) return;
  liveTimer = setInterval(() => {
    const [user, badge, color, text] = demoPool[Math.floor(Math.random() * demoPool.length)];
    addMessage({ user, badge, color, text });
  }, 1400);
});

async function downloadPng() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const width = 780;
  const lineH = 34;
  const pad = 22;
  const maxText = width - pad * 2;

  // Measure first so long messages wrap instead of clipping.
  let measuredH = pad * 2 + 20;
  for (const m of messages) {
    let prefix = m.badge ? `${m.badge.toUpperCase()} ` : "";
    ctx.font = "500 20px Inter, Arial";
    const text = `${prefix}${m.user}: ${m.text}`;
    measuredH += Math.max(lineH, T.measureWrap(ctx, text, maxText, lineH));
  }

  canvas.width = width;
  canvas.height = Math.max(420, measuredH);
  T.roundRect(ctx, 0, 0, width, canvas.height, 16, "rgba(14,14,16,0.92)");
  let y = pad + 18;
  for (const m of messages) {
    let x = pad;
    if (m.badge) {
      const label = m.badge.toUpperCase();
      ctx.font = "800 12px Inter, Arial";
      const bw = ctx.measureText(label).width + 18;
      const colors = { mod: "#00ad03", sub: "#9146ff", vip: "#e005b9" };
      T.roundRect(ctx, x, y - 16, bw, 22, 4, colors[m.badge] || "#666");
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + 8, y);
      x += bw + 8;
    }
    ctx.font = "700 20px Inter, Arial";
    ctx.fillStyle = m.color || "#efeff1";
    ctx.fillText(m.user, x, y);
    x += ctx.measureText(m.user).width + 8;
    ctx.fillStyle = "#efeff1";
    ctx.font = "500 20px Inter, Arial";
    const nextY = T.wrapText(ctx, `: ${m.text}`, x, y, width - pad - x, lineH);
    y = Math.max(y + lineH, nextY);
  }
  await T.downloadCanvas(canvas, "twitch-chat.png");
}

els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () =>
  T.copyText(messages.map((m) => `${m.user}: ${m.text}`).join("\n"))
);
render();
