const target = "https://steamcommunity.com/actions/SearchApps/elden";
const store = "https://store.steampowered.com/api/storesearch/?term=elden&l=english&cc=US";
const app = "https://store.steampowered.com/api/appdetails?appids=1245620&l=english&cc=US";

const makers = [
  (u) => `https://thingproxy.freeboard.io/fetch/${u}`,
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.org/?${encodeURIComponent(u)}`,
  (u) => `https://api.follow.it/cors?url=${encodeURIComponent(u)}`,
  (u) => `https://proxy.corsfix/${u}`,
  (u) => `https://yacdn.org/proxy/${u}`,
  (u) => `https://cors.eu.org/${u}`,
  (u) => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}`,
];

async function tryOne(label, url) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json,*/*", Origin: "https://voidwomp.github.io" },
      signal: AbortSignal.timeout(12000),
    });
    const text = await res.text();
    const okJson = text.trim().startsWith("{") || text.trim().startsWith("[");
    console.log(
      `${Date.now() - t0}ms ${res.status} json=${okJson} ${label}`
    );
    if (okJson) console.log(text.slice(0, 100).replace(/\s+/g, " "));
    return res.ok && okJson;
  } catch (e) {
    console.log(`${Date.now() - t0}ms FAIL ${label} ${e.message}`);
    return false;
  }
}

console.log("== community ==");
for (const make of makers) {
  await tryOne(make.name || make.toString().slice(0, 40), make(target));
}

console.log("\n== storesearch via corsproxy.org ==");
await tryOne("corsproxy.org store", `https://corsproxy.org/?${encodeURIComponent(store)}`);
await tryOne("corsproxy.org app", `https://corsproxy.org/?${encodeURIComponent(app)}`);
await tryOne("allorigins get", `https://api.allorigins.win/get?url=${encodeURIComponent(target)}`);
