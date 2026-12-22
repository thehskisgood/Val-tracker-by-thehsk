// Server-side proxy: the HenrikDev API key lives ONLY in the
// HENRIK_API_KEY environment variable on the hosting platform
// (set by the site owner in the dashboard). It is never sent to
// visitors' browsers, and visitors cannot view or change it.
//
// Abuse protection (all visitors share the owner's API quota):
// - successful lookups are cached for 5 minutes (in-memory on a warm
//   instance + CDN via Cache-Control), so repeat lookups of the same
//   player don't spend quota again;
// - each IP is limited to 20 uncached lookups per 10 minutes.

const BASE = "https://api.henrikdev.xyz";
const REGIONS = new Set(["ap", "na", "eu", "kr", "br", "latam"]);
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 200;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;

const cache = new Map(); // key -> { at, body }
const hits = new Map(); // ip -> [timestamps]

async function henrik(path) {
  const resp = await fetch(`${BASE}${path}`, {
    headers: { Authorization: process.env.HENRIK_API_KEY },
    signal: AbortSignal.timeout(15000),
  });
  const body = await resp.json().catch(() => ({}));
  return { status: resp.status, data: body.data ?? null };
}

function rateLimited(ip, now) {
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 1000) {
    for (const [k, v] of hits) {
      if (!v.length || now - v[v.length - 1] >= RATE_WINDOW_MS) hits.delete(k);
    }
  }
  return false;
}

export default async function handler(req, res) {
  if (!process.env.HENRIK_API_KEY) {
    return res.status(500).json({
      error: "網站尚未設定 API key，請站長在部署平台的環境變數設定 HENRIK_API_KEY。",
    });
  }

  const name = String(req.query.name || "").trim();
  const tag = String(req.query.tag || "").trim();
  const region = String(req.query.region || "ap").toLowerCase();
  if (!name || !tag || !REGIONS.has(region)) {
    return res.status(400).json({ error: "參數錯誤：需要 name、tag 與有效的 region。" });
  }

  const now = Date.now();
  const cacheKey = `${region}:${name.toLowerCase()}:${tag.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && now - cached.at < CACHE_TTL_MS) {
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=60");
    return res.status(200).json(cached.body);
  }

  const ip = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .split(",")[0]
    .trim();
  if (rateLimited(ip, now)) {
    return res.status(429).json({ error: "查詢太頻繁，請等幾分鐘再試。" });
  }

  const n = encodeURIComponent(name);
  const t = encodeURIComponent(tag);

  try {
    const [account, mmr, matches] = await Promise.all([
      henrik(`/valorant/v1/account/${n}/${t}`),
      henrik(`/valorant/v3/mmr/${region}/pc/${n}/${t}`),
      henrik(`/valorant/v4/matches/${region}/pc/${n}/${t}?size=20`),
    ]);

    if (account.status === 401 || matches.status === 401) {
      return res.status(502).json({ error: "站長的 API key 無效或已失效，請站長更新。" });
    }
    if (account.status === 404) {
      return res.status(404).json({ error: "查無此玩家，請確認 Riot ID（name#tag）是否正確。" });
    }
    if (account.status === 429 || matches.status === 429) {
      return res.status(429).json({ error: "查詢太頻繁（API 限流），請稍等一下再試。" });
    }
    if (account.status !== 200) {
      return res.status(502).json({ error: `API 錯誤（${account.status}），請稍後再試。` });
    }

    const body = {
      account: account.data,
      // MMR 404 = 尚未打競技，視為無資料
      lifetime: mmr.status === 200 ? mmr.data : {},
      matches: Array.isArray(matches.data) ? matches.data : [],
    };
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(cacheKey, { at: now, body });
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=60");
    return res.status(200).json(body);
  } catch (err) {
    return res.status(502).json({ error: "連線 API 失敗，請稍後再試。" });
  }
}
