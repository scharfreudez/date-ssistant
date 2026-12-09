# DATE-ssistant

Asisten komunitas DATE (JPCC) berbentuk **Telegram Mini App** + bot.

| Fitur | Cara kerja |
|---|---|
| Login | Otomatis pakai akun Telegram masing-masing (validasi `initData` di server) |
| Acara DATE mingguan / hangout | Dibuat oleh admin (maks. sesuai `ADMIN_TELEGRAM_IDS`). Undangan + tombol **Hadir / Tidak bisa** dikirim bot. Setelah pilih Hadir, muncul tombol lanjut **absen di myJPCC** |
| Outstanding | Patungan, uang kas (admin), piutang antar anggota. Anggota upload foto bukti transfer → penerima dapat fotonya di Telegram + tombol **Sudah diterima / Belum masuk** |
| Pengingat 08.00 & 18.00 WIB | Hanya terkirim jika ada outstanding belum ditransfer, acara belum dikonfirmasi (14 hari ke depan), bukti transfer yang menunggu konfirmasimu, atau (pagi) acara hari ini yang kamu hadiri. Kalau tidak ada apa-apa, **tidak ada notifikasi** |
| Personal notes | Privat per anggota |
| Resolusi tahunan | 6 kategori: Karier & Profesional, Keuangan & Investasi, Kesehatan, Pengembangan Diri & Hobi, Relasi & Keluarga, Gaya Hidup & Pengalaman. Semua bisa lihat; tombol **+ Ambil** menyalin resolusi orang lain ke milikmu; bisa dicentang bila tercapai |

## Arsitektur

```
Telegram ──► bot (Edge Function, webhook) ──┐
Mini App (GitHub Pages /docs) ──► api ──────┼──► Supabase Postgres + Storage (bucket privat "proofs")
pg_cron 01:00 & 11:00 UTC ──► notify ───────┘
```

Semua tabel RLS aktif tanpa policy → hanya Edge Function (service role) yang bisa akses. Bukti transfer hanya bisa dibuka pengirim, penerima, dan admin (signed URL 10 menit).

## Setup (± 30 menit)

### 1. Bot Telegram
1. Chat **@BotFather** → `/newbot` → beri nama, mis. `DATE-ssistant`. Simpan **token**.
2. (Opsional) `/setdescription`, `/setuserpic`.

### 2. Supabase
1. Buat project (region Singapore).
2. SQL Editor → jalankan `supabase/migrations/20261209000000_init.sql`.
3. Edge Functions → Secrets, isi:

| Secret | Isi |
|---|---|
| `TELEGRAM_BOT_TOKEN` | token dari BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | string acak, mis. hasil `openssl rand -hex 24` |
| `CRON_SECRET` | string acak lain |
| `WEBAPP_URL` | URL GitHub Pages, mis. `https://<user>.github.io/date-ssistant/` |
| `ADMIN_TELEGRAM_IDS` | 3 Telegram ID admin dipisah koma, mis. `111,222,333` |
| `MYJPCC_URL` | link default absen myJPCC (opsional; admin juga bisa isi per acara) |

4. Deploy function: `supabase functions deploy api bot notify --project-ref <REF>` (atau lewat GitHub Actions di langkah 3).

### 3. GitHub
1. Push repo ini ke GitHub.
2. Edit `docs/config.js` → ganti `<PROJECT_REF>`.
3. Settings → Pages → *Deploy from a branch* → `main` / `/docs`.
4. Settings → Secrets → Actions: `SUPABASE_ACCESS_TOKEN` (dari supabase.com/dashboard/account/tokens) dan `SUPABASE_PROJECT_REF`. Setiap push ke `supabase/functions/**` otomatis deploy.

### 4. Hubungkan bot
Buka di browser (sekali saja):
```
https://<REF>.supabase.co/functions/v1/bot?setup=<CRON_SECRET>
```
Ini memasang webhook, tombol menu **Buka App**, dan daftar perintah (`/start`, `/status`, `/app`). Semua `ok: true` = berhasil.

### 5. Jadwal pengingat
Edit `supabase/setup_cron.sql` (isi `<PROJECT_REF>` dan `<CRON_SECRET>`), jalankan di SQL Editor.

Uji tanpa mengirim pesan:
```bash
curl -X POST https://<REF>.supabase.co/functions/v1/notify \
  -H "x-cron-secret: <CRON_SECRET>" -H "content-type: application/json" \
  -d '{"slot":"pagi","dry_run":true}'
```

### 6. Ajak anggota
Bagikan link bot (`t.me/<nama_bot>`). Tiap anggota: **Start** → **Buka App** → isi rekening di Profil (kalau sering jadi penerima patungan). Telegram ID terlihat di Profil — pakai itu untuk mengisi `ADMIN_TELEGRAM_IDS`.

## Catatan
- Bot hanya bisa mengirim DM ke anggota yang sudah menekan **Start** / mengizinkan pesan. App menampilkan banner *Aktifkan notifikasi* bila belum.
- Foto dikompres di HP (maks 1600 px, JPEG) sebelum upload; batas 5 MB.
- Pengingat dicatat di `notification_log`, jadi cron yang terpanggil dua kali tidak mengirim dobel.
- Nominal dalam Rupiah bulat. "Bagi rata" membulatkan ke atas per orang.
