import { readFile, writeFile, mkdir } from 'node:fs/promises';

const seed = JSON.parse(await readFile(new URL('../data/seed-games.json', import.meta.url)));
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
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
}

const rows = [];
const missing = [];
for (const g of seed) {
  const row = { appid: g.appid, name_seed: g.name };
  try {
    const detail = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${g.appid}&cc=id&l=english`);
    const entry = detail[String(g.appid)];
    if (!entry?.success) {
      row.error = 'appdetails success=false';
      missing.push({ appid: g.appid, field: 'appdetails', note: 'success=false' });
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
        missing.push({ appid: g.appid, field: 'price_overview', note: d.is_free ? 'free/no price_overview' : 'missing' });
      }
      for (const f of ['genres', 'categories', 'header_image']) {
        if (!row[f] || (Array.isArray(row[f]) && row[f].length === 0)) {
          missing.push({ appid: g.appid, field: f, note: 'missing/empty' });
        }
      }
    }
  } catch (e) {
    row.error = String(e.message || e);
    missing.push({ appid: g.appid, field: 'appdetails', note: row.error });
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
    if (row.total_reviews === 0) missing.push({ appid: g.appid, field: 'reviews', note: 'rollup sum is 0' });
  } catch (e) {
    row.review_error = String(e.message || e);
    missing.push({ appid: g.appid, field: 'reviews', note: row.review_error });
  }

  rows.push(row);
  console.log(`ok ${g.appid} ${g.name}`);
  await delay(350);
}

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
const out = { fetched_at: new Date().toISOString(), region: 'id', count: rows.length, missing, rows };
await writeFile(new URL('../data/catalog.sample.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(`wrote ${rows.length} rows, missing=${missing.length}`);
