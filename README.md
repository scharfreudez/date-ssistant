# DATE-ssistant

Asisten komunitas DATE (JPCC) berbentuk **Telegram Mini App** + bot.

| Fitur | Cara kerja |
|---|---|
| Login | Otomatis pakai akun Telegram masing-masing (validasi `initData` di server) |
| Peran | **DL** (Date Leader), **CT** (Core Team), **DM** (Date Member), **Probation** (default anggota baru). DL & CT melihat semua aktivitas; DM & Probation hanya melihat data miliknya |
| Acara DATE mingguan / hangout | Dibuat DL/CT. Undangan + tombol **Hadir / Tidak bisa** dikirim bot. Setelah pilih Hadir, muncul tombol lanjut **absen di myJPCC** |
| Jadwal tugas | DL/CT membuat tugas per acara (Konsumsi biasanya 1 orang, Fasilitator, Worship, dll.). Yang ditugaskan dapat pesan bot + tombol **Siap / Tidak bisa**; yang menolak membuat DL/CT dikabari. Tiap tugas punya **chat** (mis. "aku bawa nasi kotak") yang hanya terlihat oleh sesama petugas + DL/CT; pesan baru diteruskan bot ke partner |
| Outstanding | Patungan, uang kas (admin), piutang antar anggota. Anggota upload foto bukti transfer → penerima dapat fotonya di Telegram + tombol **Sudah diterima / Belum masuk** |
| Uang kas | Klaim (snack, kue, lainnya) dengan struk → pemegang kas transfer + unggah bukti → penerima menekan **Sudah masuk**. Uang bisa ke pengaju, anggota lain, atau rekening yang diketik. Tagihan patungan/iuran bisa dari teks `Nama: nominal (pesanan)`, ditulis sendiri atau hasil AI (tanpa API; dibaca `docs/split.js`). Keduanya **ditahan** dulu: `review.ts` mencari yang dobel/salah, lalu pengunggah menekan **Jalankan** (tagihan untuk orang lain: penerimanya menyetujui dulu). Laporan per bulan terbuka untuk semua anggota. Gambar dikecilkan otomatis di HP (≤ ±300 KB) |
| Command bot | `/hadir` `/jadwal` `/absen_myjpcc` `/tagihan` `/klaim` `/bayar` `/saldo_kas` `/bantuan` (`commands.ts`). Aturan tetap, tanpa AI; menyimpan lewat handler yang sama dengan aplikasi. Percakapan berjalan disimpan di `date.bot_sessions` (1 jam) |
| Tombol + | Kanan bawah di semua halaman. DL/CT: Acara, lalu Keuangan → klaim / tagihan / bayar. Anggota lain langsung ke tiga pilihan keuangan. Tugas baru dibuat dari kartu acara (⋯) atau tab Jadwal |
| Tugasku di beranda | 3 tugas terdekat + "Lihat semua": acara yang sudah dibuat (dengan status) dan rencana dari Google Sheet |
| Pengingat 08.00 & 18.00 WIB | Hanya terkirim jika ada outstanding belum ditransfer, acara atau jadwal tugas belum dikonfirmasi (14 hari ke depan), bukti transfer yang menunggu konfirmasimu, atau (pagi) acara hari ini yang kamu hadiri. Kalau tidak ada apa-apa, **tidak ada notifikasi** |
| Ulang tahun | Beranda (paling bawah): 30 hari ke depan. Menu ⋯ → **Ulang tahun**: daftar lengkap. Terlihat oleh semua anggota, tanpa pengingat bot (sudah ada di myJPCC). Data di tabel `date.birthdays` (hari & bulan saja, tanpa tahun); **jangan ditulis di repo ini karena publik** |
| Rencana dari Google Sheet | Tab Acara (jenis tiap tanggal) dan Jadwal (petugas) menampilkan isi sheet langsung untuk tanggal yang acaranya belum dibuat. DL/CT melihat semua nama, anggota lain hanya tugasnya sendiri. Hanya tampilan: acara tetap dibuat per minggu. Tahun dibaca dari seluruh tabel bila sheet menampilkan tanggal tanpa tahun |
| Status absen di beranda | DL/CT: acara 7 hari ke depan dengan jumlah belum menjawab / hadir / tidak bisa; diketuk untuk melihat namanya. Ini jawaban di app, bukan absen di myJPCC |
| Notes acara & catatan pribadi | **Dinonaktifkan di tampilan sejak v20.** Tabel `notes`/`event_notes` dan API-nya tetap ada, jadi bisa dihidupkan lagi |
| Bahasa | Indonesia (default) atau English, dipilih di menu ⋯, disimpan di HP dan Telegram CloudStorage. Teks tampilan: `T("Indonesia", "English")` di `app.js`; pesan server: `docs/lang.js`. Pesan & command bot tetap bahasa Indonesia |
| Resolusi tahunan | 6 kategori: Karier & Profesional, Keuangan & Investasi, Kesehatan, Pengembangan Diri & Hobi, Relasi & Keluarga, Gaya Hidup & Pengalaman. Semua bisa lihat (DM melihat resolusi orang lain **tanpa nama**; DL/CT melihat nama); tombol **+ Ambil** menyalin resolusi orang lain ke milikmu; bisa dicentang bila tercapai |

## Arsitektur

Berbagi Supabase project **task-tracker-rmb** dengan Task Tracker kantor, terisolasi lewat penamaan:

| Lapisan | Tracker (kantor) | DATE (persekutuan) |
|---|---|---|
| Skema database | `tracker` | `date` (tidak dibuka ke Data API) |
| Edge Function | `tracker` | `date` → `/date/api`, `/date/bot`, `/date/notify` |
| Bot Telegram | bot kantor (`TELEGRAM_BOT_TOKEN`) | bot DATE (`DATE_BOT_TOKEN`) |
| Vault | `tracker_*` | `date_*` (cron & webhook secret dibuat acak di DB) |
| Cron | `tracker-*` | `date-notify-pagi` 01:00 UTC, `date-notify-sore` 11:00 UTC |
| Storage | — | bucket privat `date-proofs` |
| Frontend | `tracker-web` (GitHub Pages) | `date-ssistant/docs` (GitHub Pages) |

Login kantor vs persekutuan terpisah otomatis: `initData` Telegram ditandatangani per bot, jadi login dari bot DATE ditolak server tracker dan sebaliknya.

Function DATE mengakses database langsung via `SUPABASE_DB_URL` (sama seperti tracker). Konfigurasi non-rahasia ada di tabel `date.settings` (`webapp_url`, `myjpcc_url`, `dl_telegram_ids`).

## Status & maintenance
Status terpasang, antrean deploy, jadwal maintenance, dan prosedur rilis ada di **`MAINTENANCE.md`** (satu-satunya tempat status teknis). Keputusan produk ada di project doc Claude "DATE" (`claude/date-ssistant-deploy.md`).

## Mengubah konfigurasi
```sql
update date.settings set value = 'https://…' where key = 'myjpcc_url';      -- link absen default
update date.settings set value = '123456,789012' where key = 'dl_telegram_ids'; -- opsional
```
Bila `dl_telegram_ids` kosong, **orang pertama yang login** menjadi Date Leader.

## Deploy ulang function
Lihat `MAINTENANCE.md` → "Cara deploy" (pembungkus `index.ts` yang mengimpor commit terkunci dari GitHub). Cadangan dari laptop: `npx supabase functions deploy date --project-ref hxnfvmhtrwrfdevcrqus --no-verify-jwt --use-api`.

## Tampilan
Mengikuti aturan UI tracker: 7 tema (Professional default, Clean, Dark, Cute, Classic, Motion, Apple) dipilih per anggota dari menu ⋯; garis 2 px + bayangan keras; tab bar sticky di atas (di HP tab non-aktif tampil sebagai ikon); satu aksi per waktu; animasi klik (stempel ✓ OK, konfeti, getar) yang mati bila *reduce motion* aktif. Audit kontras WCAG: 0 masalah di semua tema × HP/laptop × peran.

## Catatan
- Bot hanya bisa mengirim DM ke anggota yang sudah menekan **Start** / mengizinkan pesan. App menampilkan banner *Aktifkan notifikasi* bila belum.
- Foto dikompres di HP (maks 1600 px, JPEG) sebelum upload; batas 5 MB.
- Pengingat dicatat di `notification_log`, jadi cron yang terpanggil dua kali tidak mengirim dobel.
- Nominal dalam Rupiah bulat. "Bagi rata" membulatkan ke atas per orang.

## Pengujian
`bash tests/run_all.sh` menjalankan semua simulasi di Postgres lokal (Telegram, Storage, Google Sheet di-mock) dan mencetak satu baris per simulasi + RINGKASAN. Sebagian: `bash tests/run_all.sh jadwal bill`. DB uji: `tests/reset_db_lokal.sh` (+ `tests/stub_supabase.sql`). Audit tampilan (Playwright, semua tema × HP/laptop × peran): `python3 tests/audit_ui.py [--shots]`, target 0 masalah. `tests/simulasi_apps_script.js` butuh server lokal berjalan terpisah.

Uang kas: `bash tests/run_all.sh kas` (server), `node tests/uji_teks.mjs` (pembaca teks), dan `python3 tests/uji_tampilan_kas.py` (tampilan, lewat halaman demo `python3 demo/build.py`).

Bahasa: `node tests/uji_bahasa.mjs` (kelengkapan terjemahan) dan `UJI_LANG=en python3 tests/audit_ui.py` (tampilan English).

## Keanggotaan
- Siapa pun yang menekan **Start** di bot masuk status **menunggu persetujuan** dan tidak bisa melihat data apa pun. DL/CT dapat pesan dengan tombol **Terima / Tolak** (juga di menu ⋯ → Kelola tim).
- Anggota yang keluar **dinonaktifkan**, bukan dihapus: tagihan, RSVP, dan riwayat tetap ada; dia tidak bisa membuka app dan tidak dapat pengingat.

## Endpoint dashboard pribadi

- `GET /functions/v1/date/dashboard` dengan header `x-dashboard-secret` (vault `date_dashboard_secret`, terpisah dari secret lain). Hanya baca, tanpa CORS: dipanggil dari server, bukan browser.
- Isi: `status` (`ditentukan` / `belum` / `libur`), `date`, `next`, dan `last`. Tiap acara: judul, waktu, lokasi, `total` anggota aktif, serta nama `hadir`, `tidak`, `belum`. Ini rekap RSVP, bukan absen myJPCC. Alasan tidak hadir dan tagihan tidak dikirim.
- Sebelum deploy pertama, buat secret-nya sekali: baris `date_dashboard_secret` di `supabase/setup_cron.sql`. Tanpa secret, endpoint selalu 401.
- Uji: `tests/simulasi_dashboard.ts`.

## Backup ke Google Drive

- Server: `GET /functions/v1/date/backup` dengan header `x-backup-secret` (vault `date_backup_secret`, terpisah dari secret cron). Isi: semua tabel skema `date` dalam satu snapshot konsisten + link unduh bukti transfer (berlaku 15 menit).
- Penarik: `tools/backup-apps-script.gs` (Google Apps Script di akun DL), jadwal harian 02.00 WIB → folder Drive `DATE-ssistant Backup/` (`harian/` 30 hari, `bulanan/` tiap tanggal 1, `bukti-transfer/`). Gagal = email dari Google.
- Pulihkan: `TARGET_DB_URL=... deno run -A tools/restore.ts <file.json>` (cek saja) lalu `--replace` (satu transaksi; jumlah baris diverifikasi).
- Uji: `tests/simulasi_backup.ts` (endpoint), `tests/simulasi_apps_script.js` (skrip Drive dengan mock), restore diuji identik per baris ke database kosong.
