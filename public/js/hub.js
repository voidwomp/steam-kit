const input = document.getElementById("tool-filter");
const cards = [...document.querySelectorAll(".tool-card")];
const countEl = document.getElementById("tool-count");

if (countEl) countEl.textContent = String(cards.length);

input?.addEventListener("input", () => {
  const q = input.value.trim().toLowerCase();
  let visible = 0;
  for (const card of cards) {
    const name = card.dataset.name || card.textContent.toLowerCase();
    const show = !q || name.includes(q);
    card.style.display = show ? "" : "none";
    if (show) visible += 1;
  }
  if (countEl) countEl.textContent = String(visible);
});
