import { getAllAppIds, getCatalogMeta, upsertGames } from './db.mjs';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function envInt(name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function envBool(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const v = String(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

const DISCOVERY_ENABLED = envBool('DISCOVERY_ENABLED', true);
const DISCOVERY_MAX_PAGES = envInt('DISCOVERY_MAX_PAGES', 10, { min: 1, max: 10 });
const DISCOVERY_MAX_NEW = envInt('DISCOVERY_MAX_NEW', 300, { min: 1, max: 500 });
const DISCOVERY_PAGE_SIZE = 50;
const DISCOVERY_DELAY_MS = envInt('DISCOVERY_DELAY_MS', 1200, { min: 250, max: 10000 });
const DETAIL_DELAY_MS = envInt('REFRESH_DETAIL_DELAY_MS', 350, { min: 100, max: 5000 });

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'PlayCart/0.1', 'Accept': 'application/json,text/plain,*/*' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try { return JSON.parse(text); } catch { throw new Error('non-json response'); }
}

function normalizeGameDetail(appid, detail, hist) {
  const entry = detail[String(appid)];
  if (!entry?.success || !entry.data) throw new Error('appdetails success=false');
  const d = entry.data;
  const p = d.price_overview;
  const rollups = hist?.results?.rollups ?? [];
  const total_positive = rollups.reduce((s, x) => s + (x.recommendations_up || 0), 0);
  const total_negative = rollups.reduce((s, x) => s + (x.recommendations_down || 0), 0);
  return {
    appid,
    name: d.name,
    type: d.type ?? 'game',
    is_free: !!d.is_free,
    header_image: d.header_image ?? null,
    steam_url: `https://store.steampowered.com/app/${appid}`,
    price_idr: p ? Math.round(p.initial / 100) : null,
    final_price_idr: p ? Math.round(p.final / 100) : null,
    discount_percent: p?.discount_percent ?? 0,
    total_positive,
    total_negative,
    total_reviews: total_positive + total_negative,
    genres: (d.genres ?? []).map((x) => x.description),
    categories: (d.categories ?? []).map((x) => x.description),
  };
}

function isDiscountedGame(game) {
  return (
    game &&
    game.type === 'game' &&
    !game.is_free &&
    Number.isFinite(game.final_price_idr) &&
    game.final_price_idr > 0 &&
    Number.isFinite(game.discount_percent) &&
    game.discount_percent > 0
  );
}

async function fetchOne(appid) {
  const detail = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=id&l=english`);
  let hist = null;
  try {
    hist = await fetchJson(`https://store.steampowered.com/appreviewhistogram/${appid}?l=english`);
  } catch {
    // keep zeros; upsert still updates price fields
  }
  return normalizeGameDetail(appid, detail, hist);
}

export function extractAppIdsFromSearchHtml(html) {
  const ids = [];
  const seen = new Set();
  const re = /data-ds-appid="([^"]+)"/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const first = m[1].split(',')[0].trim();
    const appid = Number(first);
    if (Number.isFinite(appid) && appid > 0 && !seen.has(appid)) {
      seen.add(appid);
      ids.push(appid);
    }
  }
  return ids;
}

async function fetchDiscountedAppIdsPage(start) {
  const url = new URL('https://store.steampowered.com/search/results/');
  url.searchParams.set('start', String(start));
  url.searchParams.set('count', String(DISCOVERY_PAGE_SIZE));
  url.searchParams.set('dynamic_data', '');
  url.searchParams.set('sort_by', '_ASC');
  url.searchParams.set('ignore_preferences', '1');
  url.searchParams.set('category1', '998'); // games
  url.searchParams.set('specials', '1');
  url.searchParams.set('cc', 'id');
  url.searchParams.set('l', 'english');
  url.searchParams.set('infinite', '1');
  url.searchParams.set('ndl', '1');
  const data = await fetchJson(url.toString());
  if (!data?.success) throw new Error('search results success=false');
  const ids = extractAppIdsFromSearchHtml(data.results_html || '');
  const total = Number(data.total_count ?? 0);
  return { ids, total, start: Number(data.start ?? start) };
}

export async function discoverDiscountedGames({
  maxPages = DISCOVERY_MAX_PAGES,
  maxNew = DISCOVERY_MAX_NEW,
  reason = 'discovery',
} = {}) {
  if (!DISCOVERY_ENABLED) {
    return { ok: true, reason, skipped: 'disabled', discovered: 0, upserted: 0, failed: 0, pages_scanned: 0, candidates: 0 };
  }

  const existing = new Set(await getAllAppIds());
  const candidates = [];
  const seen = new Set();
  let pagesScanned = 0;
  let total = null;

  for (let page = 0; page < maxPages; page++) {
    const start = page * DISCOVERY_PAGE_SIZE;
    if (total != null && start >= total) break;
    const pageData = await fetchDiscountedAppIdsPage(start);
    pagesScanned += 1;
    total = Number.isFinite(pageData.total) ? pageData.total : total;
    for (const appid of pageData.ids) {
      if (existing.has(appid) || seen.has(appid)) continue;
      seen.add(appid);
      candidates.push(appid);
      if (candidates.length >= maxNew) break;
    }
    if (candidates.length >= maxNew) break;
    if (pageData.ids.length === 0) break;
    await delay(DISCOVERY_DELAY_MS);
  }

  const updated = [];
  const failed = [];
  let skippedInvalid = 0;
  for (const appid of candidates) {
    try {
      const game = await fetchOne(appid);
      if (!isDiscountedGame(game)) {
        skippedInvalid += 1;
      } else {
        updated.push(game);
      }
    } catch (e) {
      failed.push({ appid, error: String(e.message || e) });
    }
    await delay(DETAIL_DELAY_MS);
  }

  if (updated.length > 0) await upsertGames(updated);
  const meta = await getCatalogMeta();
  return {
    ok: true,
    reason,
    pages_scanned: pagesScanned,
    total_specials: total,
    candidates: candidates.length,
    discovered: updated.length,
    upserted: updated.length,
    skipped_invalid: skippedInvalid,
    failed: failed.length,
    failures: failed,
    last_updated: meta?.last_updated ?? null,
  };
}

export async function refreshPrices({ reason = 'manual', discover = false } = {}) {
  let discovery = null;
  if (discover) {
    try {
      discovery = await discoverDiscountedGames({ reason: `${reason}-discovery` });
      console.log(
        `[discovery] ${reason}: pages=${discovery.pages_scanned} candidates=${discovery.candidates} upserted=${discovery.upserted} skipped_invalid=${discovery.skipped_invalid} failed=${discovery.failed}`
      );
    } catch (e) {
      discovery = { ok: false, reason: `${reason}-discovery`, error: String(e.message || e) };
      console.error('[discovery] failed:', e.message || e);
    }
  }

  const ids = await getAllAppIds();
  const updated = [];
  const failed = [];
  for (const appid of ids) {
    try {
      updated.push(await fetchOne(appid));
    } catch (e) {
      failed.push({ appid, error: String(e.message || e) });
    }
    await delay(DETAIL_DELAY_MS);
  }
  if (updated.length > 0) await upsertGames(updated);
  const meta = await getCatalogMeta();
  return {
    ok: true,
    reason,
    updated: updated.length,
    failed: failed.length,
    failures: failed,
    discovery,
    last_updated: meta?.last_updated ?? null,
  };
}

export function startDailyRefresh() {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const run = async (reason, { discover = false } = {}) => {
    try {
      const r = await refreshPrices({ reason, discover });
      console.log(`[refresh] ${reason}: updated=${r.updated} failed=${r.failed}`);
    } catch (e) {
      console.error('[refresh] failed:', e.message || e);
    }
  };

  const boot = async () => {
    try {
      const meta = await getCatalogMeta();
      const last = meta?.last_updated ? new Date(meta.last_updated).getTime() : 0;
      const stale = !last || Date.now() - last > DAY_MS;
      // Discovery runs on daily/boot refresh to pick up new discounted games.
      if (stale) await run('boot', { discover: true });
      else {
        console.log('[refresh] skip boot: data fresh');
        // Still run discovery on a fresh boot if enabled? No: avoid extra load when data is fresh.
      }
    } catch (e) {
      console.error('[refresh] boot check failed:', e.message || e);
    }
  };

  boot();
  setInterval(() => run('daily', { discover: true }), DAY_MS);
}
