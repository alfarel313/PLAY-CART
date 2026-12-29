import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCart, buildValueCart, recommendGames, scoreGames, wilsonLowerBound } from '../shared/builder.mjs';
import { parseSteamInput } from './steam.mjs';

function bruteForceValue(games, budgetIdr) {
  const budget = Math.floor(Number(budgetIdr));
  const capacity = Math.floor(budget / 100);
  const scored = scoreGames(games).filter((g) => g.final_price_idr <= budget);
  const n = scored.length;
  let best = { value: -1, totalWeight: Infinity, items: [] };

  for (let mask = 0; mask < 1 << n; mask++) {
    let w = 0;
    let value = 0;
    let total = 0;
    const items = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        const g = scored[i];
        const gi = Math.ceil(g.final_price_idr / 100);
        const q = 0.9 * g._scores.S + 0.1 * 100;
        w += gi;
        value += g.final_price_idr * q;
        total += g.final_price_idr;
        items.push(g.appid);
      }
    }
    if (w <= capacity) {
      if (value > best.value + 1e-9 || (Math.abs(value - best.value) <= 1e-9 && w < best.totalWeight)) {
        best = { value, totalWeight: w, total, items: items.sort((a, b) => a - b) };
      }
    }
  }
  return best;
}

const sampleGames = [
  { appid: 1, name: 'A', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 20000, discount_percent: 50, total_positive: 900, total_negative: 100, total_reviews: 1000 },
  { appid: 2, name: 'B', type: 'game', is_free: false, final_price_idr: 20000, price_idr: 20000, discount_percent: 0, total_positive: 950, total_negative: 50, total_reviews: 1000 },
  { appid: 3, name: 'C', type: 'game', is_free: false, final_price_idr: 15000, price_idr: 30000, discount_percent: 50, total_positive: 700, total_negative: 300, total_reviews: 1000 },
  { appid: 4, name: 'D', type: 'game', is_free: false, final_price_idr: 30000, price_idr: 30000, discount_percent: 0, total_positive: 990, total_negative: 10, total_reviews: 1000 },
  { appid: 5, name: 'E', type: 'game', is_free: false, final_price_idr: 5000,  price_idr: 10000, discount_percent: 50, total_positive: 80,  total_negative: 20,  total_reviews: 100 },
  { appid: 6, name: 'F', type: 'game', is_free: false, final_price_idr: 25000, price_idr: 50000, discount_percent: 50, total_positive: 500, total_negative: 500, total_reviews: 1000 },
];

test('builder matches brute force (small data, prices multiples of Rp100)', () => {
  const budgets = [10000, 15000, 25000, 35000, 50000, 60000];
  for (const budget of budgets) {
    const res = buildValueCart(sampleGames, budget);
    const brute = bruteForceValue(sampleGames, budget);
    const gotIds = res.items.map((g) => g.appid).sort((a, b) => a - b);
    assert.deepEqual(gotIds, brute.items, `budget ${budget}`);
    assert.ok(res.total <= budget, `total <= budget for ${budget}`);
  }
});

test('total never exceeds budget and no duplicates', () => {
  const res = buildValueCart(sampleGames, 36000);
  assert.ok(res.total <= 36000);
  const ids = res.items.map((g) => g.appid);
  assert.equal(new Set(ids).size, ids.length);
});

test('invalid budget rejected', () => {
  for (const bad of [0, -1, -100, NaN, Infinity, '', null, undefined]) {
    const res = buildValueCart(sampleGames, bad);
    assert.equal(typeof res.error, 'string');
    assert.ok(res.error.length > 0);
  }
});

test('no fit returns empty message, not error', () => {
  const res = buildValueCart(sampleGames, 1000);
  assert.equal(res.error, undefined);
  assert.deepEqual(res.items, []);
  assert.equal(res.total, 0);
  assert.equal(res.remaining, 1000);
  assert.equal(res.percent_used, 0);
  assert.equal(typeof res.message, 'string');
});

test('percent and remaining example: 350000/360000', () => {
  const games = [
    { appid: 10, name: 'X', type: 'game', is_free: false, final_price_idr: 200000, price_idr: 200000, discount_percent: 0, total_positive: 900, total_negative: 100, total_reviews: 1000 },
    { appid: 11, name: 'Y', type: 'game', is_free: false, final_price_idr: 150000, price_idr: 150000, discount_percent: 0, total_positive: 900, total_negative: 100, total_reviews: 1000 },
    { appid: 12, name: 'Z', type: 'game', is_free: false, final_price_idr: 50000,  price_idr: 50000,  discount_percent: 0, total_positive: 10,  total_negative: 900, total_reviews: 1000 },
  ];
  const res = buildValueCart(games, 360000);
  assert.equal(res.total, 350000);
  assert.equal(res.remaining, 10000);
  assert.ok(Math.abs(res.percent_used - 97.222222) < 0.01);
});

test('free/zero-price/dlc excluded', () => {
  const games = [
    { appid: 1, name: 'Free', type: 'game', is_free: true, final_price_idr: 0, price_idr: 0, discount_percent: 0, total_positive: 1, total_negative: 0, total_reviews: 1 },
    { appid: 2, name: 'DLC', type: 'dlc', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 1, total_negative: 0, total_reviews: 1 },
    { appid: 3, name: 'Paid', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 100, total_negative: 0, total_reviews: 100 },
  ];
  const res = buildValueCart(games, 50000);
  assert.deepEqual(res.items.map((g) => g.appid), [3]);
});

test('wilson lower bound favors more-reviewed game', () => {
  const highConf = wilsonLowerBound(95, 100);
  const lowConf = wilsonLowerBound(1, 1); // 100% but tiny sample
  assert.ok(highConf > lowConf);
});

const modeGames = [
  { appid: 1, name: 'Cheap A', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 50, total_negative: 50, total_reviews: 100, genres: ['Action'], categories: ['Single-player'] },
  { appid: 2, name: 'Cheap B', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 50, total_negative: 50, total_reviews: 100, genres: ['Action'], categories: ['Single-player'] },
  { appid: 3, name: 'Cheap C', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 50, total_negative: 50, total_reviews: 100, genres: ['Action'], categories: ['Single-player'] },
  { appid: 4, name: 'Expensive High', type: 'game', is_free: false, final_price_idr: 30000, price_idr: 30000, discount_percent: 0, total_positive: 990, total_negative: 10, total_reviews: 1000, genres: ['RPG'], categories: ['Single-player', 'Co-op', 'Online Co-op'] },
  { appid: 5, name: 'Mid Co-op', type: 'game', is_free: false, final_price_idr: 15000, price_idr: 15000, discount_percent: 0, total_positive: 800, total_negative: 200, total_reviews: 1000, genres: ['Adventure'], categories: ['Multi-player', 'Co-op'] },
];

test('max_games returns most games; tie-break by higher score', () => {
  const res = buildCart(modeGames, 30000, { mode: 'max_games' });
  assert.equal(res.items.length, 3);
  assert.deepEqual(res.items.map((g) => g.appid).sort((a,b)=>a-b), [1,2,3]);

  // tie-break: two options same count (1 item) within 10000 budget, pick higher score
  const tie = [
    { appid: 10, name: 'LowScore', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 10, total_negative: 90, total_reviews: 100, genres: ['Action'], categories: [] },
    { appid: 11, name: 'HighScore', type: 'game', is_free: false, final_price_idr: 10000, price_idr: 10000, discount_percent: 0, total_positive: 95, total_negative: 5, total_reviews: 100, genres: ['Action'], categories: [] },
  ];
  const tieRes = buildCart(tie, 10000, { mode: 'max_games' });
  assert.equal(tieRes.items.length, 1);
  assert.equal(tieRes.items[0].appid, 11);
});

test('highest_rated prioritizes rating', () => {
  const res = buildCart(modeGames, 30000, { mode: 'highest_rated' });
  // highest rated is appid 4 (990/1000) price 30000 fits alone; alternatives are lower-rated combos
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].appid, 4);
});

test('genre mode only returns selected genre', () => {
  const res = buildCart(modeGames, 50000, { mode: 'genre', genres: ['RPG'] });
  assert.ok(res.items.length > 0);
  assert.ok(res.items.every((g) => g.genres.includes('RPG')));
  assert.ok(res.items.every((g) => g.appid === 4));
});

test('genre mode without genre gives clear message', () => {
  const res = buildCart(modeGames, 50000, { mode: 'genre', genres: [] });
  assert.deepEqual(res.items, []);
  assert.match(res.message, /genre/i);
});

test('coop mode only returns co-op games', () => {
  const res = buildCart(modeGames, 50000, { mode: 'coop' });
  assert.ok(res.items.length > 0);
  assert.ok(res.items.every((g) => (g.categories || []).some((c) => /co-?op/i.test(c))));
  const ids = res.items.map((g) => g.appid).sort((a,b)=>a-b);
  assert.deepEqual(ids, [4, 5]); // both co-op fit in 50000
});

test('unknown mode rejected', () => {
  const res = buildCart(modeGames, 50000, { mode: 'nope' });
  assert.equal(typeof res.error, 'string');
});

test('pinned games are included and budget respected', () => {
  const res = buildCart(sampleGames, 25000, { mode: 'value', pinned: [1] }); // A=10000 pinned
  assert.ok(res.items.some((g) => g.appid === 1));
  assert.ok(res.total <= 25000);
  const ids = res.items.map((g) => g.appid);
  assert.equal(new Set(ids).size, ids.length);
});

test('pinned over budget returns error', () => {
  const res = buildCart(sampleGames, 5000, { mode: 'value', pinned: [1] });
  assert.equal(typeof res.error, 'string');
});

test('recommend follows favorite genres and budget, gives reason', () => {
  const games = [
    { appid: 1, name: 'RPG A', type: 'game', is_free: false, final_price_idr: 100000, price_idr: 200000, discount_percent: 50, total_positive: 900, total_negative: 100, total_reviews: 1000, genres: ['RPG'] },
    { appid: 2, name: 'Action B', type: 'game', is_free: false, final_price_idr: 100000, price_idr: 200000, discount_percent: 50, total_positive: 900, total_negative: 100, total_reviews: 1000, genres: ['Action'] },
    { appid: 3, name: 'RPG Mahal', type: 'game', is_free: false, final_price_idr: 500000, price_idr: 600000, discount_percent: 17, total_positive: 900, total_negative: 100, total_reviews: 1000, genres: ['RPG'] },
  ];
  const res = recommendGames(games, { budget: 150000, favoriteGenres: ['RPG'] });
  assert.equal(res.error, undefined);
  assert.deepEqual(res.items.map((g) => g.appid), [1]);
  assert.ok(res.items[0].reason.includes('RPG'));
});

test('recommend rejects missing genre but allows no budget (genre-only)', () => {
  const res = recommendGames(sampleGames, { favoriteGenres: ['Action'] });
  assert.equal(res.error, undefined);
  assert.ok(Array.isArray(res.items));
  assert.equal(typeof recommendGames(sampleGames, { budget: 100000, favoriteGenres: [] }).error, 'string');
});

test('recommend excludes owned appids', () => {
  const games = [
    { appid: 1, name: 'RPG A', type: 'game', is_free: false, final_price_idr: 100000, price_idr: 200000, discount_percent: 50, total_positive: 900, total_negative: 100, total_reviews: 1000, genres: ['RPG'] },
    { appid: 2, name: 'RPG B', type: 'game', is_free: false, final_price_idr: 100000, price_idr: 200000, discount_percent: 50, total_positive: 800, total_negative: 200, total_reviews: 1000, genres: ['RPG'] },
  ];
  const res = recommendGames(games, { budget: 150000, favoriteGenres: ['RPG'], excludeAppIds: [1] });
  assert.deepEqual(res.items.map((g) => g.appid), [2]);
});

test('parseSteamInput handles steamid, profile url, vanity', () => {
  assert.deepEqual(parseSteamInput('76561198000000000'), { steamId: '76561198000000000' });
  assert.deepEqual(parseSteamInput('https://steamcommunity.com/profiles/76561198000000000/'), { steamId: '76561198000000000' });
  assert.deepEqual(parseSteamInput('https://steamcommunity.com/id/gaben'), { vanity: 'gaben' });
  assert.deepEqual(parseSteamInput('gaben'), { vanity: 'gaben' });
  assert.equal(typeof parseSteamInput('').error, 'string');
});
