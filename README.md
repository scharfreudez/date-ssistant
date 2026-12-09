# DATE-ssistant

Asisten komunitas DATE (JPCC) berbentuk **Telegram Mini App** + bot.

| Fitur | Cara kerja |
|---|---|
| Login | Otomatis pakai akun Telegram masing-masing (validasi `initData` di server) |
| Peran | **DL** (Date Leader), **CT** (Core Team), **DM** (Date Member), **Probation** (default anggota baru). DL & CT melihat semua aktivitas; DM & Probation hanya melihat data miliknya |
| Acara DATE mingguan / hangout | Dibuat DL/CT. Undangan + tombol **Hadir / Tidak bisa** dikirim bot. Setelah pilih Hadir, muncul tombol lanjut **absen di myJPCC** |
| Jadwal tugas | DL/CT membuat tugas per acara (Konsumsi biasanya 2 orang, Fasilitator, Worship, dll.). Yang ditugaskan dapat pesan bot + tombol **Siap / Tidak bisa**; yang menolak membuat DL/CT dikabari. Tiap tugas punya **chat** (mis. "aku bawa nasi kotak") yang hanya terlihat oleh sesama petugas + DL/CT; pesan baru diteruskan bot ke partner |
| Notes acara | Di tiap acara, **semua anggota** bisa menulis notes dengan namanya (bahan pertanyaan, ayat, link — link otomatis bisa diklik). Petugas **Firman / Sharing** mendapat tombol langsung "Isi bahan di Notes acara" dan label tugasnya tampil di notes-nya. Edit hanya oleh penulis; hapus oleh penulis atau DL/CT |
| Outstanding | Patungan, uang kas (admin), piutang antar anggota. Anggota upload foto bukti transfer → penerima dapat fotonya di Telegram + tombol **Sudah diterima / Belum masuk** |
| Pengingat 08.00 & 18.00 WIB | Hanya terkirim jika ada outstanding belum ditransfer, acara atau jadwal tugas belum dikonfirmasi (14 hari ke depan), bukti transfer yang menunggu konfirmasimu, atau (pagi) acara hari ini yang kamu hadiri. Kalau tidak ada apa-apa, **tidak ada notifikasi** |
| Personal notes | Privat per anggota, **termasuk dari DL/CT** |
| Resolusi tahunan | 6 kategori: Karier & Profesional, Keuangan & Investasi, Kesehatan, Pengembangan Diri & Hobi, Relasi & Keluarga, Gaya Hidup & Pengalaman. Semua bisa lihat (DM melihat resolusi orang lain **tanpa nama**; DL/CT melihat nama); tombol **+ Ambil** menyalin resolusi orang lain ke milikmu; bisa dicentang bila tercapai |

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
| `DL_TELEGRAM_IDS` | Telegram ID Date Leader awal, dipisah koma. Peran lain (CT, DM) diatur dari menu ⋯ → **Kelola tim** |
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
Bagikan link bot (`t.me/<nama_bot>`). Tiap anggota: **Start** → **Buka App** → isi rekening di Profil (kalau sering jadi penerima patungan). Telegram ID terlihat di menu ⋯. Anggota baru otomatis **Probation** dan DL/CT dikabari bot; naikkan ke DM/CT lewat **Kelola tim**. CT hanya bisa mengatur DM & Probation; hanya DL yang bisa mengangkat CT/DL atau mengeluarkan anggota.

## Tampilan
Mengikuti aturan UI tracker: 5 tema (Professional default, Clean, Dark, Cute, Classic) dipilih per anggota dari menu ⋯; garis 2 px + bayangan keras; tab bar sticky di atas (di HP tab non-aktif tampil sebagai ikon); satu aksi per waktu; animasi klik (stempel ✓ OK, konfeti, getar) yang mati bila *reduce motion* aktif. Audit kontras WCAG: 0 masalah di semua tema × HP/laptop × peran.

## Catatan
- Bot hanya bisa mengirim DM ke anggota yang sudah menekan **Start** / mengizinkan pesan. App menampilkan banner *Aktifkan notifikasi* bila belum.
- Foto dikompres di HP (maks 1600 px, JPEG) sebelum upload; batas 5 MB.
- Pengingat dicatat di `notification_log`, jadi cron yang terpanggil dua kali tidak mengirim dobel.
- Nominal dalam Rupiah bulat. "Bagi rata" membulatkan ke atas per orang.
