import { useEffect, useMemo, useRef, useState } from 'react';

const fmtIdr = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

const fmtDate = (v, lang = 'id') => {
  if (!v) return lang === 'en' ? 'No data yet' : 'Belum ada data';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return lang === 'en' ? 'No data yet' : 'Belum ada data';
  return d.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

const WISHLIST_KEY = 'playcart_wishlist_v1';
const SETTINGS_KEY = 'playcart_settings_v1';
const DEFAULT_SETTINGS = { lang: 'id', currency: 'IDR' };

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const lang = parsed?.lang === 'en' ? 'en' : 'id';
    const currency = 'IDR';
    return { lang, currency };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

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

function sanitizeFilename(name) {
  const cleaned = String(name || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
    .replace(/[. ]+$/g, '');
  return cleaned || 'playcart-export';
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function exportGamesExcel(games, baseName, lang = 'id') {
  const t = (id, en) => (lang === 'en' ? en : id);
  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const list = games || [];
  const rows = list.map((g, i) => {
    const img = g.header_image || '';
    const link = g.steam_url || (g.appid ? `https://store.steampowered.com/app/${g.appid}` : '');
    const priceNum = Number.isFinite(Number(g.final_price_idr)) ? Number(g.final_price_idr) : null;
    const discount = Number.isFinite(Number(g.discount_percent)) ? Number(g.discount_percent) : 0;
    const name = g.name || '';
    const priceText = priceNum == null ? '-' : `Rp ${priceNum.toLocaleString('id-ID')}`;
    const rowBg = i % 2 === 0 ? '#ffffff' : '#f8fafc';

    return `
      <tr>
        <td rowspan="3" style="border:1px solid #cbd5e1; text-align:center; padding:6px; background:${rowBg}; width:56px; vertical-align:middle; font-weight:700;">${i + 1}</td>
        <td rowspan="3" style="border:1px solid #cbd5e1; text-align:center; padding:6px; background:${rowBg}; width:170px; height:140px; vertical-align:middle;">
          ${img ? `<a href="${esc(img)}"><img src="${esc(img)}" width="150" height="84" style="display:block;margin:0 auto;width:150px;height:84px;object-fit:cover;border:0;" alt="${esc(name)}"/></a>` : `<span style="color:#6b7280;font-size:11px;">${esc(t('Tidak ada foto', 'No image'))}</span>`}
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px; background:${rowBg}; font-weight:700; color:#111827;">${esc(name)}</td>
        <td style="border:1px solid #cbd5e1; text-align:center; padding:8px; background:${rowBg}; color:#059669; font-weight:700;">-${discount}%</td>
        <td style="border:1px solid #cbd5e1; text-align:right; padding:8px; background:${rowBg}; font-weight:700; mso-number-format:'#,##0';">${priceNum == null ? '-' : priceNum}</td>
        <td style="border:1px solid #cbd5e1; text-align:center; padding:8px; background:${rowBg};">${link ? `<a href="${esc(link)}" style="color:#2563eb;text-decoration:underline;font-weight:700;">Steam</a>` : '-'}</td>
      </tr>
      <tr>
        <td style="border:1px solid #cbd5e1; padding:6px 8px; background:${rowBg}; color:#475569; font-size:11px;">${esc(t('Harga tampil', 'Display price'))}</td>
        <td colspan="3" style="border:1px solid #cbd5e1; padding:6px 8px; background:${rowBg}; color:#111827; font-size:11px;">${esc(priceText)}</td>
      </tr>
      <tr>
        <td style="border:1px solid #cbd5e1; padding:6px 8px; background:${rowBg}; color:#475569; font-size:11px;">${esc(t('Link', 'Link'))}</td>
        <td colspan="3" style="border:1px solid #cbd5e1; padding:6px 8px; background:${rowBg}; font-size:11px; word-break:break-all;">${link ? `<a href="${esc(link)}" style="color:#2563eb;text-decoration:underline;">${esc(link)}</a>` : '-'}</td>
      </tr>`;
  });

  const title = esc(baseName || 'PlayCart');
  const html = `<!doctype html><html><head><meta charset="UTF-8">
  <style>
    body { font-family: Arial, Helvetica, sans-serif; background:#ffffff; margin:0; }
    .wrap { padding: 14px; }
    h2 { margin: 0 0 6px 0; font-size: 20px; color:#111827; }
    .meta { margin: 0 0 12px 0; color:#4b5563; font-size:12px; }
    table.report { border-collapse: collapse; width: 100%; table-layout: fixed; }
    th { border:1px solid #94a3b8; background:#111827; color:#ffffff; padding:8px; font-size:12px; text-align:center; }
  </style></head><body>
    <div class="wrap">
      <h2>${title}</h2>
      <p class="meta">${esc(t('Total game', 'Total games'))}: ${list.length}</p>
      <table class="report">
        <colgroup>
          <col style="width:56px"/>
          <col style="width:170px"/>
          <col style="width:280px"/>
          <col style="width:90px"/>
          <col style="width:130px"/>
          <col style="width:120px"/>
        </colgroup>
        <thead>
          <tr>
            <th>No</th>
            <th>${esc(t('Foto', 'Image'))}</th>
            <th>${esc(t('Nama Game', 'Game Name'))}</th>
            <th>${esc(t('Diskon', 'Discount'))}</th>
            <th>${esc(t('Harga (IDR)', 'Price (IDR)'))}</th>
            <th>${esc(t('Link Steam', 'Steam Link'))}</th>
          </tr>
        </thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>
  </body></html>`;
  downloadBlob(html, `${sanitizeFilename(baseName)}.xls`, 'application/vnd.ms-excel;charset=utf-8;');
}

const MODES = [
  { value: 'value', label: { id: 'Value Mode', en: 'Value Mode' } },
  { value: 'max_games', label: { id: 'Maximum Games', en: 'Maximum Games' } },
  { value: 'highest_rated', label: { id: 'Highest Rated', en: 'Highest Rated' } },
  { value: 'genre', label: { id: 'Genre Mode', en: 'Genre Mode' } },
  { value: 'coop', label: { id: 'Co-op Mode', en: 'Co-op Mode' } },
];

const SORTS = [
  { value: 'discount', label: { id: 'Diskon terbesar', en: 'Biggest discount' } },
  { value: 'price', label: { id: 'Harga termurah', en: 'Lowest price' } },
  { value: 'rating', label: { id: 'Rating tertinggi', en: 'Highest rating' } },
];

const STEAM_EVENTS = [
  {
    name: 'Steam Winter Sale 2026',
    start: '2026-12-18',
    end: '2027-01-05',
    note: 'Sumber resmi Steam sale page.',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/clusters/seasonalsales/abee02b9e86b7bfe8b48db81/c4bc9c971cac6f5daf955d52ff687a3a2bb2a5e5/share_image_english.jpg?t=1797545956',
    url: 'https://store.steampowered.com/',
  },
  {
    name: 'Steam Next Fest: June 2027',
    start: '2027-06-14',
    end: '2027-06-21',
    note: 'Tanggal resmi dari Steamworks Upcoming Events.',
    image: null,
    url: 'https://partner.steamgames.com/doc/marketing/upcoming_events',
  },
  {
    name: 'Steam Spring Sale 2027',
    start: null,
    end: null,
    note: 'Tanggal belum diumumkan resmi Steam (cek Steamworks).',
    image: null,
    url: 'https://partner.steamgames.com/doc/marketing/upcoming_events',
  },
  {
    name: 'Steam Summer Sale 2027',
    start: null,
    end: null,
    note: 'Tanggal belum diumumkan resmi Steam (cek Steamworks).',
    image: null,
    url: 'https://partner.steamgames.com/doc/marketing/upcoming_events',
  },
];

function eventStatus(start, end, now = new Date()) {
  if (!start || !end) return 'upcoming';
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T23:59:59`);
  if (now >= s && now <= e) return 'active';
  if (now < s) return 'upcoming';
  return 'ended';
}

function fmtDateOnly(v, lang = 'id') {
  if (!v) return 'TBA';
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function daysUntil(v, now = new Date()) {
  if (!v) return null;
  const d = new Date(`${v}T00:00:00`);
  const ms = d.setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0);
  return Math.round(ms / 86400000);
}

export default function App() {
  const [page, setPage] = useState('home');
  const [lastPage, setLastPage] = useState('home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [budget, setBudget] = useState('360000');
  const [mode, setMode] = useState('value');
  const [genres, setGenres] = useState([]);
  const [genreOptions, setGenreOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [excludeIds, setExcludeIds] = useState([]);
  const [lockedIds, setLockedIds] = useState([]);

  const [deals, setDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [dealsError, setDealsError] = useState('');
  const [dealSort, setDealSort] = useState('discount');
  const [dealGenre, setDealGenre] = useState('');
  const [dealEvent, setDealEvent] = useState('');
  const [dealPage, setDealPage] = useState(1);
  const dealsPerPage = 15;
  const [lastUpdated, setLastUpdated] = useState(null);

  const [wishlist, setWishlist] = useState(() => loadWishlist());
  const [catalog, setCatalog] = useState([]);
  const [pinned, setPinned] = useState([]);
  const [cartIds, setCartIds] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem('playcart_cart_v1') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  });
  const [cartQuery, setCartQuery] = useState('');

  const [favGenres, setFavGenres] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem('playcart_fav_genres_v1') || '[]');
      return Array.isArray(v) && v.length > 0 ? v : ['Action'];
    } catch {
      return ['Action'];
    }
  });
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [recs, setRecs] = useState(null);
  const dealsRowRef = useRef(null);
  const recReqId = useRef(0);
  const [compareIds, setCompareIds] = useState([]);
  const [eventFocus, setEventFocus] = useState('Steam Winter Sale 2026');
  const [settings, setSettings] = useState(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const tr = (id, en) => (settings.lang === 'en' ? en : id);

  const [steamProfile, setSteamProfile] = useState(() => localStorage.getItem('playcart_steam_profile_v1') || '');
  const [steamId, setSteamId] = useState(() => localStorage.getItem('playcart_steam_id_v1') || '');
  const [ownedAppIds, setOwnedAppIds] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem('playcart_owned_appids_v1') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  });
  const [steamLoading, setSteamLoading] = useState(false);
  const [steamError, setSteamError] = useState('');
  const [steamInfo, setSteamInfo] = useState('');

  const [search, setSearch] = useState('');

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
    localStorage.setItem('playcart_cart_v1', JSON.stringify(cartIds));
  }, [cartIds]);

  useEffect(() => {
    localStorage.setItem('playcart_fav_genres_v1', JSON.stringify(favGenres));
  }, [favGenres]);

  useEffect(() => { localStorage.setItem('playcart_steam_profile_v1', steamProfile); }, [steamProfile]);
  useEffect(() => { localStorage.setItem('playcart_steam_id_v1', steamId); }, [steamId]);
  useEffect(() => { localStorage.setItem('playcart_owned_appids_v1', JSON.stringify(ownedAppIds)); }, [ownedAppIds]);
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }, [settings]);

  function updateSetting(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function resetLocalData() {
    const ok = window.confirm(settings.lang === 'en'
      ? 'Reset local data? Wishlist, cart, preferences, Steam sync, and settings will be cleared in this browser.'
      : 'Reset data lokal? Wishlist, cart, preferensi, sinkron Steam, dan pengaturan di browser ini akan dihapus.');
    if (!ok) return;
    for (const k of [WISHLIST_KEY, SETTINGS_KEY, 'playcart_cart_v1', 'playcart_fav_genres_v1', 'playcart_steam_profile_v1', 'playcart_steam_id_v1', 'playcart_owned_appids_v1']) {
      localStorage.removeItem(k);
    }
    setWishlist([]);
    setCartIds([]);
    setFavGenres(['Action']);
    setSteamProfile('');
    setSteamId('');
    setOwnedAppIds([]);
    setSteamInfo('');
    setSteamError('');
    setCompareIds([]);
    setPinned([]);
    setExcludeIds([]);
    setLockedIds([]);
    setSettings({ ...DEFAULT_SETTINGS });
    setSettingsOpen(false);
  }

  useEffect(() => {
    const reqId = ++recReqId.current;
    if (favGenres.length === 0) {
      setRecs({ items: [], message: tr('Pilih minimal satu genre favorit.', 'Select at least one favorite genre.') });
      setRecError('');
      setRecLoading(false);
      return;
    }
    setRecLoading(true);
    setRecError('');
    fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ favoriteGenres: favGenres, limit: 9, excludeAppIds: ownedAppIds }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || tr('Gagal memuat rekomendasi.', 'Failed to load recommendations.'));
        return d;
      })
      .then((d) => { if (reqId === recReqId.current) setRecs(d); })
      .catch((e) => { if (reqId === recReqId.current) setRecError(e.message || tr('Gagal memuat rekomendasi.', 'Failed to load recommendations.')); })
      .finally(() => { if (reqId === recReqId.current) setRecLoading(false); });
  }, [favGenres, ownedAppIds, settings.lang]);

  const saleGames = useMemo(() => [...catalog]
    .filter((g) => g.discount_percent > 0)
    .sort((a, b) => (b.discount_percent - a.discount_percent) || (a.final_price_idr - b.final_price_idr) || ((b.total_reviews || 0) - (a.total_reviews || 0))), [catalog]);
  const activeSaleEvent = STEAM_EVENTS.map((e) => ({ ...e, status: eventStatus(e.start, e.end) })).find((e) => e.status === 'active' && /sale/i.test(e.name)) || null;

  useEffect(() => { setDealPage(1); }, [dealSort, dealGenre, dealEvent, page]);

  useEffect(() => {
    if (page !== 'deals') return;
    if (dealEvent) {
      setDealsLoading(false);
      setDealsError('');
      setDeals(saleGames);
      return;
    }
    let alive = true;
    setDealsLoading(true);
    setDealsError('');
    const q = new URLSearchParams({ sort: dealSort });
    if (dealGenre) q.set('genre', dealGenre);
    fetch(`/api/deals?${q.toString()}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || tr('Gagal memuat deals.', 'Failed to load deals.'));
        return d;
      })
      .then((d) => {
        if (!alive) return;
        setDeals(d.games || []);
        setLastUpdated(d.last_updated ?? null);
      })
      .catch((e) => {
        if (!alive) return;
        setDealsError(e.message || tr('Gagal memuat deals.', 'Failed to load deals.'));
      })
      .finally(() => {
        if (alive) setDealsLoading(false);
      });
    return () => { alive = false; };
  }, [page, dealSort, dealGenre, dealEvent, saleGames, settings.lang]);

  async function onBuild(e) {
    e.preventDefault();
    setLockedIds([]);
    await buildWith({ pinnedIds: pinned, exclude: [], locked: [] });
  }

  async function buildWith({ pinnedIds = pinned, exclude = [], locked = lockedIds } = {}) {
    setError('');
    const num = Number(String(budget).replace(/[^0-9-]/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      setError(tr('Budget harus angka lebih dari 0.', 'Budget must be a number greater than 0.'));
      return;
    }
    if (mode === 'genre' && genres.length === 0) {
      setError(tr('Pilih minimal satu genre.', 'Select at least one genre.'));
      return;
    }
    const mergedExclude = [...new Set([...(exclude || []), ...(ownedAppIds || [])].map((x) => Number(x)).filter(Number.isFinite))];
    setLoading(true);
    try {
      const res = await fetch('/api/builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget: num, mode, genres, pinned: [...new Set([...pinnedIds, ...locked])], exclude: mergedExclude }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr('Terjadi kesalahan.', 'Something went wrong.'));
        return;
      }
      setResult(data);
      setPinned(pinnedIds);
      setExcludeIds(exclude);
      setLockedIds(locked);
    } catch {
      setError(tr('Gagal menghubungi server. Coba lagi.', 'Failed to reach the server. Please try again.'));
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

  function addCartToWishlist() {
    const toAdd = cartItems.filter((g) => !wishlist.some((w) => w.appid === g.appid));
    if (toAdd.length === 0) return;
    setWishlist((prev) => ([
      ...prev,
      ...toAdd.map((g) => ({
        appid: g.appid,
        name: g.name,
        saved_price: g.final_price_idr,
        saved_at: new Date().toISOString(),
      })),
    ]));
  }

  function togglePinned(appid) {
    setPinned((prev) => (prev.includes(appid) ? prev.filter((x) => x !== appid) : [...prev, appid]));
  }

  async function swapGame(appid) {
    if (!result) return;
    const keep = result.items.map((g) => g.appid).filter((id) => id !== appid);
    const nextPinned = pinned.filter((x) => x !== appid);
    const nextExclude = [...new Set([...excludeIds, appid])];
    await buildWith({ pinnedIds: nextPinned, exclude: nextExclude, locked: keep });
  }

  function sendWishlistToBuilder() {
    const ids = wishlist.map((w) => w.appid);
    setPinned(ids);
    setExcludeIds([]);
    setLockedIds([]);
    setPage('builder');
  }

  function toggleFavGenre(g) {
    setFavGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  }

  function toggleCompare(appid) {
    setCompareIds((prev) => {
      if (prev.includes(appid)) return prev.filter((x) => x !== appid);
      if (prev.length >= 4) return prev; // max 4
      return [...prev, appid];
    });
  }

  function toggleCart(appid) {
    setCartIds((prev) => (prev.includes(appid) ? prev.filter((x) => x !== appid) : [...prev, appid]));
  }

  function clearCart() {
    setCartIds([]);
  }

  function askExportFilename(defaultName) {
    const name = window.prompt(tr('Nama file export (tanpa ekstensi):', 'Export file name (without extension):'), defaultName);
    if (name == null) return null;
    return sanitizeFilename(name);
  }

  function exportCart() {
    if (cartItems.length === 0) return;
    const base = askExportFilename(tr('playcart-cart', 'playcart-cart'));
    if (!base) return;
    exportGamesExcel(cartItems, base, settings.lang);
  }

  function exportBuilder() {
    const items = result?.items || [];
    if (items.length === 0) return;
    const base = askExportFilename(tr('playcart-budget-builder', 'playcart-budget-builder'));
    if (!base) return;
    exportGamesExcel(items, base, settings.lang);
  }


  async function onSyncSteam(e) {
    e.preventDefault();
    setSteamError('');
    setSteamInfo('');
    if (!steamProfile.trim()) { setSteamError(tr('Masukkan URL profil / SteamID / vanity.', 'Enter a Steam profile URL / SteamID / vanity.')); return; }
    setSteamLoading(true);
    try {
      const res = await fetch('/api/steam/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: steamProfile.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setSteamError(data.error || tr('Gagal sinkron Steam.', 'Failed to sync Steam.')); return; }
      setSteamId(String(data.steamid || ''));
      setOwnedAppIds(Array.isArray(data.appids) ? data.appids : []);
      const n = Array.isArray(data.appids) ? data.appids.length : 0;
      if (data.private_hint && n === 0) {
        setSteamInfo(tr('Profil/library tampak privat atau kosong. Buka: Steam > Edit Profile > Privacy Settings > My profile: Public, Game details: Public (uncheck "Always keep my total playtime private"). Lalu sync lagi.', 'Profile/library appears private or empty. Go to Steam > Edit Profile > Privacy Settings > My profile: Public, Game details: Public (uncheck "Always keep my total playtime private"). Then sync again.'));
      } else {
        setSteamInfo(tr(`Sinkron berhasil. SteamID ${data.steamid}. Game dimiliki terbaca: ${n}. Rekomendasi akan mengecualikan game ini.`, `Sync successful. SteamID ${data.steamid}. Owned games detected: ${n}. Recommendations will exclude these games.`));
      }
    } catch {
      setSteamError(tr('Gagal menghubungi server. Coba lagi.', 'Failed to reach the server. Please try again.'));
    } finally {
      setSteamLoading(false);
    }
  }

  function clearSteam() {
    setSteamId('');
    setOwnedAppIds([]);
    setSteamInfo('');
    setSteamError('');
  }

  function scrollDeals(dir) {
    const el = dealsRowRef.current;
    if (!el) return;
    const amount = Math.max(280, Math.floor(el.clientWidth * 0.8));
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  }

  const searchQ = search.trim().toLowerCase();
  const searchResults = searchQ
    ? catalog.filter((g) => String(g.name || '').toLowerCase().includes(searchQ)).slice(0, 8)
    : [];

  const cartItems = cartIds.map((id) => catalog.find((g) => g.appid === id)).filter(Boolean);
  const cartTotal = cartItems.reduce((s, g) => s + Number(g.final_price_idr || 0), 0);
  const budgetNumForCart = Number(String(budget).replace(/[^0-9-]/g, ''));
  const cartBudget = Number.isFinite(budgetNumForCart) && budgetNumForCart > 0 ? budgetNumForCart : null;
  const cartRemaining = cartBudget == null ? null : cartBudget - cartTotal;
  const cartCatalog = (cartQuery.trim()
    ? catalog.filter((g) => String(g.name || '').toLowerCase().includes(cartQuery.trim().toLowerCase()))
    : [...catalog].sort((a, b) => (b.discount_percent - a.discount_percent) || (a.final_price_idr - b.final_price_idr))
  ).slice(0, 12);

  const ownedSet = new Set((ownedAppIds || []).map(Number));
  const ownedInCatalog = catalog
    .filter((g) => ownedSet.has(Number(g.appid)))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  const ownedMissingCount = Math.max(0, ownedSet.size - ownedInCatalog.length);

  const trending = saleGames.slice(0, 8);
  const topDeal = trending[0] || catalog[0];

  return (
    <div className="min-h-screen bg-bg text-text md:flex">
      <aside className={`border-b border-border bg-bg transition-[width] duration-300 ease-in-out md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:overflow-hidden md:border-b-0 md:border-r ${sidebarOpen ? 'md:w-72' : 'md:w-20'}`}>
        <div className={`px-4 py-5 ${sidebarOpen ? '' : 'md:px-3'}`}>
          <div className={`flex items-center ${sidebarOpen ? 'justify-between' : 'justify-center'}`}>
            <div className={`flex min-w-0 items-center gap-3 ${sidebarOpen ? '' : 'overflow-hidden'}`}>
              <LogoMark />
              <div className={`whitespace-nowrap transition-all duration-300 ${sidebarOpen ? 'max-w-[220px] overflow-visible opacity-100 translate-x-0' : 'max-w-0 overflow-hidden opacity-0 -translate-x-2'}`}>
                <div
                  className="select-none pr-3 text-[22px] font-black uppercase leading-tight tracking-[0.12em] text-text"
                  style={{ fontStyle: 'oblique 12deg', transform: 'skewX(-10deg) scaleX(1.04)', transformOrigin: 'left center' }}
                >
                  <span className="text-accent">PLAY</span> CART
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? 'Tutup sidebar' : 'Buka sidebar'}
              className={`hidden shrink-0 rounded-md border border-border bg-surface p-1.5 text-muted transition-colors hover:text-text md:inline-flex ${sidebarOpen ? '' : 'md:ml-0'}`}
            >
              <IconMenu open={sidebarOpen} small />
            </button>
          </div>
          <div className={`mt-3 overflow-hidden text-sm text-muted transition-all duration-300 ${sidebarOpen ? 'max-h-10 opacity-100' : 'max-h-0 opacity-0'}`}>
            <span className="whitespace-nowrap">Find Your Games. Fit Your Budget.</span>
          </div>
        </div>
        <nav className={`flex gap-2 overflow-x-auto px-4 pb-4 md:flex-1 md:flex-col md:overflow-visible ${sidebarOpen ? 'md:px-3' : 'md:px-2'}`}>
          <Tab active={page === 'home'} onClick={() => setPage('home')} icon={<IconHome />} collapsed={!sidebarOpen}>Home</Tab>
          <Tab active={page === 'builder'} onClick={() => setPage('builder')} icon={<IconCart />} collapsed={!sidebarOpen}>Budget Builder</Tab>
          <Tab active={page === 'deals'} onClick={() => setPage('deals')} icon={<IconTag />} collapsed={!sidebarOpen}>Deals</Tab>
          <Tab active={page === 'events'} onClick={() => setPage('events')} icon={<IconCalendar />} collapsed={!sidebarOpen}>Event</Tab>
          <Tab active={page === 'wishlist'} onClick={() => setPage('wishlist')} icon={<IconHeart />} collapsed={!sidebarOpen}>Wishlist ({wishlist.length})</Tab>
          <Tab active={page === 'compare'} onClick={() => setPage('compare')} icon={<IconCompare />} collapsed={!sidebarOpen}>Compare ({compareIds.length})</Tab>
          <Tab active={page === 'library'} onClick={() => setPage('library')} icon={<IconUser />} collapsed={!sidebarOpen}>My Library</Tab>
        </nav>
        <div className={`hidden overflow-hidden px-5 py-4 text-sm text-muted transition-all duration-300 md:block ${sidebarOpen ? 'max-h-16 opacity-100' : 'max-h-0 opacity-0 py-0'}`}>
          <span className="whitespace-nowrap">Steam Indonesia · IDR</span>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-6 md:px-8">
        <div className="sticky top-0 z-30 -mx-4 mb-6 flex flex-col gap-3 border-b border-border bg-bg/95 px-4 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between md:-mx-8 md:px-8">
          <div className="relative w-full sm:max-w-md">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 pl-9 text-sm text-text outline-none placeholder:text-muted focus:border-accent"
              placeholder={tr('Cari game...', 'Search games...')}
              aria-label={tr('Cari game', 'Search games')}
            />
            <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {searchQ && (
              <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-muted">{tr('Game tidak ditemukan.', 'No games found.')}</div>
                ) : (
                  searchResults.map((g) => (
                    <button
                      key={g.appid}
                      type="button"
                      onClick={() => { setCompareIds((prev) => prev.includes(g.appid) ? prev : prev.length >= 4 ? prev : [...prev, g.appid]); setPage('compare'); setSearch(''); }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-bg"
                    >
                      <span className="truncate text-text">{g.name}</span>
                      <span className="shrink-0 text-xs text-muted">{fmtIdr(g.final_price_idr)}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="relative flex items-center gap-3">
            <div className="hidden text-xs text-muted sm:block">Steam Indonesia · {settings.currency}</div>
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label={settings.lang === 'en' ? 'Settings' : 'Pengaturan'}
              aria-expanded={settingsOpen}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${settingsOpen ? 'border-accent bg-accent text-[#171A21]' : 'border-border bg-surface text-muted hover:text-text'}`}
            >
              <span className={settingsOpen ? 'text-[#171A21]' : 'text-muted'}><IconGear /></span>
              <span className="hidden sm:inline">{settings.lang === 'en' ? 'Settings' : 'Pengaturan'}</span>
            </button>
            <button type="button" onClick={() => { setLastPage(page === 'cart' ? lastPage : page); setPage('cart'); }} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${page === 'cart' ? 'border-accent bg-accent text-[#171A21]' : 'border-accent/60 bg-surface text-accent hover:bg-accent/10'}`}>
              <span className={page === 'cart' ? 'text-[#171A21]' : 'text-accent'}><IconCart /></span>
              <span>Cart</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${page === 'cart' ? 'bg-[#171A21]/15 text-[#171A21]' : 'bg-accent/15 text-accent'}`}>{cartItems.length}</span>
            </button>

            {settingsOpen && (
              <div className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-4 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-text">{settings.lang === 'en' ? 'Settings' : 'Pengaturan'}</div>
                    <div className="mt-1 text-xs text-muted">{settings.lang === 'en' ? 'Preferences are saved in this browser.' : 'Preferensi disimpan di browser ini.'}</div>
                  </div>
                  <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-md border border-border px-2 py-1 text-xs text-muted hover:text-text">
                    {settings.lang === 'en' ? 'Close' : 'Tutup'}
                  </button>
                </div>

                <div className="mt-4 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted">{settings.lang === 'en' ? 'Language' : 'Bahasa'}</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateSetting('lang', 'id')}
                        className={`rounded-lg border px-3 py-2 text-sm ${settings.lang === 'id' ? 'border-accent bg-accent/10 text-accent' : 'border-border bg-bg text-muted hover:text-text'}`}
                      >
                        Indonesia
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSetting('lang', 'en')}
                        className={`rounded-lg border px-3 py-2 text-sm ${settings.lang === 'en' ? 'border-accent bg-accent/10 text-accent' : 'border-border bg-bg text-muted hover:text-text'}`}
                      >
                        English
                      </button>
                    </div>
                    <div className="mt-1.5 text-[11px] text-muted">
                      {settings.lang === 'en' ? 'Language preference is saved (UI translation in progress).' : 'Preferensi bahasa disimpan (terjemahan UI bertahap).'}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted">{settings.lang === 'en' ? 'Currency' : 'Mata uang'}</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateSetting('currency', 'IDR')}
                        className={`rounded-lg border px-3 py-2 text-sm ${settings.currency === 'IDR' ? 'border-accent bg-accent/10 text-accent' : 'border-border bg-bg text-muted hover:text-text'}`}
                      >
                        IDR (Rp)
                      </button>
                      <button
                        type="button"
                        disabled
                        className="cursor-not-allowed rounded-lg border border-border bg-bg/50 px-3 py-2 text-sm text-muted/60"
                        title={settings.lang === 'en' ? 'Other regions are still in development' : 'Untuk region lain masih dalam tahap pengembangan'}
                      >
                        USD
                      </button>
                    </div>
                    <div className="mt-1.5 text-[11px] text-muted">
                      {settings.lang === 'en' ? 'For other regions, this is still in development.' : 'Untuk region lain masih dalam tahap pengembangan.'}
                    </div>
                  </div>

                  <div className="border-t border-border pt-4">
                    <label className="mb-1.5 block text-xs font-medium text-muted">{settings.lang === 'en' ? 'Local data' : 'Data lokal'}</label>
                    <button
                      type="button"
                      onClick={resetLocalData}
                      className="w-full rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200 hover:bg-red-500/15"
                    >
                      {settings.lang === 'en' ? 'Reset local data' : 'Reset data lokal'}
                    </button>
                    <div className="mt-1.5 text-[11px] text-muted">
                      {settings.lang === 'en' ? 'Clears wishlist, cart, preferences, and Steam sync on this browser.' : 'Menghapus wishlist, cart, preferensi, dan sinkron Steam di browser ini.'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {page === 'home' ? (
          <section className="space-y-6">
            {topDeal && (
              <div className="relative overflow-hidden rounded-2xl border border-border bg-surface">
                <img src={topDeal.header_image} alt={topDeal.name} className="h-72 w-full object-cover md:h-[380px]" />
                <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/75 to-transparent" />
                <div className="absolute inset-0 flex items-end p-6 md:p-8">
                  <div className="max-w-xl">
                    <div className="mb-2 inline-flex rounded bg-accent px-2 py-1 text-xs font-bold text-[#171A21]">{tr('DEAL UNGGULAN', 'TRENDING DEAL')}</div>
                    <h1 className="text-3xl font-bold text-text md:text-5xl">{topDeal.name}</h1>
                    <p className="mt-2 text-sm text-muted md:text-base">{(topDeal.genres || []).slice(0, 3).join(' · ')} · {tr('Rating', 'Rating')} {ratingPct(topDeal)}%</p>
                    <div className="mt-4 flex items-center gap-3">
                      {topDeal.discount_percent > 0 && <span className="text-sm text-muted line-through">{fmtIdr(topDeal.price_idr)}</span>}
                      <span className="text-2xl font-bold text-accent">{fmtIdr(topDeal.final_price_idr)}</span>
                      {topDeal.discount_percent > 0 && <span className="rounded bg-accent px-2 py-1 text-sm font-bold text-[#171A21]">-{topDeal.discount_percent}%</span>}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button type="button" onClick={() => setPage('builder')} className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-[#171A21] hover:brightness-110">Build My Cart</button>
                      <button type="button" onClick={() => setPage('deals')} className="rounded-lg border border-border bg-bg/70 px-4 py-2.5 text-sm text-text hover:border-muted">{tr('Lihat Deals', 'View Deals')}</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSaleEvent && (
              <button type="button" onClick={() => { setEventFocus(activeSaleEvent.name); setPage('events'); }} className="flex w-full items-center justify-between gap-4 rounded-xl border border-accent/40 bg-accent/10 p-4 text-left hover:bg-accent/15">
                <div className="flex items-center gap-4">
                  {activeSaleEvent.image && <img src={activeSaleEvent.image} alt={activeSaleEvent.name} className="hidden h-16 w-28 rounded-lg object-cover sm:block" loading="lazy" />}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-accent">{tr('Event sedang berlangsung', 'Event is live')}</div>
                    <div className="mt-1 text-lg font-semibold text-text">{activeSaleEvent.name}</div>
                    <div className="mt-1 text-sm text-muted">{tr('Lihat semua game diskon event ini.', 'See all discounted games in this event.')}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-[#171A21]">{tr('Lihat event', 'View event')}</span>
              </button>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={tr('Game diskon', 'Discounted games')} value={String(catalog.filter((g) => g.discount_percent > 0).length)} />
              <Stat label={tr('Katalog berbayar', 'Paid catalog')} value={String(catalog.length)} />
              <Stat label={tr('Update harga', 'Price updated')} value={fmtDate(lastUpdated, settings.lang)} />
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-text">{tr('Ringkasan Diskon', 'Deals Overview')}</h2>
                  <p className="mt-1 text-sm text-muted">{tr('Diskon terbesar saat ini.', 'Top discounts right now.')}</p>
                </div>
                <button type="button" onClick={() => setPage('deals')} className="text-sm text-muted underline decoration-border hover:text-text">{tr('Lihat semua', 'See all')}</button>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button type="button" onClick={() => scrollDeals(-1)} aria-label={tr('Geser kiri', 'Scroll left')} className="shrink-0 self-center rounded-full border border-border bg-bg p-3 text-muted hover:text-text">‹</button>
                <div ref={dealsRowRef} className="no-scrollbar -mx-1 flex min-w-0 flex-1 gap-4 overflow-x-auto scroll-smooth px-1 pb-1 snap-x snap-mandatory">
                  {trending.map((g) => (
                    <div key={g.appid} className="w-64 shrink-0 snap-start sm:w-72">
                      <GameCard game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} lang={settings.lang} />
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => scrollDeals(1)} aria-label={tr('Geser kanan', 'Scroll right')} className="shrink-0 self-center rounded-full border border-border bg-bg p-3 text-muted hover:text-text">›</button>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="text-xl font-semibold text-text">{tr('Rekomendasi Game', 'Game Recommendations')}</h2>
              <p className="mt-1 text-sm text-muted">{tr('Pilih genre favorit. Aku carikan 9 game diskon dengan harga paling murah dari genre itu (game yang sudah dimiliki dikecualikan).', 'Pick your favorite genres. I\'ll find 9 discounted games with the lowest prices in those genres (owned games excluded).')}</p>
              <div className="mt-4">
                <div className="mb-2 text-sm text-muted">{tr('Genre favorit', 'Favorite genres')}</div>
                <div className="flex flex-wrap gap-2">
                  {genreOptions.map((g) => {
                    const active = favGenres.includes(g);
                    return (
                      <button type="button" key={g} onClick={() => toggleFavGenre(g)} className={`rounded-full border px-3 py-1 text-sm ${active ? 'border-accent bg-accent text-[#171A21]' : 'border-border bg-bg text-muted hover:text-text'}`}>
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
              {recError && <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{recError}</div>}
              {recLoading && <div className="mt-4 text-sm text-muted">{tr('Memuat rekomendasi...', 'Loading recommendations...')}</div>}
              {recs && (
                <div className="mt-5">
                  {recs.items.length === 0 ? (
                    <div className="rounded-xl border border-border bg-bg px-5 py-8 text-center text-muted">{recs.message || tr('Tidak ada rekomendasi.', 'No recommendations.')}</div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {recs.items.map((g) => (
                        <div key={g.appid} className="space-y-2">
                          <GameCard game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} lang={settings.lang} />
                          <div className="rounded-lg border border-border bg-bg px-3 py-2 text-xs text-muted"><span className="text-text">{tr('Alasan:', 'Reason:')}</span> {g.reason}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        ) : page === 'builder' ? (
          <>
            <section className="rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h1 className="text-2xl font-semibold text-text">Budget Builder</h1>
                  <p className="mt-1 text-sm text-muted">
                    {tr('Masukkan budget. Aku carikan kombinasi game Steam paling optimal sesuai mode.', "Enter your budget. I'll find the most optimal Steam game combo for your selected mode.")}
                  </p>
                </div>
                {result?.items?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={exportBuilder} className="rounded-lg border border-accent/60 bg-surface px-3 py-2 text-sm text-accent hover:bg-accent/10">
                      {tr('Export Excel', 'Export Excel')}
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={onBuild} className="mt-5 grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
                <label>
                  <span className="mb-1 block text-sm text-muted">{tr('Budget (IDR)','Budget (IDR)')}</span>
                  <input
                    inputMode="numeric"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent"
                    placeholder={tr('contoh: 360000','e.g. 360000')}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-sm text-muted">{tr('Mode','Mode')}</span>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent"
                  >
                    {MODES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label[settings.lang]}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-[#171A21] hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? tr('Menghitung...','Calculating...') : 'Build My Cart'}
                </button>
              </form>

              {mode === 'genre' && (
                <div className="mt-4">
                  <div className="mb-2 text-sm text-muted">{tr('Pilih genre','Select genres')}</div>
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
                      <span className="text-sm text-muted">{tr('Genre muncul setelah katalog dimuat.','Genres appear after the catalog loads.')}</span>
                    )}
                  </div>
                </div>
              )}

              {(pinned.length > 0 || excludeIds.length > 0 || ownedAppIds.length > 0) && (
                <div className="mt-4 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted">
                  {pinned.length > 0 && <>{tr('Wishlist dipin:','Pinned wishlist:')} <span className="text-text">{pinned.length} {tr('game','games')}</span></>}
                  {pinned.length > 0 && (excludeIds.length > 0 || ownedAppIds.length > 0) && <span className="mx-2">·</span>}
                  {excludeIds.length > 0 && <>{tr('Dikecualikan:','Excluded:')} <span className="text-text">{excludeIds.length} {tr('game','games')}</span></>}
                  {excludeIds.length > 0 && ownedAppIds.length > 0 && <span className="mx-2">·</span>}
                  {ownedAppIds.length > 0 && <>{tr('Library Steam dikecualikan:','Steam library excluded:')} <span className="text-text">{ownedAppIds.length} {tr('game','games')}</span></>}
                  {pinned.length > 0 && <button type="button" onClick={() => setPinned([])} className="ml-3 underline decoration-border hover:text-text">{tr('lepas pin','unpin')}</button>}
                  {excludeIds.length > 0 && <button type="button" onClick={() => { setExcludeIds([]); setLockedIds([]); if (result) void buildWith({ pinnedIds: pinned, exclude: [], locked: [] }); }} className="ml-3 underline decoration-border hover:text-text">{tr('reset pengecualian','reset exclusions')}</button>}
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
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label={tr('Game masuk budget','Games in budget')} value={String(result.items.length)} accent />
                  <Stat label="Total" value={fmtIdr(result.total)} />
                  <Stat label={tr('Sisa budget','Remaining budget')} value={fmtIdr(result.remaining)} />
                  <Stat label={tr('Terpakai','Used')} value={`${Number(result.percent_used).toFixed(2)}%`} />
                </div>

                {result.items.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                    {result.message || tr('Tidak ada game yang muat dengan budget ini.','No games fit this budget.')}
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {result.items.map((g) => (
                      <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} onSwap={swapGame} swapping={loading} lang={settings.lang} />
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
                <p className="mt-1 text-sm text-muted">{tr('Game diskon Steam (IDR). Update harga terakhir:', 'Discounted Steam games (IDR). Last price update:')} {fmtDate(lastUpdated, settings.lang)}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label>
                  <span className="mb-1 block text-sm text-muted">{tr('Urutkan','Sort')}</span>
                  <select value={dealSort} onChange={(e) => setDealSort(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent">
                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label[settings.lang]}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-sm text-muted">{tr('Filter genre','Genre filter')}</span>
                  <select value={dealGenre} onChange={(e) => setDealGenre(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent">
                    <option value="">{tr('Semua genre','All genres')}</option>
                    {genreOptions.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-sm text-muted">{tr('Event','Event')}</span>
                  <select value={dealEvent} onChange={(e) => setDealEvent(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent">
                    <option value="">{tr('Semua diskon','All discounts')}</option>
                    {activeSaleEvent && <option value={activeSaleEvent.name}>{activeSaleEvent.name} ({tr('semua diskon','all discounts')})</option>}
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
              <div className="mt-6 text-sm text-muted">{tr('Memuat deals...','Loading deals...')}</div>
            ) : deals.length === 0 ? (
              <div className="mt-6 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                {tr('Tidak ada game diskon untuk filter ini.','No discounted games for this filter.')}
              </div>
            ) : (() => {
              const totalDealPages = Math.max(1, Math.ceil(deals.length / dealsPerPage));
              const safeDealPage = Math.min(dealPage, totalDealPages);
              const start = (safeDealPage - 1) * dealsPerPage;
              const pageDeals = deals.slice(start, start + dealsPerPage);
              const pageItems = (() => {
                if (totalDealPages <= 7) return Array.from({ length: totalDealPages }, (_, i) => i + 1);
                const items = [];
                const left = Math.max(2, safeDealPage - 2);
                const right = Math.min(totalDealPages - 1, safeDealPage + 2);
                items.push(1);
                if (left > 2) items.push('...');
                for (let p = left; p <= right; p++) items.push(p);
                if (right < totalDealPages - 1) items.push('...');
                items.push(totalDealPages);
                return items;
              })();
              return (
                <>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {pageDeals.map((g) => <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} lang={settings.lang} />)}
                  </div>
                  <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 sm:flex-row">
                    <div className="text-sm text-muted">
                      {tr('Menampilkan', 'Showing')} {start + 1}-{start + pageDeals.length} {tr('dari', 'of')} {deals.length} {tr('game', 'games')}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button type="button" onClick={() => setDealPage((p) => Math.max(1, p - 1))} disabled={safeDealPage === 1} aria-label={tr('Halaman sebelumnya', 'Previous page')} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-50">
                        &lt;
                      </button>
                      {pageItems.map((item, idx) => item === '...' ? (
                        <span key={`dots-${idx}`} className="px-1 text-sm text-muted">...</span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setDealPage(item)}
                          aria-current={item === safeDealPage ? 'page' : undefined}
                          className={`min-w-[38px] rounded-lg border px-3 py-2 text-sm ${item === safeDealPage ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-border bg-bg text-muted hover:text-text'}`}
                        >
                          {item}
                        </button>
                      ))}
                      <button type="button" onClick={() => setDealPage((p) => Math.min(totalDealPages, p + 1))} disabled={safeDealPage === totalDealPages} aria-label={tr('Halaman berikutnya', 'Next page')} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-50">
                        &gt;
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </section>
        ) : page === 'wishlist' ? (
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
        ) : page === 'events' ? (
          <EventsPage saleGames={saleGames} eventFocus={eventFocus} onToggleWish={toggleWishlist} isWished={isWished} onToggleCompare={toggleCompare} compareIds={compareIds} onToggleCart={toggleCart} cartIds={cartIds} onSeeAllDeals={(name) => { setDealEvent(name); setDealSort('discount'); setPage('deals'); }} />
        ) : page === 'compare' ? (
          <ComparePage catalog={catalog} compareIds={compareIds} onToggleCompare={toggleCompare} onClear={() => setCompareIds([])} />
        ) : page === 'cart' ? (
          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <button type="button" onClick={() => setPage(lastPage || 'home')} className="mb-3 text-sm text-muted underline decoration-border hover:text-text">← {tr('Kembali','Back')}</button>
                <h1 className="text-2xl font-semibold text-accent">Cart</h1>
                <p className="mt-1 text-sm text-muted">{tr('Racik game pilihanmu sendiri. Cart ini tersimpan di browser.','Build your own game picks. This cart is saved in your browser.')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={exportCart} disabled={cartItems.length === 0} className="rounded-lg border border-accent/60 bg-surface px-3 py-2 text-sm text-accent hover:bg-accent/10 disabled:opacity-60">
                  {tr('Export Excel', 'Export Excel')}
                </button>
                <button type="button" onClick={addCartToWishlist} disabled={cartItems.length === 0} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#171A21] hover:brightness-110 disabled:opacity-60">
                  {tr('Masukkan semua ke Wishlist', 'Add all to Wishlist')}
                </button>
                {cartItems.length > 0 && (
                  <button type="button" onClick={clearCart} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted hover:text-text">{tr('Kosongkan cart','Clear cart')}</button>
                )}
              </div>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Stat label="Game di cart" value={String(cartItems.length)} accent />
              <Stat label="Total cart" value={fmtIdr(cartTotal)} />
            </div>

            {cartItems.length === 0 ? (
              <div className="mt-6 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
                Cart kosong. Tambahkan game dari Builder, Deals, atau Rekomendasi pakai tombol <span className="text-text">+ Cart</span>.
              </div>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cartItems.map((g) => (
                  <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section>
            <h1 className="text-2xl font-semibold text-text">My Library (opsional)</h1>
            <p className="mt-1 text-sm text-muted">Sinkron library Steam untuk mengecualikan game yang sudah dimiliki dari Rekomendasi. Tanpa login. Semua fitur lain tetap jalan tanpa ini.</p>

            <form onSubmit={onSyncSteam} className="mt-5 rounded-xl border border-border bg-surface p-5">
              <label className="block">
                <span className="mb-1 block text-sm text-muted">URL profil / SteamID / vanity</span>
                <input value={steamProfile} onChange={(e) => setSteamProfile(e.target.value)} className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-text outline-none focus:border-accent" placeholder="contoh: https://steamcommunity.com/id/namamu atau 7656..." />
              </label>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="submit" disabled={steamLoading} className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-[#171A21] hover:brightness-110 disabled:opacity-60">
                  {steamLoading ? 'Sinkron...' : 'Sync Library'}
                </button>
                {(steamId || ownedAppIds.length > 0) && (
                  <button type="button" onClick={clearSteam} className="rounded-lg border border-border bg-bg px-4 py-2.5 text-sm text-muted hover:text-text">Putuskan / hapus data lokal</button>
                )}
              </div>
              {steamError && <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{steamError}</div>}
              {steamInfo && <div className="mt-4 rounded-lg border border-border bg-bg px-4 py-3 text-sm text-muted">{steamInfo}</div>}
            </form>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Stat label="SteamID" value={steamId || 'Belum tersambung'} />
              <Stat label="Game dimiliki (Steam)" value={String(ownedAppIds.length)} accent />
              <Stat label="Cocok di katalog PlayCart" value={String(ownedInCatalog.length)} />
            </div>

            <div className="mt-4 rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-text">Game yang sudah dimiliki</h2>
                  <p className="mt-1 text-sm text-muted">
                    Game ini otomatis dikecualikan dari Rekomendasi.
                    {ownedMissingCount > 0 ? ` ${ownedMissingCount} game lain dimiliki di Steam tapi tidak ada di katalog PlayCart.` : ''}
                  </p>
                </div>
              </div>

              {ownedAppIds.length === 0 ? (
                <div className="mt-5 rounded-xl border border-border bg-bg px-5 py-8 text-center text-muted">
                  Belum ada data library. Sync profil Steam untuk menampilkan game yang dimiliki.
                </div>
              ) : ownedInCatalog.length === 0 ? (
                <div className="mt-5 rounded-xl border border-border bg-bg px-5 py-8 text-center text-muted">
                  {ownedAppIds.length} game terbaca dari Steam, tapi belum ada yang cocok dengan katalog PlayCart saat ini.
                </div>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {ownedInCatalog.map((g) => (
                    <div key={g.appid} className="space-y-2">
                      <GameCard game={g} wished={isWished(g.appid)} onToggleWish={toggleWishlist} compared={compareIds.includes(g.appid)} onToggleCompare={toggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={toggleCart} />
                      <div className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent">Dimiliki di Steam · dikecualikan dari Rekomendasi</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 text-xs text-muted">
                Butuh profil &amp; Game details publik. Steam API key disimpan di backend (env), tidak pernah dikirim ke frontend.
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function Tab({ active, onClick, icon, children, collapsed }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? String(children) : undefined}
      className={`flex shrink-0 items-center gap-3 overflow-hidden rounded-lg px-3 py-3 text-left text-base font-medium transition-all duration-300 md:w-full ${collapsed ? 'md:justify-center md:px-0' : ''} ${
        active ? 'bg-accent text-[#171A21]' : 'border border-border bg-surface text-muted hover:text-text md:border-transparent md:bg-transparent'
      }`}
    >
      <span className={active ? 'text-[#171A21]' : 'text-muted'}>{icon}</span>
      <span className={`whitespace-nowrap transition-all duration-300 ${collapsed ? 'max-w-0 opacity-0 md:hidden' : 'max-w-[180px] opacity-100'}`}>{children}</span>
    </button>
  );
}

function LogoMark() {
  return (
    <img
      src="/Logo.png"
      alt="Play Cart logo"
      width="32"
      height="32"
      className="h-8 w-8 shrink-0 rounded-md object-contain"
      loading="eager"
      decoding="async"
    />
  );
}

function IconBase({ children }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">{children}</svg>;
}
function IconCart() {
  return <IconBase><path d="M7 7.5h11l-1 7.5H9.2L7 7.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M7 7.5 6.2 5H4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="10" cy="18" r="1.1" fill="currentColor" /><circle cx="16" cy="18" r="1.1" fill="currentColor" /></IconBase>;
}
function IconTag() {
  return <IconBase><path d="M3 7.5 7.5 3H13l8 8-7 7-8-8V7.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="8.8" cy="7.8" r="1" fill="currentColor" /></IconBase>;
}
function IconHeart() {
  return <IconBase><path d="M12 19s-7-4.2-7-9.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7 2.4c0 5-7 9.2-7 9.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></IconBase>;
}
function IconSpark() {
  return <IconBase><path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="m18 15 .9 2.1 2.1.9-2.1.9L18 21l-.9-2.1-2.1-.9 2.1-.9.9-2.1Z" fill="currentColor" /></IconBase>;
}
function IconCompare() {
  return <IconBase><path d="M7 5v14M17 5v14M4 8h6M14 16h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="7" cy="8" r="1.5" fill="currentColor" /><circle cx="17" cy="16" r="1.5" fill="currentColor" /></IconBase>;
}
function IconHome() {
  return <IconBase><path d="M4 10.5 12 4l8 6.5V20h-5v-4.5h-6V20H4v-9.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></IconBase>;
}
function IconUser() {
  return <IconBase><path d="M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" stroke="currentColor" strokeWidth="1.6" /><path d="M5 19.5c0-3 3-5 7-5s7 2 7 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></IconBase>;
}
function IconCalendar() {
  return <IconBase><rect x="3.5" y="5" width="17" height="15.5" rx="2" stroke="currentColor" strokeWidth="1.6" /><path d="M8 3.5V7M16 3.5V7M3.5 9.5h17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></IconBase>;
}
function IconMenu({ open, small }) {
  const size = small ? 16 : 20;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">{open ? <path d="M15 6 9 12l6 6M5 6v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M9 6l6 6-6 6M19 6v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}</svg>;
}
function IconGear() {
  return <IconBase><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" stroke="currentColor" strokeWidth="1.6" /><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-1.7-3-2.3.8a7 7 0 0 0-1.7-1l-.3-2.4h-3.4l-.3 2.4a7 7 0 0 0-1.7 1l-2.3-.8-1.7 3 2 1.5a7 7 0 0 0 0 2l-2 1.5 1.7 3 2.3-.8c.5.4 1.1.8 1.7 1l.3 2.4h3.4l.3-2.4c.6-.2 1.2-.6 1.7-1l2.3.8 1.7-3-2-1.5c.1-.3.1-.7.1-1Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></IconBase>;
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-4">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${accent ? 'text-accent' : 'text-text'}`}>{value}</div>
    </div>
  );
}

function GameCard({ game: g, wished, onToggleWish, compared, onToggleCompare, inCart, onToggleCart, onSwap, swapping }) {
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
          <div className="flex flex-wrap items-center gap-3">
            {onToggleWish && (
              <button type="button" onClick={() => onToggleWish(g)} className="underline decoration-border hover:text-text">
                {wished ? 'Tersimpan' : 'Wishlist'}
              </button>
            )}
            {onToggleCompare && (
              <button type="button" onClick={() => onToggleCompare(g.appid)} className="underline decoration-border hover:text-text">
                {compared ? 'Di Compare' : 'Compare'}
              </button>
            )}
            {onToggleCart && (
              <button type="button" onClick={() => onToggleCart(g.appid)} className={`underline decoration-border hover:text-text ${inCart ? 'text-accent' : ''}`}>
                {inCart ? 'Di Cart' : '+ Cart'}
              </button>
            )}
            {onSwap && (
              <button type="button" onClick={() => onSwap(g.appid)} disabled={swapping} className="underline decoration-border hover:text-text disabled:opacity-60">
                Ganti game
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

function EventsPage({ saleGames, eventFocus, onToggleWish, isWished, onToggleCompare, compareIds, onToggleCart, cartIds, onSeeAllDeals }) {
  const now = new Date();
  const items = STEAM_EVENTS.map((e) => ({ ...e, status: eventStatus(e.start, e.end, now) }))
    .filter((e) => e.status !== 'ended')
    .sort((a, b) => {
      const ta = a.start ? new Date(`${a.start}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.start ? new Date(`${b.start}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  const active = items.filter((e) => e.status === 'active');
  const upcoming = items.filter((e) => e.status === 'upcoming');
  const focus = active.find((e) => e.name === eventFocus) || active[0] || null;
  const showSaleGames = Boolean(focus && /winter sale/i.test(focus.name));
  const specialDeals = (() => {
    const greats = saleGames.filter((g) => g.discount_percent >= 50 && (g.total_reviews || 0) >= 500 && ratingPct(g) >= 80);
    const picked = greats.length >= 6 ? greats : saleGames.filter((g) => g.discount_percent >= 50);
    return (picked.length > 0 ? picked : saleGames).slice(0, 12);
  })();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Event Steam</h1>
        <p className="mt-1 text-sm text-muted">Jadwal sale & event Steam yang sedang berjalan dan yang akan datang.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Stat label="Sedang berjalan" value={String(active.length)} accent />
        <Stat label="Akan datang" value={String(upcoming.length)} />
      </div>

      {active.length > 0 && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-xl font-semibold text-text">Sedang berlangsung</h2>
          <div className="mt-4 space-y-3">
            {active.map((e) => <EventCard key={`${e.name}-${e.start}`} event={e} />)}
          </div>
        </div>
      )}

      {showSaleGames && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-accent">Especially deep discounts</div>
              <h2 className="mt-1 text-xl font-semibold text-text">All-Time Greats · {focus.name}</h2>
            </div>
            <button type="button" onClick={() => onSeeAllDeals(focus.name)} className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted hover:text-text">Lihat semua game diskon event</button>
          </div>
          {specialDeals.length === 0 ? (
            <div className="mt-4 rounded-lg border border-border bg-bg px-4 py-6 text-center text-sm text-muted">Belum ada game diskon di katalog.</div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {specialDeals.map((g) => <GameCard key={g.appid} game={g} wished={isWished(g.appid)} onToggleWish={onToggleWish} compared={compareIds.includes(g.appid)} onToggleCompare={onToggleCompare} inCart={cartIds.includes(g.appid)} onToggleCart={onToggleCart} />)}
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-xl font-semibold text-text">Akan datang</h2>
        {upcoming.length === 0 ? (
          <div className="mt-4 rounded-lg border border-border bg-bg px-4 py-6 text-center text-sm text-muted">Belum ada event berikutnya di daftar.</div>
        ) : (
          <div className="mt-4 space-y-3">
            {upcoming.map((e) => <EventCard key={`${e.name}-${e.start}`} event={e} />)}
          </div>
        )}
        <a href="https://steamdb.info/sales/history/" target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm text-muted underline decoration-border hover:text-text">Lihat riwayat & kalender lengkap di SteamDB</a>
      </div>
    </section>
  );
}

function EventCard({ event: e }) {
  const active = e.status === 'active';
  const days = daysUntil(e.start);
  let countdown = '';
  if (active) countdown = 'Sedang berjalan';
  else if (days === 0) countdown = 'Mulai hari ini';
  else if (days === 1) countdown = 'Mulai besok';
  else if (days > 1) countdown = `Mulai ${days} hari lagi`;
  else if (days == null) countdown = 'Tanggal TBA';

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-bg">
      {e.image && (
        <a href={e.url || e.image} target="_blank" rel="noreferrer">
          <img src={e.image} alt={e.name} className="h-44 w-full object-cover" loading="lazy" />
        </a>
      )}
      <div className="px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-text">{e.name}</h3>
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${active ? 'bg-accent text-[#171A21]' : 'border border-border bg-surface text-muted'}`}>
                {active ? 'Live' : 'Upcoming'}
              </span>
            </div>
            <div className="mt-1 text-sm text-muted">{fmtDateOnly(e.start)} – {fmtDateOnly(e.end)}</div>
            {e.note && <div className="mt-1 text-xs text-muted">{e.note}</div>}
            {e.url && <a href={e.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-muted underline decoration-border hover:text-text">Sumber Steam</a>}
          </div>
          <div className={`text-sm font-medium ${active ? 'text-accent' : 'text-text'}`}>{countdown}</div>
        </div>
      </div>
    </div>
  );
}

function ComparePage({ catalog, compareIds, onToggleCompare, onClear }) {
  const games = compareIds.map((id) => catalog.find((g) => g.appid === id)).filter(Boolean);
  const lowestNowIds = new Set(
    games
      .filter((g) => g.lowest_final_price_idr != null && Number(g.final_price_idr) <= Number(g.lowest_final_price_idr))
      .map((g) => g.appid)
  );
  const cheapestCurrent = games.length > 0 ? Math.min(...games.map((g) => Number(g.final_price_idr))) : null;

  const rows = [
    {
      label: 'Harga diskon sekarang',
      render: (g) => (
        <div>
          <div className={`font-semibold ${Number(g.final_price_idr) === cheapestCurrent ? 'text-accent' : 'text-text'}`}>
            {fmtIdr(g.final_price_idr)}
          </div>
          {Number(g.final_price_idr) === cheapestCurrent && <div className="mt-1 text-xs text-accent">Termurah di perbandingan ini</div>}
        </div>
      ),
    },
    {
      label: 'Harga diskon terendah',
      render: (g) => g.lowest_final_price_idr != null ? fmtIdr(g.lowest_final_price_idr) : 'Belum ada data riwayat',
    },
    {
      label: 'Status',
      render: (g) => {
        if (g.lowest_final_price_idr == null) return <span className="text-muted">Belum ada data riwayat</span>;
        if (lowestNowIds.has(g.appid)) return <span className="font-medium text-accent">Sedang di harga terendah</span>;
        const diff = Number(g.final_price_idr) - Number(g.lowest_final_price_idr);
        return <span className="text-muted">Naik {fmtIdr(diff)} dari terendah</span>;
      },
    },
    { label: 'Diskon sekarang', render: (g) => g.discount_percent ? `-${g.discount_percent}%` : '0%' },
    { label: 'Harga normal', render: (g) => g.price_idr != null ? fmtIdr(g.price_idr) : 'Tidak tersedia' },
  ];

  return (
    <section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text">Compare</h1>
          <p className="mt-1 text-sm text-muted">Bandingkan harga diskon sekarang vs harga diskon terendah untuk 2–4 game pilihan.</p>
        </div>
        {games.length > 0 && <button type="button" onClick={onClear} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted hover:text-text">Kosongkan</button>}
      </div>

      {games.length < 2 ? (
        <div className="mt-6 rounded-xl border border-border bg-surface px-5 py-8 text-center text-muted">
          Pilih minimal 2 game untuk dibandingkan. Dipilih: {games.length}/4.
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          <table className="min-w-full bg-surface text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left text-muted">Field</th>
                {games.map((g) => (
                  <th key={g.appid} className="px-4 py-3 text-left align-top">
                    <div className="font-semibold text-text">{g.name}</div>
                    <div className="mt-1 text-xs text-muted">{(g.genres || []).slice(0, 2).join(' · ') || '—'}</div>
                    <button type="button" onClick={() => onToggleCompare(g.appid)} className="mt-2 text-xs text-red-400 underline decoration-red-400/50 hover:text-red-300">hapus</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-muted">{row.label}</td>
                  {games.map((g) => <td key={g.appid} className="px-4 py-3 align-top text-text">{row.render(g)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ratingPct(g) {
  const total = Number(g.total_reviews || 0);
  if (!total) return 0;
  return Math.round((Number(g.total_positive || 0) / total) * 100);
}

