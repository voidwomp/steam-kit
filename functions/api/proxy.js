const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const ALLOWED = [
  /^https:\/\/store\.steampowered\.com\//i,
  /^https:\/\/steamcommunity\.com\//i,
  /^https:\/\/cdn\.cloudflare\.steamstatic\.com\//i,
  /^https:\/\/shared\.cloudflare\.steamstatic\.com\//i,
  /^https:\/\/shared\.akamai\.steamstatic\.com\//i,
  /^https:\/\/cdn\.akamai\.steamstatic\.com\//i,
  /^https:\/\/steamcdn-a\.akamaihd\.net\//i,
  /^https:\/\/video\.akamai\.steamstatic\.com\//i,
  /^https:\/\/shared\.fastly\.steamstatic\.com\//i,
];

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const target = url.searchParams.get("url") || "";

  if (!ALLOWED.some((re) => re.test(target))) {
    return Response.json({ error: "URL not allowed" }, { status: 400, headers: cors });
  }

  const upstream = await fetch(target, {
    headers: {
      "User-Agent": "SteamKit/1.0",
      Accept: "application/json,text/plain,*/*",
    },
  });

  const headers = new Headers(cors);
  headers.set(
    "Content-Type",
    upstream.headers.get("Content-Type") || "application/octet-stream"
  );
  headers.set("Cache-Control", "public, max-age=60");

  return new Response(upstream.body, { status: upstream.status, headers });
}
