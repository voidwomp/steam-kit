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
  const appids = url.searchParams.get("appids") || "";

  if (!/^\d{1,10}$/.test(appids)) {
    return Response.json(
      { error: "Valid numeric appids required" },
      { status: 400, headers: cors }
    );
  }

  const steamUrl = new URL("https://store.steampowered.com/api/appdetails");
  steamUrl.searchParams.set("appids", appids);
  steamUrl.searchParams.set("l", "english");
  steamUrl.searchParams.set("cc", url.searchParams.get("cc") || "US");

  const res = await fetch(steamUrl.toString(), {
    headers: { "User-Agent": "SteamKit/1.0" },
  });

  if (!res.ok) {
    return Response.json(
      { error: `Steam appdetails failed (${res.status})` },
      { status: 502, headers: cors }
    );
  }

  const data = await res.json();
  return Response.json(data, {
    headers: {
      ...cors,
      "Cache-Control": "public, max-age=300",
    },
  });
}
