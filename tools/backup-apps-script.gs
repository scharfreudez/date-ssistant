/**
 * DATE-ssistant → Google Drive: backup harian.
 * Berjalan di akun Google pemilik skrip (memakai kuota Drive akun itu).
 *
 * PASANG (sekali, ±5 menit):
 *  1. Buka https://script.google.com → New project → hapus isi Code.gs → tempel seluruh file ini → Save.
 *  2. Ikon roda gigi (Project Settings) → Script Properties → Add:
 *       BACKUP_URL    = https://hxnfvmhtrwrfdevcrqus.supabase.co/functions/v1/date/backup
 *       BACKUP_SECRET = (nilai date_backup_secret dari Supabase, lihat panduan)
 *  3. Kembali ke Editor → pilih fungsi `pasang` → Run → izinkan akses (Drive + koneksi eksternal).
 *     Ini membuat jadwal harian jam 02.00 WIB dan langsung menjalankan backup pertama.
 *
 * HASIL di Drive, folder "DATE-ssistant Backup":
 *   harian/          date-backup-YYYY-MM-DD.json, disimpan 30 hari terakhir
 *   bulanan/         salinan tiap tanggal 1, disimpan selamanya
 *   bukti-transfer/  gambar bukti transfer (hanya yang baru diunduh tiap malam)
 *
 * Kalau backup gagal, Google mengirim email "Summary of failures" ke akun ini.
 * Isi backup memuat data pribadi anggota (rekening, personal notes, resolusi): jangan bagikan foldernya.
 */
const FOLDER_NAME = 'DATE-ssistant Backup';
const KEEP_DAILY = 30;
const TZ = 'Asia/Jakarta';

/** Jalankan sekali: pasang jadwal harian 02.00 WIB lalu backup sekarang. */
function pasang() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'backupHarian')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupHarian').timeBased().everyDays(1).atHour(2).inTimezone(TZ).create();
  backupHarian();
}

function backupHarian() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('BACKUP_URL');
  const secret = props.getProperty('BACKUP_SECRET');
  if (!url || !secret) throw new Error('Isi BACKUP_URL dan BACKUP_SECRET di Project Settings → Script Properties.');

  const text = ambil_(url, secret);
  const data = JSON.parse(text);
  if (data.app !== 'DATE-ssistant' || !data.tables) throw new Error('Respons bukan backup DATE-ssistant.');

  const root = folder_(DriveApp.getRootFolder(), FOLDER_NAME);
  const harian = folder_(root, 'harian');
  const bulanan = folder_(root, 'bulanan');
  const bukti = folder_(root, 'bukti-transfer');

  const day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const name = 'date-backup-' + day + '.json';
  simpan_(harian, name, text);
  if (day.slice(8) === '01') simpan_(bulanan, name, text);

  // Simpan 30 file harian terbaru, sisanya ke Sampah.
  const files = [];
  const it = harian.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort((a, b) => b.getName().localeCompare(a.getName()));
  files.slice(KEEP_DAILY).forEach((f) => f.setTrashed(true));

  // Bukti transfer: unduh yang belum ada saja.
  let baru = 0, gagal = 0;
  (data.proofs || []).forEach((p) => {
    const fname = String(p.path).replace(/\//g, '__');
    if (bukti.getFilesByName(fname).hasNext()) return;
    if (!p.url) { gagal++; return; }
    try {
      const r = UrlFetchApp.fetch(p.url, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) { gagal++; return; }
      bukti.createFile(r.getBlob().setName(fname));
      baru++;
    } catch (e) { gagal++; }
  });

  const ringkas = day + ': ' + Object.keys(data.counts).map((k) => k + '=' + data.counts[k]).join(', ') +
    '; bukti baru ' + baru + ', gagal ' + gagal +
    (data.missing_tables && data.missing_tables.length ? '; TABEL BELUM IKUT BACKUP: ' + data.missing_tables.join(', ') : '');
  console.log(ringkas);
  props.setProperty('TERAKHIR', ringkas);
  // Lempar error supaya Google mengirim email kegagalan.
  if (gagal || (data.missing_tables && data.missing_tables.length)) throw new Error(ringkas);
}

function ambil_(url, secret) {
  let last = '';
  for (let i = 0; i < 3; i++) { // function bisa "dingin" di percobaan pertama
    const r = UrlFetchApp.fetch(url, { method: 'get', headers: { 'x-backup-secret': secret }, muteHttpExceptions: true });
    if (r.getResponseCode() === 200) return r.getContentText();
    last = r.getResponseCode() + ' ' + r.getContentText().slice(0, 200);
    if (r.getResponseCode() === 401) break; // secret salah, tidak perlu ulang
    Utilities.sleep(5000);
  }
  throw new Error('Backup gagal diambil: ' + last);
}

function folder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function simpan_(dir, name, text) {
  const it = dir.getFilesByName(name);
  while (it.hasNext()) it.next().setTrashed(true); // backup ulang di hari yang sama menimpa
  dir.createFile(name, text, 'application/json');
}
