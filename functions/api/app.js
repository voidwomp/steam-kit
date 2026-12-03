const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export async function onRequestOptions() {
  return new Response(null, { headers: cors });
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Steam request failed (${res.status})`);
  return res.json();
}

function parseCount(raw) {
  // Prefer the last number group so "(94% of 440,543)" yields 440543.
  const matches = String(raw || "").match(/\d[\d,]*/g);
  if (!matches?.length) return 0;
  const last = matches[matches.length - 1].replace(/,/g, "");
  return Number(last) || 0;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function parseStorePage(html) {
  const reviews = {
    recent: { score_desc: "", total: 0, label: "Recent Reviews" },
    all: { score_desc: "", total: 0, label: "All Reviews" },
  };

  const sentimentFromClass = (cls) => {
    const lower = String(cls || "").toLowerCase();
    if (lower.includes("negative")) return "negative";
    if (lower.includes("mixed")) return "mixed";
    if (lower.includes("positive")) return "positive";
    return "";
  };

  const rowRe =
    /user_reviews_summary_row[\s\S]*?<div class="subtitle column[^"]*">\s*([^<:]+)\s*:?\s*<\/div>[\s\S]*?<span class="game_review_summary\s*([^"]*)"[^>]*>\s*([^<]+)\s*<\/span>[\s\S]*?\(([\d,%\s.of]+)\)/gi;

  let match;
  while ((match = rowRe.exec(html))) {
    const label = decodeEntities(match[1]).replace(/:$/, "").trim();
    const sentiment = sentimentFromClass(match[2]);
    const score = decodeEntities(match[3]);
    const total = parseCount(match[4]);
    const lower = label.toLowerCase();
    const entry = { score_desc: score, total, sentiment, label: "All Reviews" };
    if (lower.includes("recent")) {
      reviews.recent = { ...entry, label: "Recent Reviews" };
    } else if (lower.includes("review")) {
      // Keep the first desktop summary; avoid overwriting with responsive duplicates.
      if (!reviews.all.score_desc) {
        reviews.all = {
          ...entry,
          label: lower.includes("english") ? "English Reviews" : "All Reviews",
        };
      } else if (lower.includes("all") && !reviews.all.label.toLowerCase().includes("english")) {
        reviews.all = { ...entry, label: "All Reviews" };
      } else if (reviews.all.total < total) {
        reviews.all.total = total;
        if (!reviews.all.score_desc) reviews.all.score_desc = score;
        if (!reviews.all.sentiment) reviews.all.sentiment = sentiment;
      }
    }
  }

  const tags = [];
  const tagBlock = html.match(
    /class="glance_tags popular_tags"[^>]*>([\s\S]*?)<div class="app_tag add_button"/i
  );
  if (tagBlock) {
    const tagRe = /class="app_tag"[^>]*>\s*([^<]+?)\s*</gi;
    let tagMatch;
    while ((tagMatch = tagRe.exec(tagBlock[1]))) {
      const tag = decodeEntities(tagMatch[1]);
      if (tag && tag !== "+") tags.push(tag);
      if (tags.length >= 8) break;
    }
  }

  return { reviews, tags };
}

async function fetchStoreExtras(appId) {
  const url = `https://store.steampowered.com/app/${appId}/?l=english`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
      Cookie:
        "birthtime=0; lastagecheckage=1-0-1970; wants_mature_content=1; mature_content=1",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Store page failed (${res.status})`);
  const html = await res.text();
  return parseStorePage(html);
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

  try {
    const [details, extras] = await Promise.all([
      fetchJson(detailsUrl.toString()),
      fetchStoreExtras(appids).catch(() => null),
    ]);

    const entry = details?.[appids];
    if (entry?.success && entry.data) {
      entry.data.steamkit_reviews = {
        all: extras?.reviews?.all || { score_desc: "", total: 0, label: "All Reviews" },
        recent:
          extras?.reviews?.recent || { score_desc: "", total: 0, label: "Recent Reviews" },
      };
      if (extras?.tags?.length) {
        entry.data.steamkit_tags = extras.tags;
      }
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
