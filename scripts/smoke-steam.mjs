const id = process.argv[2] || "730";
const res = await fetch(
  `https://store.steampowered.com/api/appdetails?appids=${id}&l=english&cc=US`
);
const data = await res.json();
const x = data[id].data;
console.log(JSON.stringify({
  name: x.name,
  is_free: x.is_free,
  price_overview: x.price_overview,
  movieKeys: Object.keys(x.movies?.[0] || {}),
  movie0: x.movies?.[0],
  header: x.header_image,
}, null, 2));
