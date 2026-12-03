const id = "1245620";
const movieId = "256889452";
const urls = [
  `https://cdn.cloudflare.steamstatic.com/steam/apps/${movieId}/movie_max.mp4`,
  `https://cdn.akamai.steamstatic.com/steam/apps/${movieId}/movie_max.mp4`,
  `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/movie_max.mp4`,
  `https://video.akamai.steamstatic.com/store_trailers/${movieId}/movie_max.mp4`,
];

for (const u of urls) {
  try {
    const r = await fetch(u, { method: "HEAD" });
    console.log(r.status, u);
  } catch (e) {
    console.log("err", u, e.message);
  }
}

const page = await fetch(`https://store.steampowered.com/app/${id}`);
const html = await page.text();
const mp4s = [...html.matchAll(/https?:[^"'\\\s]+?\.mp4/gi)].map((m) => m[0]);
console.log("page mp4 count", mp4s.length);
console.log([...new Set(mp4s)].slice(0, 15));

const hls = "https://video.akamai.steamstatic.com/store_trailers/1245620/468143/7a6be00f78fb0fd8b419e92cea72cc4a19ec45f8/1750650501/hls_264_master.m3u8?t=1716311566";
const master = await fetch(hls);
console.log("hls status", master.status);
console.log((await master.text()).slice(0, 500));
