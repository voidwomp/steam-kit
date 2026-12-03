const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const ALLOWED = [
  /^https:\/\/cdn\.cloudflare\.steamstatic\.com\//i,
  /^https:\/\/shared\.cloudflare\.steamstatic\.com\//i,
  /^https:\/\/shared\.akamai\.steamstatic\.com\//i,
  /^https:\/\/cdn\.akamai\.steamstatic\.com\//i,
  /^https:\/\/steamcdn-a\.akamaihd\.net\//i,
  /^https:\/\/clan\.akamai\.steamstatic\.com\//i,
  /^https:\/\/video\.akamai\.steamstatic\.com\//i,
];

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const target = url.searchParams.get("url") || "";

  if (!ALLOWED.some((re) => re.test(target))) {
    return Response.json({ ok: false, error: "URL not allowed" }, { status: 400, headers: cors });
  }

  try {
    const res = await fetch(target, {
      method: "HEAD",
      headers: { "User-Agent": "SteamKit/1.0" },
    });
    return Response.json(
      { ok: res.ok },
      {
        headers: {
          ...cors,
          "Cache-Control": "public, max-age=600",
        },
      }
    );
  } catch {
    return Response.json({ ok: false }, { headers: cors });
  }
}
