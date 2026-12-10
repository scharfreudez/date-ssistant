// Kasus pinggir alur jadwal + pengganti (jam palsu). Tiap cek dicetak ✅/❌; "TEMUAN" = perilaku yang perlu diputuskan.
// Jalankan pada DB kosong: bash /tmp/resetdb.sh && deno run -A tests/simulasi_kasus_pinggir.ts
const RD = Date; const OFF = { v: 0 };
class FakeDate extends RD {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) { if (a.length === 0) super(RD.now() + OFF.v); else super(...(a as [])); }
  static now() { return RD.now() + OFF.v; }
}
// deno-lint-ignore no-explicit-any
(globalThis as any).Date = FakeDate;
const clock = (wib: string) => { OFF.v = RD.parse(wib + "+07:00") - RD.now(); };
clock("2026-12-13T07:00:00");

const { bot, realFetch, tg, U, initData } = await import("./sim_lib.ts");
await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
const sch = await import("/home/claude/date-ssistant/supabase/functions/date/schedule.ts");
const dbm = await import("/home/claude/date-ssistant/supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
const sql = dbm.sql;
// deno-lint-ignore no-explicit-any
const G = globalThis as any;

let pass = 0, fail = 0; const temuan: string[] = [];
const ok = (k: string, name: string, cond: boolean, info = "") => {
  cond ? pass++ : fail++;
  console.log(`${cond ? "✅" : "❌"} [${k}] ${name}${info ? " → " + info : ""}`);
};
const note = (k: string, s: string) => { temuan.push(`[${k}] ${s}`); console.log(`🔎 TEMUAN [${k}] ${s}`); };

Object.assign(U, {
  sherli: { id: 2002, first_name: "Sherli", last_name: "Lie" }, sam: { id: 2001, first_name: "Sam" },
  lisda: { id: 2003, first_name: "Lisda" }, irene: { id: 2004, first_name: "Irene" },
  agnes: { id: 2006, first_name: "Agnes" }, maria1: { id: 2007, first_name: "Maria", last_name: "Andini" },
  maria2: { id: 2008, first_name: "Maria", last_name: "Tan" }, yordan: { id: 2009, first_name: "Yordan" },
  venny: { id: 2010, first_name: "Venny" }, ribka: { id: 2011, first_name: "Ribka" },
});
const call = async (who: string, action: string, data: Record<string, unknown> = {}) => {
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": await initData(U[who]) }, body: JSON.stringify({ action, ...data }) });
  return { status: r.status, body: await r.json() };
};
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const tap = (w: string, data: string) => bot({ callback_query: { id: "q" + Math.random(), from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } });
const notify = async (slot: string, extra: Record<string, unknown> = {}) => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot, ...extra }) })).json();
const popups = (from: number) => tg.slice(from).filter((c) => c.method === "answerCallbackQuery").map((c) => String(c.body.text));
const msgsTo = (w: string, from: number) => tg.slice(from).filter((c) => c.method === "sendMessage" && Number(c.body.chat_id) === U[w].id).map((c) => String(c.body.text));
const setSheet = (body: string) => { G.__sheet = { status: 200, type: "text/csv", body }; sch.invalidateSchedule(); };
const H = "Date,Online/Offline,Sharing Firman,MAKAN 1,MAKAN 2\n";
const evOn = async (d: string) => await sql`select id, kind, title, starts_at from date.events where status = 'scheduled' and (starts_at at time zone 'Asia/Jakarta')::date = ${d}`;
const resetWeek = async () => { await sql`delete from date.events`; await sql`delete from date.notification_log`; await sql`update date.settings set value = '' where key = 'skip_date'`; dbm.invalidateConfig?.(); };

// ---------- persiapan ----------
for (const w of ["fer", "sherli", "sam", "lisda", "irene", "agnes", "maria1", "maria2", "yordan", "venny", "ribka"]) await start(w);
// deno-lint-ignore no-explicit-any
const ms = (await call("fer", "members.list")).body as any[];
const id = (n: string) => ms.find((m) => m.name === n).id;
for (const n of ["Sherli Lie", "Sam", "Lisda", "Irene", "Agnes", "Maria Andini", "Maria Tan", "Venny", "Ribka"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Sherli Lie"), role: "ct" });
await call("fer", "members.set_status", { id: id("Venny"), status: "inactive" }); // Venny nonaktif, Yordan masih pending
await sql`update date.members set bot_started = true`;
await call("fer", "settings.update", { schedule_sheet_url: "https://docs.google.com/spreadsheets/d/CONTOH/edit?gid=1" });

// ---------- K1: DL dan CT menekan "Sesuai jadwal" bersamaan ----------
setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Agnes\n");
clock("2026-12-14T09:00:00");
let mark = tg.length;
await Promise.all([tap("fer", "w:c:2026-12-17"), tap("sherli", "w:c:2026-12-17")]);
let evs = await evOn("2026-12-17");
const invitesSam = msgsTo("sam", mark).filter((t) => t.includes("baru dijadwalkan")).length;
ok("K1", "Dua tekan bersamaan → tetap 1 acara", evs.length === 1, `${evs.length} acara, undangan ke Sam: ${invitesSam}x`);
if (evs.length > 1) note("K1", `Race condition: DL & CT menekan konfirmasi di detik yang sama → ${evs.length} acara dan undangan ganda (Sam menerima ${invitesSam} undangan).`);

// ---------- K2: Agnes menekan "Saya ambil" dua kali bersamaan ----------
await resetWeek(); setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Irene\n");
await tap("fer", "w:c:2026-12-17");
const dk = (await sql`select d.id from date.duties d join date.events e on e.id = d.event_id where d.role = 'Konsumsi'`)[0].id;
await call("sam", "duties.swap_request", { duty_id: dk, to_member_id: id("Agnes") });
const sw = (await sql`select id from date.duty_swaps where status = 'pending'`)[0].id;
mark = tg.length;
await Promise.all([tap("agnes", `s:${sw}:y`), tap("agnes", `s:${sw}:y`)]);
const asg = await sql`select m.first_name from date.duty_assignees a join date.members m on m.id = a.member_id where a.duty_id = ${dk} order by 1`;
ok("K2", "Dobel tekan 'Saya ambil' → Agnes masuk sekali, Sam keluar", asg.map((r) => r.first_name).join(",") === "Agnes,Irene", asg.map((r) => r.first_name).join(","));
ok("K2", "Sam hanya dikabari sekali", msgsTo("sam", mark).length === 1, `${msgsTo("sam", mark).length} pesan`);

// ---------- K3: baris Online tapi kolom MAKAN terisi ----------
await resetWeek(); setSheet(H + "17 Dec 2026,Online,Irene,Sam,Lisda\n");
clock("2026-12-13T08:00:00");
let r = await notify("pagi", { dry_run: true });
const t3 = String(r.planning?.text ?? "");
ok("K3", "Saran online tidak memuat Konsumsi", !t3.includes("Konsumsi"), t3.includes("Konsumsi") ? "Konsumsi ikut disarankan" : "hanya Firman");
if (t3.includes("Konsumsi")) note("K3", "Baris Online dengan MAKAN terisi membuat tugas Konsumsi untuk acara online. Aturanmu: online hanya Firman.");

// ---------- K4: dua anggota bernama Maria ----------
await resetWeek(); setSheet(H + "17 Dec 2026,Offline,Maria,Sam,Lisda\n");
r = await notify("pagi", { dry_run: true });
ok("K4", "Nama 'Maria' ganda → ditandai tidak dikenali (tidak ditebak)", String(r.planning.text).includes("Nama tidak dikenali:</b> Maria"));
await sql`insert into date.member_aliases values ('maria', ${id("Maria Andini")})`;
sch.invalidateSchedule();
r = await notify("pagi", { dry_run: true });
ok("K4", "Setelah alias 'maria' → Maria Andini", String(r.planning.text).includes("Maria Andini") && !String(r.planning.text).includes("tidak dikenali"));
await sql`delete from date.member_aliases`;

// ---------- K5: nama anggota pending / nonaktif ----------
setSheet(H + "17 Dec 2026,Offline,Yordan,Venny,Sam\n");
r = await notify("pagi", { dry_run: true });
const t5 = String(r.planning.text);
const l5 = t5.split("\n").find((l) => l.includes("Belum aktif")) ?? "";
ok("K5", "Yordan (pending) & Venny (nonaktif) dibedakan dari nama tak dikenal", l5.includes("Yordan (belum disetujui)") && l5.includes("Venny (nonaktif)") && !t5.includes("tidak dikenali"), l5);

// ---------- K6: tanggal sheet hari Rabu, bukan Kamis ----------
await resetWeek(); setSheet(H + "16 Dec 2026,Offline,Lisda,Sam,Irene\n");
r = await notify("pagi", { dry_run: true });
ok("K6", "Acara Rabu 16 Des di sheet → target Rabu", r.planning.target === "2026-12-16", r.planning.target);

// ---------- K7: format sheet lama / tidak rapi ----------
await resetWeek();
setSheet("Tanggal,Online/Offline,Sharing Firman,PW,Makan 1,Makan 2,,Rekap,Jumlah\n" +
  "\"Kamis, 17 Des 2026\", offline ,Lisda , Sherli,Sam & Irene,-,,Lisda,3\n");
r = await notify("pagi", { dry_run: true });
const t7 = String(r.planning.text);
ok("K7", "Header 'Tanggal', kolom PW & rekap diabaikan, 'Sam & Irene' dipecah", t7.includes("Firman / Sharing: Lisda") && t7.includes("Konsumsi: Sam, Irene") && !t7.includes("Sherli"), t7.split("\n").filter((l) => l.startsWith("•")).join(" | "));

// ---------- K8: tanggal tanpa tahun di awal tahun ----------
await resetWeek(); clock("2027-01-03T08:00:00");
setSheet(H + "7 Jan,Offline,Lisda,Sam,Irene\n31 Dec,Libur,,,\n");
r = await notify("pagi", { dry_run: true });
ok("K8", "'7 Jan' tanpa tahun di Jan 2027 → 2027-01-07", r.planning.target === "2027-01-07", r.planning.target);
clock("2026-12-13T08:00:00");

// ---------- K9: libur ditekan setelah acara sudah dibuat ----------
await resetWeek(); setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Irene\n");
await tap("fer", "w:c:2026-12-17"); mark = tg.length;
await tap("sherli", "w:x:2026-12-17");
evs = await evOn("2026-12-17");
ok("K9", "Libur ditolak bila acara sudah ada; acara tetap", evs.length === 1 && popups(mark).some((p) => p.startsWith("Sudah ada acara")), popups(mark).join(" | "));

// ---------- K10: sheet diubah setelah konfirmasi ----------
setSheet(H + "17 Dec 2026,Offline,Irene,Sam,Lisda\n");
const fir = await sql`select m.first_name from date.duties d join date.duty_assignees a on a.duty_id = d.id join date.members m on m.id = a.member_id where d.role = 'Firman / Sharing'`;
ok("K10", "Perubahan sheet setelah konfirmasi tidak ikut (Firman tetap Lisda)", fir[0]?.first_name === "Lisda", fir[0]?.first_name);
note("K10", "Sheet diubah setelah acara dikonfirmasi → app tidak ikut berubah, dan tidak ada peringatan. Perubahan setelah konfirmasi harus diatur manual di tab Jadwal.");

// ---------- K11: cron terpanggil dua kali bersamaan ----------
await resetWeek(); setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Irene\n"); mark = tg.length;
await Promise.all([notify("pagi"), notify("pagi")]);
const plans = msgsTo("fer", mark).filter((t) => t.includes("belum dikonfirmasi")).length;
ok("K11", "Cron dobel → DL tetap dapat 1 pengingat", plans === 1, `${plans}x`);

// ---------- K12: Kamis sore, acara belum dibuat ----------
await resetWeek(); clock("2026-12-17T18:00:00"); setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Irene\n"); mark = tg.length;
await notify("sore");
ok("K12", "Kamis 18.00 masih diingatkan untuk acara malam itu", msgsTo("fer", mark).some((t) => t.includes("belum dikonfirmasi")));
clock("2026-12-17T19:20:00"); mark = tg.length;
await tap("fer", "w:c:2026-12-17");
ok("K12", "Konfirmasi lewat jam 19.00 → ditolak 'Waktunya sudah lewat'", popups(mark).some((p) => p.includes("sudah lewat")), popups(mark).join(" | "));
clock("2026-12-18T08:00:00"); r = await notify("pagi", { dry_run: true });
ok("K12", "Jumat pagi target pindah ke Kamis berikutnya", r.planning.target === "2026-12-24", r.planning.target);

// ---------- K13: pengganti yang sudah punya tugas lain di acara yang sama ----------
await resetWeek(); clock("2026-12-14T09:00:00"); setSheet(H + "17 Dec 2026,Offline,Lisda,Sam,Irene\n");
await tap("fer", "w:c:2026-12-17");
const dK = (await sql`select id from date.duties where role = 'Konsumsi'`)[0].id;
const rr = await call("sam", "duties.swap_request", { duty_id: dK, to_member_id: id("Lisda") });
ok("K13", "Lisda (sudah Firman) boleh diminta menggantikan Konsumsi", rr.status === 200, `status ${rr.status}`);
note("K13", "Satu orang bisa memegang dua tugas di acara yang sama lewat Cari pengganti (contoh: Lisda Firman + Konsumsi). Tidak diblokir; putuskan apakah perlu peringatan.");

// ---------- K14: anggota biasa menekan tombol perencanaan (pesan diteruskan) ----------
await resetWeek(); mark = tg.length;
await tap("sam", "w:c:2026-12-17");
ok("K14", "Anggota biasa tidak bisa konfirmasi acara", (await evOn("2026-12-17")).length === 0 && popups(mark).some((p) => p.includes("Khusus")));

// ---------- K15: skala 40 anggota ----------
await resetWeek();
for (let i = 0; i < 30; i++) {
  const u = { id: 5000 + i, first_name: `Anggota${i}` }; U["x" + i] = u; await start("x" + i);
}
// deno-lint-ignore no-explicit-any
const pend = ((await call("fer", "members.list")).body as any[]).filter((m) => m.status === "pending" && m.name.startsWith("Anggota"));
for (const m of pend) await call("fer", "members.approve", { id: m.id, accept: true });
await sql`update date.members set bot_started = true`;
clock("2026-12-14T09:00:00");
let t0 = RD.now(); await tap("fer", "w:c:2026-12-17"); const tConfirm = RD.now() - t0;
clock("2026-12-15T08:00:00");
t0 = RD.now(); const rn = await notify("pagi"); const tNotify = RD.now() - t0;
ok("K15", `40 anggota: konfirmasi ${tConfirm} ms, pengingat pagi ${tNotify} ms (lokal, tanpa jeda Telegram)`, tConfirm < 10000 && tNotify < 10000, `terkirim ${rn.sent}`);

console.log(`\n${pass} lulus, ${fail} gagal`);
console.log("TEMUAN:\n" + temuan.join("\n"));
await sql.end(); Deno.exit(0);
