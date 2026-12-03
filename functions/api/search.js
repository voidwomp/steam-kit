const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function normalizeItems(items) {
  return (items || [])
    .map((item) => ({
      id: String(item.id || item.appid || ""),
      name: item.name || "",
      tiny_image: String(item.tiny_image || item.logo || item.icon || "").replace(
        /^http:\/\//i,
        "https://"
      ),
    }))
    .filter((item) => item.id && item.name)
    .slice(0, 8);
}

async function searchCommunity(term) {
  const url = `https://steamcommunity.com/actions/SearchApps/${encodeURIComponent(term)}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "SteamKit/1.0",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`community ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("community bad payload");
  return normalizeItems(data);
}

async function searchStore(term, cc) {
  const steamUrl = new URL("https://store.steampowered.com/api/storesearch/");
  steamUrl.searchParams.set("term", term);
  steamUrl.searchParams.set("l", "english");
  steamUrl.searchParams.set("cc", cc);
  const res = await fetch(steamUrl.toString(), {
    headers: {
      "User-Agent": "SteamKit/1.0",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`store ${res.status}`);
  const data = await res.json();
  return normalizeItems(data.items);
}

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const term = (url.searchParams.get("term") || "").trim();
  const cc = url.searchParams.get("cc") || "US";

  if (!term) {
    return Response.json({ items: [] }, { headers: cors });
  }

  const errors = [];

  try {
    const items = await searchCommunity(term);
    if (items.length) {
      return Response.json(
        { items, source: "community" },
        {
          headers: {
            ...cors,
            "Cache-Control": "public, max-age=60",
          },
        }
      );
    }
  } catch (err) {
    errors.push(String(err?.message || err));
  }

  try {
    const items = await searchStore(term, cc);
    return Response.json(
      { items, source: "store" },
      {
        headers: {
          ...cors,
          "Cache-Control": "public, max-age=60",
        },
      }
    );
  } catch (err) {
    errors.push(String(err?.message || err));
  }

  return Response.json(
    { error: `Steam search failed (${errors.join("; ") || "unknown"})`, items: [] },
    { status: 502, headers: cors }
  );
}
