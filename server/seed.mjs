import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { migrate, upsertGames, pool } from './db.mjs';

const raw = JSON.parse(await readFile(new URL('../data/catalog.sample.json', import.meta.url)));
const games = raw.rows
  .filter((r) => r && r.appid && r.type === 'game')
  .map((r) => ({
    appid: r.appid,
    name: r.name,
    type: r.type,
    is_free: !!r.is_free,
    header_image: r.header_image ?? null,
    steam_url: r.steam_url ?? `https://store.steampowered.com/app/${r.appid}`,
    price_idr: r.price_idr == null ? null : Math.round(r.price_idr / 100),
    final_price_idr: r.final_price_idr == null ? null : Math.round(r.final_price_idr / 100),
    discount_percent: r.discount_percent ?? 0,
    total_positive: r.total_positive ?? 0,
    total_negative: r.total_negative ?? 0,
    total_reviews: r.total_reviews ?? 0,
    genres: r.genres ?? [],
    categories: r.categories ?? [],
  }));

await migrate();
await upsertGames(games);
console.log(`seeded ${games.length} games`);
await pool.end();
