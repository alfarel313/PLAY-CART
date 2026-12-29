import { useEffect, useState } from 'react';

const fmtIdr = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

const fmtDate = (v) => {
  if (!v) return 'Belum ada data';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return 'Belum ada data';
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

const WISHLIST_KEY = 'playcart_wishlist_v1';

function loadWishlist() {
  try {
    const raw = localStorage.getItem(WISHLIST_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveWishlist(items) {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
}

const MODES = [
  { value: 'value', label: 'Value Mode' },
  { value: 'max_games', label: 'Maximum Games' },
  { value: 'highest_rated', label: 'Highest Rated' },
  { value: 'genre', label: 'Genre Mode' },
  { value: 'coop', label: 'Co-op Mode' },
];

const SORTS = [
  { value: 'discount', label: 'Diskon terbesar' },
  { value: 'price', label: 'Harga termurah' },
  { value: 'rating', label: 'Rating tertinggi' },
];

export default function App() {
  const [page, setPage] = useState('builder');
  const [budget, setBudget] = useState('360000');
  const [mode, setMode] = useState('value');
  const [genres, setGenres] = useState([]);
  const [genreOptions, setGenreOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const [deals, setDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [dealsError, setDealsError] = useState('');
  const [dealSort, setDealSort] = useState('discount');
  const [dealGenre, setDealGenre] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const [wishlist, setWishlist] = useState(() => loadWishlist());
  const [catalog, setCatalog] = useState([]);
  const [pinned, setPinned] = useState([]);

  useEffect(() => {
    fetch('/api/games')
      .then((r) => r.json())
      .then((d) => {
        const list = d.games || [];
        setCatalog(list);
        const set = new Set();
        for (const g of list) for (const x of g.genres || []) set.add(x);
        setGenreOptions([...set].sort());
        if (d.last_updated) setLastUpdated(d.last_updated);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    saveWishlist(wishlist);
  }, [wishlist]);

  useEffect(() => {
    if (page !== 'deals') return;
    let alive = true;
    setDealsLoading(true);
    setDealsError('');
    const q = new URLSearchParams({ sort: dealSort });
    if (dealGenre) q.set('genre', dealGenre);
    fetch(`/api/deals?${q.toString()}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Gagal memuat deals.');
        return d;
      })
      .then((d) => {
        if (!alive) return;
        setDeals(d.games || []);
        setLastUpdated(d.last_updated ?? null);
      })
      .catch((e) => {
        if (!alive) return;
        setDealsError(e.message || 'Gagal memuat deals.');
      })
      .finally(() => {
        if (alive) setDealsLoading(false);
      });
    return () => { alive = false; };
  }, [page, dealSort, dealGenre]);

  async function onBuild(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    const num = Number(String(budget).replace(/[^0-9-]/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      setError('Budget harus angka lebih dari 0.');
      return;
    }
    if (mode === 'genre' && genres.length === 0) {
      setError('Pilih minimal satu genre.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget: num, mode, genres, pinned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Terjadi kesalahan.');
        return;
      }
      setResult(data);
    } catch {
      setError('Gagal menghubungi server. Coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  function toggleGenre(g) {
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  }

  function isWished(appid) {
    return wishlist.some((w) => w.appid === appid);
  }

  function toggleWishlist(game) {
    setWishlist((prev) => {
      if (prev.some((w) => w.appid === game.appid)) return prev.filter((w) => w.appid !== game.appid);
      return [...prev, {
        appid: game.appid,
        name: game.name,
        saved_price: game.final_price_idr,
        saved_at: new Date().toISOString(),
      }];
    });
    setPinned((prev) => prev.filter((id) => id !== game.appid));
  }

  function togglePinned(appid) {
    setPinned((prev) => (prev.includes(appid) ? prev.filter((x) => x !== appid) : [...prev, appid]));
  }

  function sendWishlistToBuilder() {
    const ids = wishlist.map((w) => w.appid);
    setPinned(ids);
    setPage('builder');
  }

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-bg">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide text-text">
              <span className="text-accent">PLAY</span> CART
            </div>
            <div className="text-sm text-muted">Find Your Games. Fit Your Budget.</div>
          </div>
          <nav className="flex gap-2">
            <Tab active={page === 'builder'} onClick={() => setPage('builder')}>Budget Builder</Tab>
            <Tab active={page === 'deals'} onClick={() => setPage('deals')}>Deals</Tab>
            <Tab active={page === 'wishlist'} onClick={() => setPage('wishlist')}>Wishlist ({wishlist.length})</Tab>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {page === 'builder' ? (
          <>
            <section className="rounded-xl border border-border bg-surface p-5">
              <h1 className="text-2xl font-semibold text-text">Budget Builder</h1>
              <p className="mt-1 text-sm text-muted">
                Masukkan budget. Aku carikan kombinasi game Steam paling optimal sesuai mode.
              </p>

              <form onSubmit={onBuild} className="mt-5 grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
                <label>
                  <span className="mb-1 block text-sm text-muted">Budget (IDR)</span>
                  <input
                    inputMode="numeric"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent"
                    placeholder="contoh: 360000"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-sm text-muted">Mode</span>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent"
                  >
                    {MODES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-[#171A21] hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? 'Menghitung...' : 'Build My Cart'}
                </button>
              </form>

              {mode === 'genre' && (
                <div className="mt-4">
                  <div className="mb-2 text-sm text-muted">Pilih genre</div>
                  <div className="flex flex-wrap gap-2">
                    {genreOptions.map((g) => {
                      const active = genres.includes(g);
                      return (
                        <button
                          type="button"
                          key={g}
                          onClick={() => toggleGenre(g)}
                          className={`rounded-full border px-3 py-1 text-sm ${
                            active
                              ? 'border-accent bg-accent text-[#171A21]'
                              : 'border-border bg-bg text-muted hover:text-text'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                    {genreOptions.length === 0 && (
                      <span className="text-sm text-muted">Genre muncul setelah katalog dimuat.</span>
                    )}
                  </div>
                </div>
              )}

              {pinned.length > 0 && (
                <div className="mt-4 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted">
                  Wishlist dipin di builder: <span className="text-text">{pinned.length} game</span>
                  <button type="button" onClick={() => setPinned([])} className="ml-3 underline decoration-border hover:text-text">lepas pin</button>
                </div>
              )}

              {error && (
                <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}
            </section>

            {result && (
              <section className="mt-6">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Stat label="Total" value={fmtIdr(result.total)} accent />
                  <Stat label="Sisa budget" value={fmtIdr(result.remaining)} />
                  <Stat label="Terpakai" value={`${Number(result.percent_used).toFixed(2)}%`} />
                </div>

                {result.items.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                    {result.message || 'Tidak ada game yang muat dengan budget ini.'}
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {result.items.map((g) => (
                      <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        ) : page === 'deals' ? (
          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl font-semibold text-text">Deals</h1>
                <p className="mt-1 text-sm text-muted">Game diskon Steam (IDR). Update harga terakhir: {fmtDate(lastUpdated)}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block text-sm text-muted">Urutkan</span>
                  <select value={dealSort} onChange={(e) => setDealSort(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent">
                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-sm text-muted">Filter genre</span>
                  <select value={dealGenre} onChange={(e) => setDealGenre(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent">
                    <option value="">Semua genre</option>
                    {genreOptions.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {dealsError && (
              <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {dealsError}
              </div>
            )}

            {dealsLoading ? (
              <div className="mt-6 text-sm text-muted">Memuat deals...</div>
            ) : deals.length === 0 ? (
              <div className="mt-6 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                Tidak ada game diskon untuk filter ini.
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {deals.map((g) => <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} />)}
              </div>
            )}
          </section>
        ) : (
          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl font-semibold text-text">Wishlist</h1>
                <p className="mt-1 text-sm text-muted">Disimpan di browser ini. Harga sekarang dibanding harga saat disimpan.</p>
              </div>
              {wishlist.length > 0 && (
                <button type="button" onClick={sendWishlistToBuilder} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#171A21] hover:brightness-110">
                  Masukkan ke Budget Builder
                </button>
              )}
            </div>

            {wishlist.length === 0 ? (
              <div className="mt-6 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                Wishlist kosong. Simpan game dari hasil builder atau Deals.
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wishlist.map((w) => {
                  const g = catalog.find((x) => x.appid === w.appid);
                  return (
                    <WishlistCard
                      key={w.appid}
                      wish={w}
                      game={g}
                      onRemove={() => toggleWishlist({ appid: w.appid })}
                      onBuildOne={() => { setPinned([w.appid]); setPage('builder'); }}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Tab({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-2 text-sm font-medium ${
        active ? 'bg-accent text-[#171A21]' : 'border border-border bg-surface text-muted hover:text-text'
      }`}
    >
      {children}
    </button>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-4">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${accent ? 'text-accent' : 'text-text'}`}>{value}</div>
    </div>
  );
}

function GameCard({ game: g, wished, onToggleWish }) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-surface">
      <a href={g.steam_url} target="_blank" rel="noreferrer">
        <img src={g.header_image} alt={g.name} className="h-40 w-full object-cover" loading="lazy" />
      </a>
      <div className="p-4">
        <h3 className="line-clamp-2 min-h-[2.75rem] font-semibold text-text">{g.name}</h3>
        <div className="mt-1 text-xs text-muted">{(g.genres || []).slice(0, 3).join(' · ') || '—'}</div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            {g.discount_percent > 0 && (
              <div className="text-xs text-muted line-through">{fmtIdr(g.price_idr)}</div>
            )}
            <div className="text-lg font-semibold text-accent">{fmtIdr(g.final_price_idr)}</div>
          </div>
          {g.discount_percent > 0 && (
            <span className="rounded bg-accent px-2 py-1 text-xs font-bold text-[#171A21]">
              -{g.discount_percent}%
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
          <span>Rating: {ratingPct(g)}%</span>
          <div className="flex items-center gap-3">
            {onToggleWish && (
              <button type="button" onClick={() => onToggleWish(g)} className="underline decoration-border hover:text-text">
                {wished ? 'Tersimpan' : 'Wishlist'}
              </button>
            )}
            <a href={g.steam_url} target="_blank" rel="noreferrer" className="underline decoration-border hover:text-text">
              Steam
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

function WishlistCard({ wish, game, onRemove, onBuildOne }) {
  const current = game?.final_price_idr;
  const saved = wish.saved_price;
  const delta = typeof current === 'number' && typeof saved === 'number' ? current - saved : null;
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-surface">
      {game?.header_image && (
        <a href={game.steam_url} target="_blank" rel="noreferrer">
          <img src={game.header_image} alt={wish.name} className="h-40 w-full object-cover" loading="lazy" />
        </a>
      )}
      <div className="p-4">
        <h3 className="line-clamp-2 min-h-[2.75rem] font-semibold text-text">{game?.name || wish.name}</h3>
        <div className="mt-1 text-xs text-muted">Disimpan: {fmtDate(wish.saved_at)}</div>
        <div className="mt-3 space-y-1 text-sm">
          <div className="text-muted">Harga saat disimpan: <span className="text-text">{fmtIdr(saved)}</span></div>
          <div className="text-muted">Harga sekarang: <span className="text-text">{typeof current === 'number' ? fmtIdr(current) : 'Tidak tersedia'}</span></div>
          <div className="text-muted">Perubahan:
            <span className={delta === null ? ' text-muted' : delta < 0 ? ' text-accent' : delta > 0 ? ' text-red-300' : ' text-text'}>
              {' '}{delta === null ? 'Tidak tersedia' : delta === 0 ? 'Tidak berubah' : `${delta < 0 ? 'Turun' : 'Naik'} ${fmtIdr(Math.abs(delta))}`}
            </span>
          </div>
        </div>
        <div className="mt-4 flex gap-3 text-xs">
          <button type="button" onClick={onBuildOne} className="underline decoration-border text-muted hover:text-text">Masukkan ke Budget Builder</button>
          <button type="button" onClick={onRemove} className="underline decoration-border text-muted hover:text-text">Hapus</button>
        </div>
      </div>
    </article>
  );
}

function ratingPct(g) {
  const total = Number(g.total_reviews || 0);
  if (!total) return 0;
  return Math.round((Number(g.total_positive || 0) / total) * 100);
}

