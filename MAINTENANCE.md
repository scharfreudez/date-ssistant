# Maintenance DATE-ssistant

## Jadwal (WIB)
- **Selasa–Minggu 00.00**: jendela perbaikan (tugas terjadwal "DATE-ssistant: jendela perbaikan 00.00"): pasang antrean bila ada + cek cepat 12 jam.
- **12.30**: jendela siang hanya bila ada perbaikan mendesak; Claude menjadwalkan run sekali jalan khusus untuk itu (tidak ada tugas harian).
- **Senin 00.00** (Minggu tengah malam, tugas "DATE-ssistant: pemeriksaan mingguan"): antrean + pemeriksaan menyeluruh + saran ke Fer.
- Hindari: 07.45–08.15, 11.45–12.15, 17.45–18.15 (pengingat) dan Kamis 18.30–21.30 (DATE).

## Status terpasang
| Komponen | Versi | Sejak |
|---|---|---|
| Edge Function `date` | v20, pembungkus @ c7ac754 (v18 @ c21399d terpasang 30 Des 22.46 tanpa tercatat, hanya menambah nama tema "apple") | 31 Des 2026 |
| Frontend (`docs/`) | app v32 (Paket 1 audit peran; v31: tema Apple + avatar, Tugasku di Beranda, tombol + diringkas) | 31 Des 2026 |
| Migrasi terakhir | `20261231000000_date_avatar` (di Supabase dua langkah: `date_avatar` kolom, `date_avatar_check` aturan isi) | 31 Des 2026 |
| Cron | `date-notify-*` timeout 150 dtk + `date-warmup` 07.59/11.59/17.59 | 11 Des 2026 |
| **Jeda notifikasi** | Semua pengingat terjadwal (`date-notify-*`, `date-warmup`) NONAKTIF atas permintaan Fer; aktif lagi otomatis oleh job `date-notify-resume` (3 Jan 2027 00.00 WIB). Tidak ada run pengingat selama jeda = normal, bukan masalah. Notifikasi langsung (tagihan baru, bukti, approve) tetap jalan. | 11 Des 2026 – 2 Jan 2027 |

## Uji sebelum rilis
`bash tests/run_all.sh` → harus "SEMUA LULUS". Perubahan tampilan: `python3 tests/audit_ui.py` → 0 masalah.

## Antrean deploy
Commit yang sudah lulus semua simulasi dan disetujui Fer untuk dipasang di jendela berikutnya. Baris berstatus **Siap deploy** dipasang otomatis oleh tugas terjadwal; status lain diabaikan.

| Commit | Isi | Status |
|---|---|---|
| 8e4a611b78df6fbc277366213ec9bd4a02776aa4 | Kunci per tanggal (anti acara ganda), online tanpa Konsumsi, anggota belum aktif dibedakan, batas waktu Telegram 15 dtk, log durasi pengingat | Terpasang 11 Des 2026 00.15 (function v11) |
| b0af918613c8d2c14acc93b5f15e61ab6c08fb40 | Tema tambahan "Motion / Halus" (frontend v18 sudah live via Pages; function hanya perlu `core.ts` THEMES + "motion"). Tema lama tidak diubah. | Terpasang 14 Des 2026 19.10 (function v12, disetujui Fer di chat) |
| 6c5b5daf07d32495ce14f66fbb499d34c98d7482 | Uang kas (klaim, tagihan dari teks, laporan), 8 command bot, tombol +, webhook dijawab seketika | Terpasang 22 Des 2026 (function v14, disetujui Fer di chat) |
| c19ff71ebee5e86eeaff0f553846ed1d11d8c0eb | App v21: pilihan English, tombol + diringkas, notes disembunyikan, daftar ulang tahun, status absen di beranda DL/CT | Terpasang 22 Des 2026 (function v15, disetujui Fer di chat) |
| c3824e6e239660d0a9be09c3b1d3cba7fcceb1e0 | App v23: rencana dari Google Sheet di tab Acara & Jadwal; tahun dibaca dari seluruh tabel (sebelumnya 25 dari 48 tanggal 2027 terbaca 2026) | Terpasang 22 Des 2026 (function v16, diminta Fer di chat) |
| e97c039 | App v25: 5 aturan motion (frontend saja, function tidak berubah). Tema Motion / Halus tidak lagi memakai pegas. Nomor v24 tetap milik `beranda-tugasku`: saat digabung, pakai `?v=` lebih tinggi dari 25 | Terpasang 26 Des 2026 (Pages, diminta Fer di chat) |
| (v26) | App v26: tombol "Cari pengganti" di Beranda gagal bila tab Tugas belum pernah dibuka (frontend saja). Cabang lain: pakai `?v=` lebih tinggi dari 26 | Terpasang 26 Des 2026 (Pages, audit mandiri diminta Fer) |
| 8034cfff3df0b2bf8bd2749e3367ca907eede1ee | Endpoint `/date/dashboard` (hanya baca, secret vault `date_dashboard_secret`). Bot dan Mini App tidak berubah | Terpasang 30 Des 2026 08.32 (function v17, disetujui Fer di chat) |
| ac0939a15334cbb9065a640885d1a1548447e304 | App v31: tema "Apple" + avatar/foto diri (`tema-apple`), Tugasku di Beranda + konsumsi 1 orang (`beranda-tugasku`), keputusan pembayaran atomik + iuran selalu ke pemegang kas (`claude/funny-ride-9yjloh`). Uji tambahan: `tests/uji_beranda_apple.py`, `tests/uji_tarik_sheet.py` | Terpasang 31 Des 2026 00.09 (function v19, migrasi `date_avatar`, disetujui Fer di chat) |
| c7ac7549a8659b05daaf85c9fa912191de75d887 | App v32, Paket 1 audit peran, tanpa migrasi: jawaban "Tidak bisa hadir" mengosongkan tugas + kabar DL/CT; tugas kosong diingatkan ke DL/CT mulai H-2 (08.00 & 18.00); tanggal/jam acara berubah = jawaban dikosongkan & semua dikabari; permintaan pengganti di Beranda & Jadwal; tanggungan tampil sebelum menonaktifkan, transfer ke penerima nonaktif diputuskan DL; tanggal lampau ditolak, acara dobel ditanya; kabar bukti transfer yang gagal bukan error. Uji tambahan: `simulasi_paket1.ts`, `uji_paket1.py`, `audit_peran.ts` (mencetak keadaan, bukan lulus/gagal) | Terpasang 31 Des 2026 00.34 (function v20, disetujui Fer di chat) |

## Function lain di project ini (bukan bagian pembungkus `date`)
`date-count` dan `date-nudge` melayani widget Android dan mengimpor `schedule.ts` / `core.ts` @ 8034cff; perubahan di kedua file itu perlu dipasang ulang di sana. `date-deploy-test` sisa uji, boleh dihapus. Rincian ada di dokumen project.

## Cara deploy
Setelah mengubah daftar command di `commands.ts`: panggil `/date/bot?setup=1` (header `x-cron-secret`, lihat `supabase/setup_cron.sql`).

1. Pastikan commit sudah ada di `main` dan semua simulasi lulus (`tests/`).
2. Deploy function `date` (verify_jwt **false**) berisi satu `index.ts` pembungkus yang mengimpor `api.ts`, `bot.ts`, `notify.ts`, `health.ts`, `backup.ts`, `dashboard.ts` dari `https://raw.githubusercontent.com/scharfreudez/date-ssistant/<sha>/supabase/functions/date/`.
3. Panggil `/date/health` (header `x-cron-secret` dari vault `date_cron_secret`) sampai 200; panggilan pertama bisa >60 dtk.
4. Panggil `/date/notify` dengan `{"slot":"pagi","dry_run":true}`: harus 200 dan tidak mengirim pesan.
5. Gagal → deploy ulang sha sebelumnya (lihat isi function sebelum deploy) dan laporkan.
6. Migrasi database tidak pernah ikut otomatis: hanya yang menambah tabel/kolom, dan selalu dengan persetujuan Fer.

## Pemeriksaan menyeluruh (mingguan)
- Hasil cron `date-notify-*` 7 hari (net._http_response): status, timeout, log durasi `{"notify":...}` di function logs.
- Error/500 dan request lambat (>5 dtk) di log function `date`.
- `/date/health`: database, storage, webhook bot (`pending_updates`, `last_error`).
- Anggota: pending yang belum disetujui, `bot_started = false`, rekening kosong.
- Tagihan: belum lunas >14 hari, bukti menunggu approve >3 hari.
- Jadwal: link sheet terisi & terbaca, nama tidak dikenali di 2 minggu ke depan.
- Supabase advisors (security & performance) untuk skema `date`.
- Backup Drive (bila Apps Script sudah dipasang): file harian terbaru.
