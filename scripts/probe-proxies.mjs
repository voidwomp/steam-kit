const target = "https://steamcommunity.com/actions/SearchApps/elden";
const proxies = [
  `https://corsproxy.io/?${encodeURIComponent(target)}`,
  `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
  `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(target)}`,
  `https://cors.isomorphic-git.org/${target}`,
];

for (const url of proxies) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    const text = await res.text();
    console.log(Date.now() - t0, "ms", res.status, res.headers.get("content-type"), url);
    console.log(text.slice(0, 120).replace(/\s+/g, " "));
  } catch (e) {
    console.log("FAIL", Date.now() - t0, "ms", url, e.message);
  }
  console.log("---");
}
