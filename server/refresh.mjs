import { getAllAppIds, getCatalogMeta, upsertGames } from './db.mjs';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'PlayCart/0.1', 'Accept': 'application/json,text/plain,*/*' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try { return JSON.parse(text); } catch { throw new Error('non-json response'); }
}

async function fetchOne(appid) {
  const detail = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=id&l=english`);
  const entry = detail[String(appid)];
  if (!entry?.success || !entry.data) throw new Error('appdetails success=false');
  const d = entry.data;
  const p = d.price_overview;
  let total_positive = 0, total_negative = 0, total_reviews = 0;
  try {
    const hist = await fetchJson(`https://store.steampowered.com/appreviewhistogram/${appid}?l=english`);
    const rollups = hist?.results?.rollups ?? [];
    total_positive = rollups.reduce((s, x) => s + (x.recommendations_up || 0), 0);
    total_negative = rollups.reduce((s, x) => s + (x.recommendations_down || 0), 0);
    total_reviews = total_positive + total_negative;
  } catch {
    // keep zeros; upsert still updates price fields
  }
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
    total_reviews,
    genres: (d.genres ?? []).map((x) => x.description),
    categories: (d.categories ?? []).map((x) => x.description),
  };
}

export async function refreshPrices({ reason = 'manual' } = {}) {
  const ids = await getAllAppIds();
  const updated = [];
  const failed = [];
  for (const appid of ids) {
    try {
      updated.push(await fetchOne(appid));
    } catch (e) {
      failed.push({ appid, error: String(e.message || e) });
    }
    await delay(350);
  }
  if (updated.length > 0) await upsertGames(updated);
  const meta = await getCatalogMeta();
  return {
    ok: true,
    reason,
    updated: updated.length,
    failed: failed.length,
    failures: failed,
    last_updated: meta?.last_updated ?? null,
  };
}

export function startDailyRefresh() {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const run = async (reason) => {
    try {
      const r = await refreshPrices({ reason });
      console.log(`[refresh] ${reason}: updated=${r.updated} failed=${r.failed}`);
    } catch (e) {
      console.error('[refresh] failed:', e.message || e);
    }
  };

  const boot = async () => {
    try {
      const meta = await getCatalogMeta();
      const last = meta?.last_updated ? new Date(meta.last_updated).getTime() : 0;
      if (!last || Date.now() - last > DAY_MS) await run('boot');
      else console.log('[refresh] skip boot: data fresh');
    } catch (e) {
      console.error('[refresh] boot check failed:', e.message || e);
    }
  };

  boot();
  setInterval(() => run('daily'), DAY_MS);
}
