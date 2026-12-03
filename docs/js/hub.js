const input = document.getElementById("tool-filter");
const cards = [...document.querySelectorAll(".tool-card")];

input?.addEventListener("input", () => {
  const q = input.value.trim().toLowerCase();
  for (const card of cards) {
    const name = card.dataset.name || card.textContent.toLowerCase();
    card.style.display = !q || name.includes(q) ? "" : "none";
  }
});
