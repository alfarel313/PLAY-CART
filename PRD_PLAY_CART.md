# PRD: PLAY CART, Steam Game Shopping Assistant (v1)

> **Find Your Games. Fit Your Budget.**
> Platform: Steam · Target: gamer PC · Pasar awal: Steam Indonesia (IDR) · Gratis untuk pengguna

## Tujuan
Pengguna bisa memasukkan budget dan mendapatkan kombinasi game Steam paling optimal sesuai mode pilihannya, tanpa melebihi budget.

## User Stories
<!-- Aturan: "Bangun P0 dulu. Tidak ada yang rilis sebelum ini jalan." -->
| ID | Prioritas | Cerita |
|----|-----------|--------|
| US-1 | P0 | Sebagai gamer, saya bisa memasukkan budget dan memilih Value Mode agar mendapat kombinasi game dengan kualitas dan harga terbaik. |
| US-2 | P1 | Sebagai gamer, saya bisa memilih mode Maximum Games, Highest Rated, Genre, atau Co-op agar hasil sesuai kebutuhan saya. |
| US-3 | P1 | Sebagai gamer, saya bisa melihat, mengurutkan, dan memfilter game diskon agar cepat menemukan penawaran bagus. |
| US-4 | P1 | Sebagai gamer, saya bisa menyimpan game ke wishlist, melihat perubahan harganya, dan memasukkannya ke Budget Builder. |
| US-5 | P2 | Sebagai gamer, saya bisa mendapat rekomendasi berdasarkan genre favorit dan budget agar menemukan game yang cocok. |
| US-6 | P2 | Sebagai gamer, saya bisa membandingkan 2–4 game agar lebih mudah memilih. |
| US-7 | P2 | Sebagai pemilik akun Steam, saya bisa menyinkronkan library (opsional) agar game yang sudah dimiliki tidak direkomendasikan. |

## Acceptance Criteria
<!-- Aturan: "Selesai = ada test yang membuktikan. Tanpa test, belum selesai." -->
- US-1
  - [ ] Total harga hasil tidak pernah melebihi budget.
  - [ ] Hasil menampilkan daftar game, total, sisa budget, dan persentase terpakai (contoh: Rp350.000 dari Rp360.000 = 97,22%, sisa Rp10.000).
  - [ ] Tidak ada game yang muncul dua kali.
  - [ ] Pada data uji kecil, hasil algoritma sama dengan hasil brute force.
  - [ ] Budget kosong, nol, atau negatif ditolak dengan pesan jelas.
  - [ ] Jika tidak ada game yang muat, tampil pesan kosong, bukan error.
- US-2
  - [ ] Maximum Games menghasilkan jumlah game terbanyak; jika seri, pilih skor tertinggi.
  - [ ] Highest Rated memprioritaskan rating.
  - [ ] Genre Mode hanya menampilkan game dari genre terpilih.
  - [ ] Co-op Mode hanya menampilkan game berkategori co-op.
- US-3
  - [ ] Kartu game menampilkan cover, nama, harga normal, harga diskon, persentase diskon, rating, genre, dan link Steam.
  - [ ] Daftar bisa diurutkan berdasarkan harga, diskon, atau rating, dan difilter per genre.
  - [ ] Waktu pembaruan harga terakhir terlihat.
- US-4
  - [ ] Wishlist tetap ada setelah halaman di-refresh.
  - [ ] Perubahan harga sejak game disimpan ditampilkan.
  - [ ] Game wishlist bisa dimasukkan ke Budget Builder.
- US-5
  - [ ] Rekomendasi mengikuti genre favorit dan tidak melebihi budget.
  - [ ] Setiap rekomendasi menampilkan alasan singkat.
- US-6
  - [ ] Menampilkan harga, diskon, rating, genre, dan jumlah review berdampingan.
  - [ ] Data yang tidak tersedia (mis. playtime) ditulis "Tidak tersedia", bukan angka kosong atau karangan.
- US-7
  - [ ] Semua fitur lain tetap berjalan tanpa akun Steam.
  - [ ] URL profil Steam diubah menjadi SteamID dengan benar.
  - [ ] Game yang dimiliki tidak muncul di rekomendasi.
  - [ ] Profil atau daftar game privat memunculkan petunjuk cara membukanya.
  - [ ] Steam API Key tidak pernah terkirim ke frontend.

## Non-Goals
<!-- Aturan NEVER: "Jangan tambah kode/paket/env var untuk ini." -->
- Tidak ada pembayaran atau checkout; pembelian dilakukan di Steam.
- Tidak ada toko selain Steam di v1.
- Tidak ada mata uang atau region selain IDR/Indonesia di v1.
- Tidak ada login/registrasi; wishlist dan preferensi disimpan di browser.
- Tidak ada notifikasi email atau push.
- Tidak ada DLC, soundtrack, atau bundle dalam rekomendasi.
- Tidak ada aplikasi mobile native (web responsif saja).

## Open Questions
<!-- Aturan ASK FIRST: "Tanya dulu, jangan menebak." -->
- [ ] Apakah tanpa login sudah cukup, atau wishlist harus tersinkron antarperangkat?
- [ ] Berapa jumlah game di katalog awal? (Usulan: 200–500 game populer.)
- [ ] Seberapa sering harga diperbarui? (Usulan: 1 kali sehari.)
- [ ] Bagaimana rumus Value for Money? (Usulan: peringkat relatif rating dibagi harga.)
- [ ] Apakah game gratis ditampilkan? (Usulan: tidak dihitung dalam kombinasi.)
- [ ] Halaman Comparison berdiri sendiri (`/compare`) atau berupa modal?
- [ ] Sumber estimasi playtime apa? Jika tidak ada sumber yang layak, kolomnya dihapus.

## Slice Plan
<!-- Satu slice = hal terkecil yang bisa disentuh pengguna. -->
| Slice | Isi | Bukti selesai |
|-------|-----|---------------|
| 0 | Uji data: ambil harga IDR, diskon, genre, kategori, dan review untuk 20 game | Tabel hasil uji, data yang kosong tercatat |
| 1 | US-1 dengan katalog dari database | Test algoritma lulus, flow budget bisa diklik |
| 2 | US-2 | Test tiap mode lulus |
| 3 | US-3 + pembaruan harga terjadwal | Halaman Deals menampilkan data terbaru |
| 4 | US-4 | Wishlist bertahan setelah refresh |
| 5 | US-5 dan US-6 | Rekomendasi dan perbandingan bisa diklik |
| 6 | US-7 | Diuji dengan profil publik dan privat |
| 7 | Deploy | URL publik terbuka di desktop dan HP |

---

# Lampiran

## A. Logika Value Mode
Bobot awal (bisa disesuaikan lewat pengujian):

| Kriteria | Bobot |
|----------|-------|
| Rating dan kualitas | 40% |
| Diskon | 25% |
| Value for Money | 25% |
| Efisiensi budget | 10% |

Efisiensi budget adalah sifat **kombinasi**, bukan sifat satu game. Usulan penerapannya:

1. Skor tiap game (0–100): `S = (40×Rating + 25×Diskon + 25×Value) / 90`, semua komponen dinormalisasi ke 0–100.
2. Skor kombinasi: `Σ (harga_i / budget) × (0,9×S_i + 0,1×100)`.
3. Nilai tiap game bisa dijumlahkan, sehingga cocok untuk **0/1 Knapsack**. Bobot item = harga setelah diskon, kapasitas = budget.

- Skor dibobot harga agar sistem tidak otomatis memilih banyak game murah.
- Rating memperhitungkan jumlah review (mis. Wilson score), agar game dengan sedikit review tidak otomatis unggul.
- Untuk menghemat memori, harga boleh dibulatkan **ke atas** per Rp100. Total tetap aman, tetapi hasilnya bisa sedikit di bawah optimal. Test brute force memakai harga kelipatan Rp100.

## B. Sumber Data
| Sumber | Kegunaan | Catatan |
|--------|----------|---------|
| Steam Web API (resmi) | SteamID dan library pengguna | Perlu API key, disimpan di backend |
| Steam Store `appdetails` | Info game, harga (`cc=id`), diskon, genre, kategori | Tidak resmi, tanpa jaminan stabil |
| Steam Store `appreviews` | Ringkasan dan jumlah review | Terpisah dari `appdetails` |
| Database sendiri | Katalog dan riwayat harga | Riwayat dimulai sejak pencatatan pertama |

- Batas `appdetails` yang banyak dilaporkan komunitas sekitar 200 request per 5 menit. Gunakan antrean dan cache.
- Frontend hanya membaca dari backend, tidak memanggil Steam langsung.
- Jika pembaruan gagal, tampilkan data terakhir beserta tanggalnya.

## C. Teknologi
React.js, Tailwind CSS, Node.js + Express, PostgreSQL, Recharts, Knapsack Algorithm, Vercel (frontend) + Railway (backend dan database).

## D. Struktur Halaman
| Halaman | Isi |
|---------|-----|
| Home | Diskon menarik, rekomendasi, pintasan ke Budget Builder |
| Budget Builder | Budget, mode, genre, filter, hasil, total, sisa |
| Deals | Game diskon, pengurutan, filter genre |
| Wishlist | Game incaran dan perubahan harga |
| My Library | Steam Library Sync (opsional), status koneksi, petunjuk privasi |
| Profile / Settings | Genre favorit, mata uang (IDR), hapus data lokal |

## E. Identitas Visual: Midnight Market
| Token | Warna | Kegunaan |
|-------|-------|----------|
| Background | `#171A21` | Latar utama dan sidebar |
| Surface | `#222936` | Card, panel, area konten |
| Primary Accent | `#A3E635` | CTA utama, harga diskon, indikator budget |
| Secondary | `#64748B` | Elemen pendukung, ikon sekunder |
| Text | `#F1F5F9` | Teks utama |
| Muted Text | `#A7AFBD` | Teks sekunder, metadata |
| Border | `#343C49` | Garis pemisah |

- Lime hanya untuk aksi utama (Build My Cart, Add to Cart) dan label diskon. Aksi sekunder memakai warna netral.
- Teks di atas lime memakai `#171A21`.
- `#64748B` jangan dipakai untuk teks kecil karena kontrasnya rendah; gunakan `#A7AFBD`.
- Cover game menjadi visual utama. Border tipis, radius konsisten, font Inter atau Manrope.
- Referensi gaya: [Dribbble, Video Game Marketplace Website](https://dribbble.com/shots/23826212-Video-Game-Marketplace-Website)
