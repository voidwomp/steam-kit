const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "SteamKit/1.0",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`Steam request failed (${res.status})`);
  return res.json();
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const appids = url.searchParams.get("appids") || "";
  const cc = url.searchParams.get("cc") || "US";

  if (!/^\d{1,10}$/.test(appids)) {
    return Response.json(
      { error: "Valid numeric appids required" },
      { status: 400, headers: cors }
    );
  }

  const detailsUrl = new URL("https://store.steampowered.com/api/appdetails");
  detailsUrl.searchParams.set("appids", appids);
  detailsUrl.searchParams.set("l", "english");
  detailsUrl.searchParams.set("cc", cc);

  const reviewAllUrl = new URL(`https://store.steampowered.com/appreviews/${appids}`);
  reviewAllUrl.searchParams.set("json", "1");
  reviewAllUrl.searchParams.set("language", "all");
  reviewAllUrl.searchParams.set("purchase_type", "all");
  reviewAllUrl.searchParams.set("num_per_page", "0");
  reviewAllUrl.searchParams.set("filter", "summary");

  const reviewRecentUrl = new URL(`https://store.steampowered.com/appreviews/${appids}`);
  reviewRecentUrl.searchParams.set("json", "1");
  reviewRecentUrl.searchParams.set("language", "all");
  reviewRecentUrl.searchParams.set("purchase_type", "all");
  reviewRecentUrl.searchParams.set("num_per_page", "0");
  reviewRecentUrl.searchParams.set("filter", "recent");
  reviewRecentUrl.searchParams.set("review_type", "all");

  try {
    const [details, reviewsAll, reviewsRecent] = await Promise.all([
      fetchJson(detailsUrl.toString()),
      fetchJson(reviewAllUrl.toString()).catch(() => null),
      fetchJson(reviewRecentUrl.toString()).catch(() => null),
    ]);

    const entry = details?.[appids];
    if (entry?.success && entry.data) {
      entry.data.steamkit_reviews = {
        all: {
          score_desc: reviewsAll?.query_summary?.review_score_desc || "",
          total: reviewsAll?.query_summary?.total_reviews || 0,
          positive: reviewsAll?.query_summary?.total_positive || 0,
        },
        recent: {
          score_desc: reviewsRecent?.query_summary?.review_score_desc || "",
          total: reviewsRecent?.query_summary?.total_reviews || 0,
          positive: reviewsRecent?.query_summary?.total_positive || 0,
        },
      };
    }

    return Response.json(details, {
      headers: {
        ...cors,
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (err) {
    return Response.json(
      { error: err.message || "Steam appdetails failed" },
      { status: 502, headers: cors }
    );
  }
}
