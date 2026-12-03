const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const term = url.searchParams.get("term") || "";

  if (!term.trim()) {
    return Response.json({ items: [] }, { headers: cors });
  }

  const steamUrl = new URL("https://store.steampowered.com/api/storesearch/");
  steamUrl.searchParams.set("term", term);
  steamUrl.searchParams.set("l", "english");
  steamUrl.searchParams.set("cc", url.searchParams.get("cc") || "US");

  const res = await fetch(steamUrl.toString(), {
    headers: { "User-Agent": "SteamKit/1.0" },
  });

  if (!res.ok) {
    return Response.json(
      { error: `Steam search failed (${res.status})` },
      { status: 502, headers: cors }
    );
  }

  const data = await res.json();
  return Response.json(data, {
    headers: {
      ...cors,
      "Cache-Control": "public, max-age=120",
    },
  });
}
