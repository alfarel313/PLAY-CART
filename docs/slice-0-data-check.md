# Slice 0 — Uji Data (20 game, Steam ID, cc=id)

- Waktu fetch: 2026-12-29 (lihat `data/catalog.sample.json` -> `fetched_at`)
- Sumber: `GET /api/appdetails?appids={id}&cc=id&l=english` + `GET /appreviewhistogram/{id}?l=english`
- Script: `node scripts/fetch-steam.mjs` (delay ~350ms antar request; 2 endpoint/game = 40 req, aman di bawah ~200 req/5 min)

## Tabel hasil

| appid | name | type | free | price_idr (API) | final_idr (API) | disc% | reviews (up+down) | genres | cats | note |
|---:|---|---|:---:|---:|---:|---:|---:|---:|---:|---|
| 730 | Counter-Strike 2 | game | true |  |  |  | 10831544 | 2 | 19 | free; no price_overview |
| 570 | Dota 2 | game | true |  |  |  | 3077448 | 3 | 11 | free; no price_overview |
| 578080 | PUBG: BATTLEGROUNDS | game | true |  |  |  | 2993027 | 4 | 11 | free; no price_overview |
| 271590 | Grand Theft Auto V Legacy | game | false |  |  |  | 2054706 | 2 | 11 | no price_overview (paid, cc=id) |
| 1174180 | Red Dead Redemption 2 | game | false | 87900000 | 21975000 | 75 | 955026 | 2 | 11 |  |
| 1245620 | ELDEN RING | game | false | 59900000 | 38935000 | 35 | 897944 | 2 | 17 |  |
| 1091500 | Cyberpunk 2077 | game | false | 69999900 | 20999900 | 70 | 989608 | 1 | 20 |  |
| 292030 | The Witcher 3: Wild Hunt — Remastered | game | false | 53900000 | 21560000 | 60 | 926110 | 1 | 21 |  |
| 413150 | Stardew Valley | game | false | 11599900 | 6959900 | 40 | 968157 | 3 | 15 |  |
| 105600 | Terraria | game | false | 9099900 | 4549900 | 50 | 1360574 | 4 | 15 |  |
| 252490 | Rust | game | false | 35199900 | 17599900 | 50 | 1302516 | 5 | 22 |  |
| 367520 | Hollow Knight | game | false | 13099900 | 6549900 | 50 | 547414 | 3 | 9 |  |
| 814380 | Sekiro™: Shadows Die Twice - GOTY Edition | game | false | 89100000 | 44550000 | 50 | 281665 | 2 | 8 |  |
| 374320 | DARK SOULS™ III | game | false | 58700000 | 58700000 | 0 | 301592 | 1 | 16 |  |
| 1086940 | Baldur's Gate 3 | game | false | 69999900 | 45499900 | 35 | 800386 | 3 | 27 |  |
| 2358720 | Black Myth: Wukong | game | false | 69999900 | 48999900 | 30 | 905768 | 3 | 12 |  |
| 1623730 | Palworld | game | false | 24599900 | 17219900 | 30 | 449057 | 4 | 15 |  |
| 739630 | Phasmophobia | game | false | 16900000 | 11830000 | 30 | 746786 | 3 | 22 |  |
| 945360 | Among Us | game | false | 4299900 | 2579900 | 40 | 749903 | 1 | 15 |  |
| 322170 | Geometry Dash | game | false | 4749900 | 2374900 | 50 | 684243 | 2 | 8 |  |

## Temuan / field kosong

- `price_overview` kosong untuk 4 game: 3 free (CS2, Dota 2, PUBG) — sesuai; 1 paid (GTA V Legacy, appid 271590) — anomali cc=id, butuh fallback (lihat Risiko).
- Endpoint `appreviews?json=1` mengembalikan HTML (bukan JSON) di environment ini. Sumber review diganti ke `appreviewhistogram` (rollups sum up+down). Total review tersedia; `review_score_desc`/rating% tidak ada dari histogram.
- `price_overview.initial/final` tampak dalam satuan sen IDR (contoh RDR2 87900000 = Rp 879.000). Konversi ke Rupiah = bagi 100. Harus dikunci di Slice 1.
- Genre/kategori/header_image hadir untuk semua 20.
- Tidak ada DLC/soundtrack/bundle di sampel (semua `type=game`).

## Keputusan untuk Slice 1

- Game free & item tanpa `price_overview`/final_price valid: exclude dari builder (sesuai jawaban kamu + Non-Goal/PRD).
- Rating untuk Wilson: pakai `total_positive` dan `total_reviews` dari histogram (bisa dihitung). `review_score_desc` opsional.
- Harga simpan sebagai integer Rupiah (`final_price_idr = final/100`).

## Risiko

- `appdetails` tidak resmi/rate-limited; field bisa hilang (GTA5 case). Butuh fallback sumber harga atau skip game tanpa harga.
- `appreviewhistogram` bukan `appreviews` query_summary; beda bentuk data. Cukup untuk Wilson, kurang untuk label deskripsi.
- Rounding Rp100 knapsack: hasil bisa sedikit di bawah optimal (diterima PRD). Brute-force test wajib pakai harga kelipatan Rp100.
