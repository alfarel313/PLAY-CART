import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS games (
      appid INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'game',
      is_free BOOLEAN NOT NULL DEFAULT FALSE,
      header_image TEXT,
      steam_url TEXT NOT NULL,
      price_idr INTEGER,
      final_price_idr INTEGER,
      discount_percent INTEGER NOT NULL DEFAULT 0,
      total_positive INTEGER NOT NULL DEFAULT 0,
      total_negative INTEGER NOT NULL DEFAULT 0,
      total_reviews INTEGER NOT NULL DEFAULT 0,
      genres TEXT[] NOT NULL DEFAULT '{}',
      categories TEXT[] NOT NULL DEFAULT '{}',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS lowest_final_price_idr INTEGER;`);
  await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS lowest_final_price_seen_at TIMESTAMPTZ;`);
  await pool.query(`
    UPDATE games
    SET lowest_final_price_idr = COALESCE(lowest_final_price_idr, final_price_idr),
        lowest_final_price_seen_at = COALESCE(lowest_final_price_seen_at, updated_at)
    WHERE final_price_idr IS NOT NULL
  `);
}

export async function upsertGames(games) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const g of games) {
      await client.query(
        `INSERT INTO games (
          appid, name, type, is_free, header_image, steam_url, price_idr, final_price_idr,
          discount_percent, total_positive, total_negative, total_reviews, genres, categories,
          lowest_final_price_idr, lowest_final_price_seen_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$8,CASE WHEN $8::int IS NULL THEN NULL ELSE NOW() END,NOW())
        ON CONFLICT (appid) DO UPDATE SET
          name=EXCLUDED.name, type=EXCLUDED.type, is_free=EXCLUDED.is_free,
          header_image=EXCLUDED.header_image, steam_url=EXCLUDED.steam_url,
          price_idr=EXCLUDED.price_idr, final_price_idr=EXCLUDED.final_price_idr,
          discount_percent=EXCLUDED.discount_percent, total_positive=EXCLUDED.total_positive,
          total_negative=EXCLUDED.total_negative, total_reviews=EXCLUDED.total_reviews,
          genres=EXCLUDED.genres, categories=EXCLUDED.categories,
          lowest_final_price_idr = CASE
            WHEN EXCLUDED.final_price_idr IS NULL THEN games.lowest_final_price_idr
            WHEN games.lowest_final_price_idr IS NULL THEN EXCLUDED.final_price_idr
            ELSE LEAST(games.lowest_final_price_idr, EXCLUDED.final_price_idr)
          END,
          lowest_final_price_seen_at = CASE
            WHEN EXCLUDED.final_price_idr IS NULL THEN games.lowest_final_price_seen_at
            WHEN games.lowest_final_price_idr IS NULL THEN NOW()
            WHEN EXCLUDED.final_price_idr < games.lowest_final_price_idr THEN NOW()
            ELSE COALESCE(games.lowest_final_price_seen_at, NOW())
          END,
          updated_at=NOW()`,
        [
          g.appid, g.name, g.type ?? 'game', !!g.is_free, g.header_image ?? null, g.steam_url,
          g.price_idr ?? null, g.final_price_idr ?? null, g.discount_percent ?? 0,
          g.total_positive ?? 0, g.total_negative ?? 0, g.total_reviews ?? 0,
          g.genres ?? [], g.categories ?? [],
        ]
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

const GAME_COLS = `appid, name, type, is_free, header_image, steam_url, price_idr, final_price_idr,
            discount_percent, total_positive, total_negative, total_reviews, genres, categories,
            lowest_final_price_idr, lowest_final_price_seen_at, updated_at`;

export async function getCatalog() {
  const { rows } = await pool.query(
    `SELECT ${GAME_COLS}
     FROM games
     WHERE is_free = FALSE AND final_price_idr IS NOT NULL AND final_price_idr > 0 AND type = 'game'
     ORDER BY name ASC`
  );
  return rows;
}

export async function getDeals({ genre, sort } = {}) {
  const params = [];
  const where = [`is_free = FALSE`, `final_price_idr IS NOT NULL`, `final_price_idr > 0`, `type = 'game'`, `discount_percent > 0`];
  if (genre) {
    params.push(genre);
    where.push(`$${params.length} = ANY(genres)`);
  }
  const order =
    sort === 'price' ? 'final_price_idr ASC, discount_percent DESC' :
    sort === 'rating' ? '(CASE WHEN total_reviews > 0 THEN total_positive::float / total_reviews ELSE 0 END) DESC, total_reviews DESC' :
    'discount_percent DESC, final_price_idr ASC';
  const { rows } = await pool.query(
    `SELECT ${GAME_COLS} FROM games WHERE ${where.join(' AND ')} ORDER BY ${order}`,
    params
  );
  return rows;
}

export async function getCatalogMeta() {
  const { rows } = await pool.query(
    `SELECT MAX(updated_at) AS last_updated, COUNT(*)::int AS total FROM games WHERE type='game'`
  );
  return rows[0];
}

export async function getAllAppIds() {
  const { rows } = await pool.query(`SELECT appid FROM games ORDER BY appid ASC`);
  return rows.map((r) => r.appid);
}
