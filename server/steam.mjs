const API = 'https://api.steampowered.com';

function getKey() {
  const key = process.env.STEAM_API_KEY;
  if (!key) {
    const err = new Error('STEAM_API_KEY belum di-set di server.');
    err.code = 'NO_KEY';
    throw err;
  }
  return key;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'PlayCart/0.1' } });
  if (!res.ok) throw new Error(`Steam API HTTP ${res.status}`);
  return res.json();
}

export function parseSteamInput(input) {
  const raw = String(input || '').trim();
  if (!raw) return { error: 'Masukkan SteamID atau URL profil Steam.' };
  if (/^\d{17}$/.test(raw)) return { steamId: raw };

  const profiles = raw.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profiles) return { steamId: profiles[1] };

  const vanity = raw.match(/steamcommunity\.com\/id\/([^/?#]+)/i);
  if (vanity) return { vanity: decodeURIComponent(vanity[1]) };

  // allow plain vanity name
  if (/^[a-zA-Z0-9_.-]+$/.test(raw) && !/^\d+$/.test(raw)) return { vanity: raw };
  if (/^\d+$/.test(raw)) return { error: 'SteamID harus 17 digit.' };
  return { error: 'Format profil Steam tidak dikenali.' };
}

export async function resolveSteamId(input) {
  const parsed = parseSteamInput(input);
  if (parsed.error) return { error: parsed.error };
  if (parsed.steamId) return { steamid: parsed.steamId };

  const key = getKey();
  const url = `${API}/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(parsed.vanity)}`;
  const data = await fetchJson(url);
  const res = data?.response;
  if (res?.success === 1 && res?.steamid) return { steamid: String(res.steamid) };
  if (res?.success === 42) return { error: 'Profil Steam tidak ditemukan.' };
  return { error: 'Gagal resolve profil Steam.' };
}

export async function getOwnedGames(steamid) {
  const key = getKey();
  const url = `${API}/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${encodeURIComponent(steamid)}&include_appinfo=0&include_played_free_games=1&format=json`;
  const data = await fetchJson(url);
  const resp = data?.response ?? {};
  const games = Array.isArray(resp.games) ? resp.games : [];
  // Private profile or hidden game details often return empty games with no game_count.
  const isPrivate = !Array.isArray(resp.games) && resp.game_count === undefined;
  return {
    steamid,
    game_count: typeof resp.game_count === 'number' ? resp.game_count : games.length,
    appids: games.map((g) => Number(g.appid)).filter(Number.isFinite),
    private_hint: isPrivate || (resp.game_count === undefined && games.length === 0),
  };
}
