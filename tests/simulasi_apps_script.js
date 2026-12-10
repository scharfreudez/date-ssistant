const fs = require('fs'), vm = require('vm'), { execFileSync } = require('child_process');
let NOW = new Date('2027-01-05T20:00:00Z'); // 06.00 WIB 6 Jan
let ok = 0, bad = 0; const t = (n, c, x) => { console.log((c ? '✅ ' : '❌ ') + n + (c ? '' : '  → ' + JSON.stringify(x))); c ? ok++ : bad++; };
// --- mock Drive ---
let idc = 0;
class File { constructor(name, content, parent) { this.id = ++idc; this.name = name; this.content = content; this.trashed = false; this.parent = parent; }
  getName() { return this.name; } setTrashed(v) { this.trashed = v; } }
const it = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
class Folder { constructor(name) { this.name = name; this.folders = []; this.files = []; }
  live() { return this.files.filter((f) => !f.trashed); }
  getFoldersByName(n) { return it(this.folders.filter((f) => f.name === n)); }
  createFolder(n) { const f = new Folder(n); this.folders.push(f); return f; }
  getFilesByName(n) { return it(this.live().filter((f) => f.name === n)); }
  getFiles() { return it(this.live()); }
  createFile(a, b) { const f = typeof a === 'string' ? new File(a, b, this) : new File(a.name, a.bytes, this); this.files.push(f); return f; } }
const ROOT = new Folder('root');
const props = { BACKUP_URL: 'http://localhost:8000/date/backup', BACKUP_SECRET: 'testbackup' };
let fetchLog = [];
const ctx = {
  console: { log: (...a) => (ctx.__log = a.join(' ')) },
  DriveApp: { getRootFolder: () => ROOT },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
  ScriptApp: { triggers: [], getProjectTriggers() { return this.triggers; }, deleteTrigger(x) { this.triggers = this.triggers.filter((y) => y !== x); },
    newTrigger(fn) { const self = this; const b = { timeBased: () => b, everyDays: (n) => (b.d = n, b), atHour: (h) => (b.h = h, b), inTimezone: (z) => (b.z = z, b),
      create: () => { const tr = { getHandlerFunction: () => fn, d: b.d, h: b.h, z: b.z }; self.triggers.push(tr); return tr; } }; return b; } },
  Utilities: { sleep: () => {}, formatDate: (d, tz) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10) },
  UrlFetchApp: { fetch(url, opt = {}) {
    fetchLog.push(url);
    if (url.startsWith('http://storage.mock')) { const ok2 = !url.includes('RUSAK'); return { getResponseCode: () => ok2 ? 200 : 500, getBlob: () => { const b = { bytes: 'IMG', name: '' }; b.setName = (n) => (b.name = n, b); return b; } }; }
    const args = ['-s', '-w', '\n%{http_code}', url]; for (const [k, v] of Object.entries(opt.headers || {})) args.push('-H', `${k}: ${v}`);
    const out = execFileSync('curl', args).toString(); const i = out.lastIndexOf('\n');
    return { getResponseCode: () => Number(out.slice(i + 1)), getContentText: () => out.slice(0, i) };
  } },
};
ctx.Date = class extends Date { constructor(...a) { a.length ? super(...a) : super(NOW); } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'tools', 'backup-apps-script.gs'), 'utf8'), ctx);
const sub = (n) => ROOT.folders[0]?.folders.find((f) => f.name === n);

// 1. pasang
ctx.pasang();
t('Folder "DATE-ssistant Backup" + harian/bulanan/bukti-transfer dibuat', ROOT.folders[0]?.name === 'DATE-ssistant Backup' && ['harian', 'bulanan', 'bukti-transfer'].every(sub));
t('Jadwal harian jam 02.00 WIB terpasang', ctx.ScriptApp.triggers.length === 1 && ctx.ScriptApp.triggers[0].h === 2 && ctx.ScriptApp.triggers[0].z === 'Asia/Jakarta');
const f1 = sub('harian').live();
t('File date-backup-2027-01-06.json tersimpan', f1.length === 1 && f1[0].name === 'date-backup-2027-01-06.json', f1.map((f) => f.name));
const parsed = JSON.parse(f1[0].content);
t('Isi file = backup lengkap yang bisa di-restore', parsed.app === 'DATE-ssistant' && parsed.tables.members.length === 6);
t('Bukti transfer diunduh dengan nama path (/ → __)', sub('bukti-transfer').live().length === 1 && !sub('bukti-transfer').live()[0].name.includes('/'), sub('bukti-transfer').live().map((f) => f.name));
t('Bukan tanggal 1 → folder bulanan kosong', sub('bulanan').live().length === 0);
t('Ringkasan terakhir tersimpan di properti TERAKHIR', /members=6/.test(props.TERAKHIR), props.TERAKHIR);

// 2. pasang ulang tidak menggandakan jadwal; backup ulang di hari yang sama menimpa
fetchLog = []; ctx.pasang();
t('Pasang ulang tidak menggandakan jadwal', ctx.ScriptApp.triggers.length === 1);
t('Backup ulang hari yang sama → tetap 1 file', sub('harian').live().length === 1);
t('Bukti yang sudah ada tidak diunduh ulang', !fetchLog.some((u) => u.startsWith('http://storage.mock')), fetchLog);

// 3. retensi 30 hari
for (let d = 1; d <= 40; d++) sub('harian').createFile(`date-backup-2026-11-${String(d).padStart(2, '0')}.json`, '{}');
NOW = new Date('2027-01-06T20:00:00Z'); ctx.backupHarian();
const names = sub('harian').live().map((f) => f.name).sort();
t('Retensi: hanya 30 file harian terbaru yang disimpan', names.length === 30 && names.at(-1) === 'date-backup-2027-01-07.json', [names.length, names[0], names.at(-1)]);

// 4. tanggal 1 → salinan bulanan
NOW = new Date('2027-01-31T20:00:00Z'); ctx.backupHarian();
t('Tanggal 1 → salinan ke folder bulanan', sub('bulanan').live().map((f) => f.name).join() === 'date-backup-2027-02-01.json');

// 5. secret salah → error jelas, tidak mengulang
props.BACKUP_SECRET = 'salah'; fetchLog = []; let err = '';
try { ctx.backupHarian(); } catch (e) { err = e.message; }
t('Secret salah → gagal dengan pesan 401 (Google kirim email)', /401/.test(err), err);
t('Secret salah tidak dicoba ulang 3x', fetchLog.length === 1, fetchLog.length);
t('Gagal tidak menghapus backup lama', sub('harian').live().length === 30);

// 6. properti kosong
delete props.BACKUP_URL; err = '';
try { ctx.backupHarian(); } catch (e) { err = e.message; }
t('Properti belum diisi → pesan cara mengisi', /Script Properties/.test(err), err);
console.log(`\n${ok}/${ok + bad} lulus`); process.exit(bad ? 1 : 0);
