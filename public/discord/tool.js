const T = window.SteamKitTools;
const els = {
  user: document.getElementById("user"),
  role: document.getElementById("role"),
  time: document.getElementById("time"),
  message: document.getElementById("message"),
  add: document.getElementById("add"),
  clear: document.getElementById("clear"),
  demo: document.getElementById("demo"),
  editor: document.getElementById("editor"),
  chat: document.getElementById("chat"),
  download: document.getElementById("download"),
  copy: document.getElementById("copy"),
};

let messages = [
  { user: "producerjay", color: "#57f287", time: "Today at 3:41 PM", text: "we're live in 5, drop the title card" },
  { user: "editrix", color: "#5865f2", time: "Today at 3:41 PM", text: "already exporting the lower third" },
  { user: "camop", color: "#fee75c", time: "Today at 3:42 PM", text: "mic check sounding clean" },
];

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function render() {
  els.chat.innerHTML = messages
    .map(
      (m) => `<div class="d-msg">
        <div class="d-avatar" style="background:${m.color}">${escapeHtml(T.initials(m.user))}</div>
        <div>
          <div class="d-head"><span class="d-name" style="color:${m.color}">${escapeHtml(m.user)}</span><span class="d-time">${escapeHtml(m.time)}</span></div>
          <div class="d-text">${escapeHtml(m.text)}</div>
        </div>
      </div>`
    )
    .join("");
  els.editor.innerHTML = messages
    .map(
      (m, i) =>
        `<div class="editor-row"><div><strong style="color:${m.color}">${escapeHtml(m.user)}</strong>: ${escapeHtml(
          m.text
        )}</div><button class="btn btn-ghost" type="button" data-remove="${i}">Remove</button></div>`
    )
    .join("");
}

els.add.addEventListener("click", () => {
  messages.push({
    user: els.user.value.trim() || "user",
    color: els.role.value || "#dbdee1",
    time: els.time.value.trim() || "Today at 12:00 PM",
    text: els.message.value.trim() || "...",
  });
  els.message.value = "";
  render();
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
    { user: "producerjay", color: "#57f287", time: "Today at 3:41 PM", text: "we're live in 5, drop the title card" },
    { user: "editrix", color: "#5865f2", time: "Today at 3:41 PM", text: "already exporting the lower third" },
    { user: "camop", color: "#fee75c", time: "Today at 3:42 PM", text: "mic check sounding clean" },
  ];
  render();
});

els.editor.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove]");
  if (!btn) return;
  messages.splice(Number(btn.dataset.remove), 1);
  render();
});

async function downloadPng() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const width = 1000;
  const textWidth = width - 130;
  let totalH = 40;
  for (const m of messages) {
    ctx.font = "20px Segoe UI, Arial";
    totalH += 48 + T.measureWrap(ctx, m.text, textWidth, 28);
  }
  canvas.width = width;
  canvas.height = Math.max(280, totalH);
  T.roundRect(ctx, 0, 0, width, canvas.height, 18, "#313338");
  let y = 36;
  for (const m of messages) {
    ctx.beginPath();
    ctx.arc(48, y + 20, 22, 0, Math.PI * 2);
    ctx.fillStyle = m.color;
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 16px Segoe UI, Arial";
    ctx.fillText(T.initials(m.user), 38, y + 26);
    ctx.fillStyle = m.color;
    ctx.font = "600 22px Segoe UI, Arial";
    ctx.fillText(m.user, 86, y + 18);
    const nameW = ctx.measureText(m.user).width;
    ctx.fillStyle = "#949ba4";
    ctx.font = "14px Segoe UI, Arial";
    ctx.fillText(m.time, 86 + nameW + 16, y + 18);
    ctx.fillStyle = "#dbdee1";
    ctx.font = "20px Segoe UI, Arial";
    const nextY = T.wrapText(ctx, m.text, 86, y + 50, textWidth, 28);
    y = Math.max(y + 92, nextY + 24);
  }
  await T.downloadCanvas(canvas, "discord-chat.png");
}

els.download.addEventListener("click", () => downloadPng().catch((e) => T.toast(e.message)));
els.copy.addEventListener("click", () =>
  T.copyText(messages.map((m) => `${m.user}: ${m.text}`).join("\n"))
);
render();
