# TaHu Arkib USJ 7 — Kursus Sejarah, Pedagogi & Inklusif

Blog pembelajaran yang **boleh dibaca oleh sesiapa yang mempunyai pautan**. Menyunting memerlukan log masuk melalui menu **Log In** (halaman `/log-in`).

Kandungan merangkumi empat kursus terbuka — **Sejarah Pendidikan di Malaysia**, **Pedagogi Sekolah Rendah**, **Pengajian Pendidikan Inklusif** dan **Kurikulum Sekolah Rendah** (setiap kursus 14 minggu) — serta Takwim, diari Individu/Kumpulan, profil biodata penyunting dan permainan Space Shooter.

## Struktur laman

| Laluan | Kandungan |
| --- | --- |
| `/` | Laman utama: video zarah skrin penuh, kemudian ruang biodata |
| `/kursus` | Senarai tiga kursus |
| `/kursus/sejarah-pendidikan-malaysia` | Garis masa, artikel, kuiz dan rujukan |
| `/kursus/pedagogi-sekolah-rendah` | Topik pedagogi sekolah rendah |
| `/kursus/pedagogi-sekolah-rendah/minggu-<1–14>` | Laman baru berasingan bagi setiap minggu; senarai Minggu 1–14 dipaparkan di dalam halaman Pedagogi Sekolah Rendah (bersama PDF borang kursus PSRP7023) |
| `/kursus/pengajian-pendidikan-inklusif` | Halaman kursus inklusif dengan panel Minggu 1–14 dan rujukan |
| `/kursus/pengajian-pendidikan-inklusif/minggu-<1–14>` | Laman baru berasingan bagi setiap minggu PKUK7043; senarai Minggu 1–14 dipaparkan di dalam halaman Pengajian Pendidikan Inklusif (bersama PDF borang kursus PKUK7043) |
| `/kursus/kurikulum-sekolah-rendah` | Halaman kursus Kurikulum dengan panel Minggu 1–14 (bersama PDF MK PSRK7013), 5 topik dan rujukan |
| `/kursus/kurikulum-sekolah-rendah/minggu-<1–14>` | Laman berasingan bagi setiap minggu PSRK7013 |
| `/takwim` | Menu baharu Takwim dengan kalender Disember 2026 hingga Disember 2027 satu bulan pada satu masa (bermula Disember 2026, butang Bulan seterusnya hingga Disember 2027); tarikh yang disebut dalam Catatan PDF dilabelkan dan boleh ditekan untuk maklumat, senarai 22 baris PDF dipaparkan di bawah kalendar; menu Takwim di navigasi berpaut ke setiap bulan (`#bulan-2026-12`, `#bulan-1` … `#bulan-12`) |
| `/individu/taqi`, `/individu/huzaifa` | Diari peribadi bertarikh (teks, PDF, gambar, video) |
| `/kumpulan/kumpulan-1` | Diari Kumpulan TaHu |
| `/game` | Permainan Space Shooter Canvas Level 1–10 |

## Telefon dan tablet

Laman ini responsif untuk telefon, tablet dan desktop:

- Menu navigasi bertukar menjadi butang hamburger pada skrin bawah 900px. Ketik untuk membuka **Biodata**, **Semua kursus**, **Sejarah** dan **Pedagogi**.
- Video zarah penuh skrin mengikut tinggi sebenar telefon (termasuk bar alamat pelayar) dan mengurangkan bilangan zarah pada peranti kecil.
- Kad kursus, garis masa, artikel, kuiz, modal dan bar suntingan disusun semula satu lajur pada telefon.
- Mod landskap telefon memendekkan ruang pembuka supaya kandungan utama cepat kelihatan.
- Sela selamat (safe area) diambil kira untuk telefon dengan lekukan skrin.

## Cara buka blog

1. Pastikan **Node.js 18 atau lebih baharu** dipasang.
2. Klik dua kali `mula-blog.bat` (Windows), atau jalankan:

   ```powershell
   cd sejarah-pendidikan-malaysia
   node server.js
   ```

3. Buka `http://localhost:3000`.

Tiada pemasangan pakej diperlukan — projek ini hanya menggunakan modul terbina dalam Node.js.

## Cara menyunting

1. Klik **Log In** di menu dan masukkan username serta kata laluan yang betul. Hanya pengguna berlog masuk boleh menyunting — pelayan menolak simpanan tanpa sesi log masuk yang sah.
2. Klik butang **Sunting** di kanan atas.
3. Klik mana-mana teks dan taip perubahan. Anda boleh mengubah tajuk, pengenalan, tahun, penerangan era, kategori, ringkasan dan badan artikel.
4. Isi **Nama anda** di bar bawah (pilihan) supaya nama penyunting tercatat.
5. Klik **Simpan perubahan**.

Bahagian **Biodata** (laman utama) mengandungi profil penyunting yang boleh diisi dan disunting. Setiap era, artikel, topik dan biodata juga mempunyai gambar yang boleh diganti melalui pemilih galeri atau URL gambar semasa dalam mod sunting.

Butang lain:

- **+ Tambah era** — menambah catatan baharu dalam garis masa kursus sejarah.
- **+ Tambah artikel** — menulis artikel penuh dalam kursus sejarah.
- **+ Tambah topik** — menulis topik baharu dalam kursus pedagogi.
- **Sunting penuh** pada kad artikel — membuka editor badan artikel.
- **Batal** — membuang semua perubahan yang belum disimpan.

Perubahan disimpan di pelayan, jadi orang lain yang membuka pautan yang sama akan melihatnya. Halaman juga menyemak kemas kini secara automatik setiap 8 saat.

## Kongsi dengan orang lain

### Dalam Wi-Fi yang sama

Apabila pelayan dimulakan, terminal memaparkan dua alamat, contohnya:

```text
http://localhost:3000
http://192.168.1.20:3000
```

Hantar alamat `http://192.168.x.x:3000` kepada rakan yang berada dalam Wi-Fi yang sama. Jika Windows bertanya tentang firewall, benarkan akses untuk **Private networks**.

### Di Internet

Untuk pautan yang boleh dibuka dari mana-mana, letakkan projek ini pada hos Node.js yang mempunyai **cakera berterusan** supaya fail `data/content.json` tidak hilang setiap kali aplikasi dimulakan semula. Pilihan biasa:

- VPS (DigitalOcean, Hetzner, Vultr) + PM2/Nginx
- Railway atau Render dengan persistent volume
- Fly.io dengan volume

Atau, untuk kongsi sementara, gunakan terowong seperti Cloudflare Tunnel:

```powershell
cloudflared tunnel --url http://localhost:3000
```

Cloudflare akan memberikan pautan `https://...trycloudflare.com` yang boleh dikongsi. Pautan itu hanya hidup selagi terowong dan pelayan berjalan.

> **Penting:** hanya penyunting yang telah log masuk boleh menyunting dan menimpa kandungan; pelayan menolak perubahan tanpa sesi log masuk yang sah. Salinan sandaran automatik disimpan dalam `data/history/` (40 simpanan terakhir).

## Di mana kandungan disimpan?

| Fail | Fungsi |
| --- | --- |
| `data/content.json` | Kandungan blog semasa (sumber kebenaran tunggal) |
| `data/history/` | Sandaran automatik setiap kali menyimpan |
| `public/data/content.json` | Snapshot statik untuk GitHub Pages — **dijana automatik**, jangan sunting tangan |
| `public/index.html` | Struktur halaman |
| `public/style.css` | Reka bentuk |
| `public/app.js` | Logik paparan, kursus dan penyuntingan |
| `public/game.js` | Permainan Space Shooter |
| `public/hero-particles.js` | Animasi zarah latar belakang laman utama |
| `server.js` | Pelayan lokal, laluan kursus dan API |
| `apps-script/Code.gs` | Backend Google Apps Script versi Drive (selamat dalam repo — tiada rahsia) |
| `apps-script/GoogleSheets/Code.gs` | Backend GAS versi Sheets (lokal sahaja, gitignored) |
| `push.js` / `push.bat` | Commit + push ke GitHub (sync snapshot automatik sebelum commit) |

Untuk memulihkan kandungan lama, hentikan pelayan, salin fail daripada `data/history/` ke `data/content.json`, kemudian mulakan semula pelayan.

## Konfigurasi

```powershell
$env:PORT=8080
node server.js
```

- `PORT` — port pelayan (lalai `3000`)
- `HOST` — antara muka rangkaian (lalai `0.0.0.0`)

## Struktur sistem (amalan terbaik)

Prinsip yang digunakan:

1. **Satu sumber kebenaran** — `data/content.json` ialah kandungan induk.
   `public/data/content.json` ialah snapshot **terjana** untuk GitHub Pages:
   disegerakkan automatik oleh pelayan setiap kali menyimpan dan oleh
   `push.js` sebelum setiap commit. Jangan sunting snapshot secara manual.
2. **Satu frontend** — `public/` mengandungi aplikasi SPA yang sama untuk
   lokal dan Pages. Perbezaan persekitaran dikesan daripada hos/nama domain:
   localhost/LAN menggunakan Node API, `*.github.io` menggunakan Google
   Apps Script, dan snapshot statik sebagai sandaran terakhir.
3. **Satu kontrak API** — kedua-dua backend (lokal dan Apps Script)
   mendedahkan operasi yang sama: baca kandungan, semak sesi,
   log masuk/keluar dan simpan kandungan.
4. **Rahsia tidak masuk repo** — kata laluan dan token hanya hidup dalam
   `.env` (lokal) dan Script Properties GAS. Fail `.env.example`
   mendokumenkan nama kunci tanpa nilai sebenar.
5. **Sandaran berlapis** — pelayan lokal menyimpan `data/history/`,
   manakala backend Sheets menyimpan versi sebelumnya dalam tab `backup`
   dan audit dalam tab `Log`/`User`.

```text
Peranti (komputer/telefon)
  -> Frontend SPA (public/)
       -> localhost/LAN : server.js -> data/content.json
       -> GitHub Pages  : Google Apps Script -> Drive / Sheets
                           (fallback: snapshot public/data/)
  -> push.bat -> push.js -> GitHub (repo) -> GitHub Pages rebuild
```

Semakan pantas sebelum push: `npm run check` (sintaks semua fail JS).

## Nota

Blog ini ialah arkib pembelajaran tidak formal, bukan penerbitan rasmi Kementerian Pendidikan Malaysia. Sila semak fakta dengan sumber asal sebelum memetiknya.
