// Value Mode builder (PRD Lampiran A). Pure functions, no IO.

export function roundUpTo100(value) {
  return Math.ceil(value / 100) * 100;
}

export function roundDownTo100(value) {
  return Math.floor(value / 100) * 100;
}

export function wilsonLowerBound(positive, total, z = 1.96) {
  if (!total || total <= 0) return 0;
  const phat = positive / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const centre = phat + z2 / (2 * total);
  const margin = z * Math.sqrt((phat * (1 - phat) + z2 / (4 * total)) / total);
  return (centre - margin) / denom;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function normalize(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 100);
  return values.map((v) => ((v - min) / (max - min)) * 100);
}

function baseEligible(games) {
  return (games || []).filter(
    (g) => g && !g.is_free && Number(g.final_price_idr) > 0 && g.type !== 'dlc' && g.type !== 'music'
  );
}

function hasCoop(categories) {
  return (categories || []).some((c) => String(c).toLowerCase().includes('co-op') || String(c).toLowerCase().includes('coop'));
}

export function filterGames(games, { mode, genres } = {}) {
  let out = baseEligible(games);
  if (mode === 'genre') {
    const want = new Set((genres || []).map((g) => String(g).toLowerCase()));
    if (want.size > 0) {
      out = out.filter((g) => (g.genres || []).some((x) => want.has(String(x).toLowerCase())));
    } else {
      out = [];
    }
  }
  if (mode === 'coop') {
    out = out.filter((g) => hasCoop(g.categories));
  }
  return out;
}

export function scoreGames(games) {
  const eligible = baseEligible(games);
  if (eligible.length === 0) return [];

  const ratingRaw = eligible.map((g) => wilsonLowerBound(g.total_positive ?? 0, g.total_reviews ?? 0) * 100);
  const discountRaw = eligible.map((g) => clamp(Number(g.discount_percent ?? 0), 0, 100));
  const vfmRaw = eligible.map((g, i) => {
    const price = Number(g.final_price_idr);
    return price > 0 ? ratingRaw[i] / price : 0;
  });

  const ratingScore = normalize(ratingRaw);
  const discountScore = discountRaw; // already 0-100
  const vfmScore = normalize(vfmRaw);

  return eligible.map((g, i) => {
    const S = (40 * ratingScore[i] + 25 * discountScore[i] + 25 * vfmScore[i]) / 90;
    return {
      ...g,
      final_price_idr: Number(g.final_price_idr),
      price_idr: Number(g.price_idr ?? g.final_price_idr),
      discount_percent: Number(g.discount_percent ?? 0),
      _scores: {
        rating: ratingScore[i],
        discount: discountScore[i],
        vfm: vfmScore[i],
        S,
      },
    };
  });
}

function itemWeightRp100(game) {
  // round UP per Rp100 for safety (never exceed budget)
  return Math.ceil(Number(game.final_price_idr) / 100);
}

function itemValue(game) {
  // PRD: Σ (harga_i / budget) * (0.9*S_i + 0.1*100); budget constant => proportional to harga_i * q
  const q = 0.9 * game._scores.S + 0.1 * 100;
  return Number(game.final_price_idr) * q;
}

function objectiveValue(game, mode) {
  if (mode === 'max_games') return 1_000_000 + (game._scores?.S ?? 0); // count dominates, tie-break score
  if (mode === 'highest_rated') return (game._scores?.rating ?? 0); // prioritize rating
  // value / genre / coop: PRD value formula
  return Number(game.final_price_idr) * (0.9 * (game._scores?.S ?? 0) + 0.1 * 100);
}

function pickBest(scored, capacity, mode) {
  const n = scored.length;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(capacity + 1));
  const take = Array.from({ length: n + 1 }, () => new Uint8Array(capacity + 1));

  for (let i = 1; i <= n; i++) {
    const g = scored[i - 1];
    const w = itemWeightRp100(g);
    const v = objectiveValue(g, mode);
    const prev = dp[i - 1];
    const cur = dp[i];
    const takeRow = take[i];
    for (let c = 0; c <= capacity; c++) {
      let best = prev[c];
      let bestTake = 0;
      if (w <= c) {
        const cand = prev[c - w] + v;
        if (cand > best + 1e-9) { best = cand; bestTake = 1; }
      }
      cur[c] = best;
      takeRow[c] = bestTake;
    }
  }

  let c = capacity;
  const picked = [];
  for (let i = n; i >= 1; i--) {
    if (take[i][c]) {
      const g = scored[i - 1];
      picked.push(g);
      c -= itemWeightRp100(g);
    }
  }
  picked.reverse();
  return picked;
}

export function buildCart(games, budgetIdr, { mode = 'value', genres = [], pinned = [], exclude = [] } = {}) {
  const budget = Number(budgetIdr);
  if (!Number.isFinite(budget) || budget <= 0) {
    return { error: 'Budget harus angka lebih dari 0.' };
  }
  const allowedModes = new Set(['value', 'max_games', 'highest_rated', 'genre', 'coop']);
  if (!allowedModes.has(mode)) {
    return { error: 'Mode tidak dikenal.' };
  }

  const budgetInt = Math.floor(budget);
  const capacity = Math.floor(budgetInt / 100);
  const pinnedIds = new Set((pinned || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)));
  const excludeIds = new Set((exclude || []).map((x) => Number(x)).filter((x) => Number.isFinite(x) && !pinnedIds.has(Number(x))));

  const filtered = filterGames(games, { mode, genres });
  const scoredAll = scoreGames(filtered).filter((g) => !excludeIds.has(Number(g.appid)));
  const pinnedGames = scoredAll.filter((g) => pinnedIds.has(Number(g.appid)));
  const missingPinned = [...pinnedIds].filter((id) => !pinnedGames.some((g) => Number(g.appid) === id));
  if (missingPinned.length > 0) {
    const msg = mode === 'genre' && (!genres || genres.length === 0)
      ? 'Pilih minimal satu genre.'
      : 'Game wishlist terpilih tidak tersedia untuk mode/filter ini.';
    return { budget: budgetInt, total: 0, remaining: budgetInt, percent_used: 0, items: [], message: msg, mode };
  }

  const pinnedTotal = pinnedGames.reduce((s, g) => s + g.final_price_idr, 0);
  if (pinnedTotal > budgetInt) {
    return { error: 'Total game wishlist melebihi budget.' };
  }

  const pinnedWeight = pinnedGames.reduce((s, g) => s + itemWeightRp100(g), 0);
  const remainingCapacity = capacity - pinnedWeight;
  const pool = scoredAll.filter((g) => !pinnedIds.has(Number(g.appid)) && g.final_price_idr <= budgetInt);
  const pickedRest = remainingCapacity >= 0 ? pickBest(pool, remainingCapacity, mode) : [];

  const picked = [...pinnedGames, ...pickedRest];
  const total = picked.reduce((s, g) => s + g.final_price_idr, 0);
  const safeTotal = Math.min(total, budgetInt);
  const remaining = budgetInt - safeTotal;
  const percent_used = budgetInt > 0 ? (safeTotal / budgetInt) * 100 : 0;

  if (picked.length === 0) {
    const msg = mode === 'genre' && (!genres || genres.length === 0)
      ? 'Pilih minimal satu genre.'
      : 'Tidak ada game yang muat dengan budget ini.';
    return { budget: budgetInt, total: 0, remaining: budgetInt, percent_used: 0, items: [], message: msg, mode };
  }

  return {
    budget: budgetInt,
    total: safeTotal,
    remaining,
    percent_used,
    mode,
    items: picked.map(({ _scores, ...rest }) => ({
      ...rest,
      score: Number((_scores.S).toFixed(2)),
      rating_score: Number((_scores.rating).toFixed(2)),
      pinned: pinnedIds.has(Number(rest.appid)),
    })),
  };
}

export function buildValueCart(games, budgetIdr) {
  return buildCart(games, budgetIdr, { mode: 'value' });
}

export function recommendGames(games, { budget, favoriteGenres = [], limit = 9, excludeAppIds = [] } = {}) {
  const budgetNum = Number(budget);
  const budgetInt = Number.isFinite(budgetNum) && budgetNum > 0 ? Math.floor(budgetNum) : null;
  const fav = new Set((favoriteGenres || []).map((g) => String(g).toLowerCase()));
  if (fav.size === 0) {
    return { error: 'Pilih minimal satu genre favorit.' };
  }
  const exclude = new Set((excludeAppIds || []).map((x) => Number(x)).filter(Number.isFinite));

  const scored = scoreGames(games).filter((g) => !exclude.has(Number(g.appid)) && (budgetInt == null || g.final_price_idr <= budgetInt));
  const matched = scored.filter((g) => (g.genres || []).some((x) => fav.has(String(x).toLowerCase())) && Number(g.discount_percent) > 0);
  const items = matched
    .sort((a, b) => (a.final_price_idr - b.final_price_idr) || (b.discount_percent - a.discount_percent) || (b.total_reviews - a.total_reviews) || (b._scores.S - a._scores.S))
    .slice(0, limit)
    .map(({ _scores, ...rest }) => {
      const matchedGenres = (rest.genres || []).filter((x) => fav.has(String(x).toLowerCase()));
      const reasons = [];
      if (matchedGenres.length > 0) reasons.push(`Genre cocok: ${matchedGenres.join(', ')}`);
      if (rest.discount_percent > 0) reasons.push(`Diskon ${rest.discount_percent}%`);
      reasons.push(`Harga diskon ${formatIdr(rest.final_price_idr)}`);
      if (rest.total_reviews > 0) reasons.push(`Populer (${rest.total_reviews.toLocaleString('id-ID')} review)`);
      return {
        ...rest,
        score: Number(_scores.S.toFixed(2)),
        rating_score: Number(_scores.rating.toFixed(2)),
        reason: reasons.join('. ') + '.',
      };
    });

  return {
    budget: budgetInt,
    items,
    message: items.length === 0 ? 'Tidak ada game diskon yang cocok dengan genre favorit ini.' : undefined,
  };
}

export function formatIdr(amount) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);
}

