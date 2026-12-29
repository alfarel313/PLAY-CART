import { readFile, writeFile, mkdir } from 'node:fs/promises';

const SEED_URL = new URL('../data/seed-games.json', import.meta.url);
const OUT_URL = new URL('../data/catalog.sample.json', import.meta.url);

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.split('=')[1]) : null;
const force = args.includes('--force');
const onlyMissing = args.includes('--only-missing');

const seed = JSON.parse(await readFile(SEED_URL));

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, attempt = 1) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'PlayCart-PRD-slice0/0.1',
        'Accept': 'application/json,text/plain,*/*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`non-json response (starts: ${text.slice(0, 30).replace(/\s+/g, ' ')})`);
    }
  } catch (e) {
    if (attempt < 3) {
      const backoff = 800 * attempt;
      console.warn(`  retry ${attempt} for ${url}: ${e.message || e}`);
      await delay(backoff);
      return fetchJson(url, attempt + 1);
    }
    throw e;
  }
}

async function loadExisting() {
  try {
    const raw = JSON.parse(await readFile(OUT_URL));
    const rows = Array.isArray(raw?.rows) ? raw.rows : [];
    return { raw, rows };
  } catch {
    return { raw: null, rows: [] };
  }
}

function mergeRows(existingRows, newRows) {
  const byId = new Map();
  for (const r of existingRows) {
    if (r && Number.isInteger(r.appid)) byId.set(r.appid, r);
  }
  for (const r of newRows) {
    if (r && Number.isInteger(r.appid)) byId.set(r.appid, r);
  }
  // keep seed order only; drop anything not in seed and drop free games
  const ordered = [];
  for (const g of seed) {
    const r = byId.get(g.appid);
    if (r && r.is_free !== true) ordered.push(r);
  }
  return ordered;
}

function buildMissing(rows) {
  const missing = [];
  for (const row of rows) {
    if (!row) continue;
    if (row.error) missing.push({ appid: row.appid, field: 'appdetails', note: row.error });
    if (row.review_error) missing.push({ appid: row.appid, field: 'reviews', note: row.review_error });
    if (row.currency === null && row.is_free === false) missing.push({ appid: row.appid, field: 'price_overview', note: 'missing' });
    for (const f of ['genres', 'categories', 'header_image']) {
      const v = row[f];
      if (!v || (Array.isArray(v) && v.length === 0)) missing.push({ appid: row.appid, field: f, note: 'missing/empty' });
    }
    if (row.total_reviews === 0) missing.push({ appid: row.appid, field: 'reviews', note: 'rollup sum is 0' });
  }
  return missing;
}

async function save(rows) {
  await mkdir(new URL('../data/', import.meta.url), { recursive: true });
  const missing = buildMissing(rows);
  const out = {
    fetched_at: new Date().toISOString(),
    region: 'id',
    count: rows.length,
    missing,
    rows,
  };
  await writeFile(OUT_URL, JSON.stringify(out, null, 2));
  return missing;
}

const existing = await loadExisting();
const existingById = new Map(existing.rows.map((r) => [r.appid, r]));

let targets = seed.filter((g) => {
  if (force) return true;
  if (onlyMissing) {
    const prev = existingById.get(g.appid);
    return !prev || !!prev.error || !!prev.review_error;
  }
  return !existingById.has(g.appid);
});

if (limit && Number.isFinite(limit) && limit > 0) targets = targets.slice(0, limit);

console.log(`seed=${seed.length} existing=${existing.rows.length} to_fetch=${targets.length} force=${force} onlyMissing=${onlyMissing}`);

const freshRows = [];
let processed = 0;
for (const g of targets) {
  const row = { appid: g.appid, name_seed: g.name };
  try {
    const detail = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${g.appid}&cc=id&l=english`);
    const entry = detail[String(g.appid)];
    if (!entry?.success) {
      row.error = 'appdetails success=false';
    } else {
      const d = entry.data;
      row.name = d.name;
      row.type = d.type;
      row.is_free = d.is_free;
      row.release_date = d.release_date?.date ?? null;
      row.genres = (d.genres ?? []).map((x) => x.description);
      row.categories = (d.categories ?? []).map((x) => x.description);
      row.header_image = d.header_image ?? null;
      row.steam_url = `https://store.steampowered.com/app/${g.appid}`;
      const p = d.price_overview;
      if (p) {
        row.currency = p.currency;
        row.price_idr = p.initial;
        row.final_price_idr = p.final;
        row.discount_percent = p.discount_percent;
      } else {
        row.currency = null;
        row.price_idr = null;
        row.final_price_idr = null;
        row.discount_percent = null;
      }
    }
  } catch (e) {
    row.error = String(e.message || e);
  }

  await delay(350);

  try {
    const hist = await fetchJson(`https://store.steampowered.com/appreviewhistogram/${g.appid}?l=english`);
    const rollups = hist?.results?.rollups ?? [];
    const up = rollups.reduce((s, x) => s + (x.recommendations_up || 0), 0);
    const down = rollups.reduce((s, x) => s + (x.recommendations_down || 0), 0);
    row.total_positive = up;
    row.total_negative = down;
    row.total_reviews = up + down;
    row.review_source = 'appreviewhistogram_rollups_sum';
  } catch (e) {
    row.review_error = String(e.message || e);
  }

  freshRows.push(row);
  processed += 1;
  const merged = mergeRows(existing.rows, freshRows);
  if (processed % 10 === 0 || processed === targets.length) {
    await save(merged);
    console.log(`progress ${processed}/${targets.length} (saved ${merged.length} rows)`);
  } else {
    console.log(`ok ${g.appid} ${g.name}`);
  }
  await delay(350);
}

const finalRows = mergeRows(existing.rows, freshRows);
const missing = await save(finalRows);
const paid = finalRows.filter((r) => r && r.type === 'game' && r.is_free === false && r.final_price_idr > 0).length;
const free = finalRows.filter((r) => r && r.is_free === true).length;
console.log(`done. rows=${finalRows.length} paid_with_price=${paid} free=${free} missing=${missing.length}`);
