const term = "elden";
const endpoints = [
  `https://steamcommunity.com/actions/SearchApps/${encodeURIComponent(term)}`,
  `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`,
];

for (const url of endpoints) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Origin: "https://voidwomp.github.io",
      },
    });
    const text = await res.text();
    console.log(Date.now() - t0, "ms", res.status, url);
    console.log(text.slice(0, 180));
    console.log("---");
  } catch (e) {
    console.log("fail", url, e.message);
  }
}
