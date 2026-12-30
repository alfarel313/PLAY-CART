import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { migrate, getCatalog, getDeals, getCatalogMeta } from './db.mjs';
import { buildCart, recommendGames } from '../shared/builder.mjs';
import { startDailyRefresh, refreshPrices } from './refresh.mjs';
import { resolveSteamId, getOwnedGames } from './steam.mjs';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/games', async (_req, res) => {
  try {
    const games = await getCatalog();
    const meta = await getCatalogMeta();
    res.json({ games, count: games.length, last_updated: meta?.last_updated ?? null });
  } catch (e) {
    res.status(500).json({ error: 'Gagal memuat katalog.' });
  }
});

app.get('/api/deals', async (req, res) => {
  try {
    const genre = typeof req.query.genre === 'string' && req.query.genre ? req.query.genre : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'discount';
    const [games, meta] = await Promise.all([getDeals({ genre, sort }), getCatalogMeta()]);
    res.json({ games, count: games.length, last_updated: meta?.last_updated ?? null, genre: genre ?? null, sort });
  } catch (e) {
    res.status(500).json({ error: 'Gagal memuat deals.' });
  }
});

app.post('/api/refresh', async (_req, res) => {
  try {
    const result = await refreshPrices({ reason: 'manual' });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: 'Gagal refresh harga.', detail: String(e.message || e) });
  }
});

app.post('/api/steam/resolve', async (req, res) => {
  try {
    const out = await resolveSteamId(req.body?.profile);
    if (out.error) return res.status(400).json({ error: out.error });
    res.json(out);
  } catch (e) {
    if (e.code === 'NO_KEY') return res.status(400).json({ error: e.message });
    res.status(500).json({ error: 'Gagal menghubungi Steam API.' });
  }
});

app.post('/api/steam/library', async (req, res) => {
  try {
    const resolved = await resolveSteamId(req.body?.profile);
    if (resolved.error) return res.status(400).json({ error: resolved.error });
    const lib = await getOwnedGames(resolved.steamid);
    res.json(lib);
  } catch (e) {
    if (e.code === 'NO_KEY') return res.status(400).json({ error: e.message });
    res.status(500).json({ error: 'Gagal mengambil library Steam.' });
  }
});

app.post('/api/recommend', async (req, res) => {
  try {
    const budget = Number(req.body?.budget);
    const favoriteGenres = Array.isArray(req.body?.favoriteGenres) ? req.body.favoriteGenres : [];
    const limit = Number(req.body?.limit ?? 9);
    const excludeAppIds = Array.isArray(req.body?.excludeAppIds) ? req.body.excludeAppIds : [];
    const games = await getCatalog();
    const result = recommendGames(games, { budget, favoriteGenres, limit: Number.isFinite(limit) ? limit : 9, excludeAppIds });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: 'Gagal membuat rekomendasi.' });
  }
});

app.post('/api/builder', async (req, res) => {
  try {
    const budget = req.body?.budget;
    const mode = req.body?.mode ?? 'value';
    const genres = Array.isArray(req.body?.genres) ? req.body.genres : [];
    const pinned = Array.isArray(req.body?.pinned) ? req.body.pinned.map((x) => Number(x)).filter(Number.isFinite) : [];
    const exclude = Array.isArray(req.body?.exclude) ? req.body.exclude.map((x) => Number(x)).filter(Number.isFinite) : [];
    const budgetNum = Number(budget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      return res.status(400).json({ error: 'Budget harus angka lebih dari 0.' });
    }
    const games = await getCatalog();
    const result = buildCart(games, budgetNum, { mode, genres, pinned, exclude });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({
      ...result,
      percent_used: Number(result.percent_used.toFixed(2)),
    });
  } catch (e) {
    res.status(500).json({ error: 'Gagal menghitung rekomendasi.' });
  }
});

const port = Number(process.env.PORT || 3001);
await migrate();
app.listen(port, () => {
  console.log(`server listening on :${port}`);
  if (process.env.DISABLE_REFRESH !== '1') startDailyRefresh();
});
