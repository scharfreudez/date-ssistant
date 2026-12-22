// Simulasi: saran jadwal dari Google Sheet, alias nama, konfirmasi 1 ketukan, Libur/Hangout, sheet gagal, pengganti tugas.
// Jam dibekukan ke Senin 14 Des 2026 08.00 WIB agar hasil tidak bergantung hari uji dijalankan (jendela perencanaan mulai Minggu).
const RD = Date; const OFF = RD.parse("2026-12-14T08:00:00+07:00") - RD.now();
class FakeDate extends RD {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) { if (a.length === 0) super(RD.now() + OFF); else super(...(a as [])); }
  static now() { return RD.now() + OFF; }
}
// deno-lint-ignore no-explicit-any
(globalThis as any).Date = FakeDate;
import { bot, call, realFetch, sent, tg, U } from "./sim_lib.ts";
await import("../supabase/functions/date/index.ts");
const core = await import("../supabase/functions/date/core.ts");
const sch = await import("../supabase/functions/date/schedule.ts");
const dbm = await import("../supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0; const log: string[] = [];
const ok = (sec: string, name: string, cond: boolean, extra?: unknown) => { log.push(`${cond ? "✅" : "❌"} [${sec}] ${name}${cond ? "" : "  → " + JSON.stringify(extra)?.slice(0, 400)}`); if (!cond) fails++; };
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const cb = (w: string, data: string) => bot({ callback_query: { id: "q", from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } });
const notify = async (slot = "pagi", extra = {}) => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot, ...extra }) })).json();
const sql = dbm.sql;
const G = globalThis as any;
const lastTo = (w: string, re: RegExp) => [...sent(U[w].id)].reverse().find((c) => re.test(c.body.text ?? ""));

// ---------- 1. parser murni, memakai file asli Fer ----------
const raw = await Deno.readTextFile("/mnt/user-data/uploads/17c3088c-Jadwal_Date_Palmerah_3").catch(() => "");
if (raw) {
  const tab = raw.split("## Sheet name: New 2026\n")[1].split("\n## Sheet name:")[0];
  const p = sch.parseSchedule(tab, "2026-12-10") as { rows: any[] };
  const d = (x: string) => p.rows.find((r) => r.date === x);
  ok("Parser", "File asli (tab New 2026): 51 tanggal terbaca", p.rows.length === 51, p.rows.length);
  ok("Parser", "10 Des: Offline, Firman Lisda, Konsumsi Sam+Febe", d("2026-12-10")?.kind === "offline" && d("2026-12-10").firman.join() === "Lisda" && d("2026-12-10").makan.join() === "Sam,Febe", d("2026-12-10"));
  ok("Parser", "17 Des Libur; 5 Nov Online tanpa konsumsi; 29 Okt Hangout kosong", d("2026-12-17").kind === "libur" && d("2026-11-05").kind === "online" && d("2026-11-05").makan.length === 0 && d("2026-10-29").kind === "hangout" && !d("2026-10-29").firman.length);
  ok("Parser", "Kolom rekap di kanan (Online/PW/Makan/New Joiner) tidak ikut terbaca", !p.rows.some((r) => r.makan.some((n: string) => /^\d+$/.test(n))));
}
const P = (csv: string, today = "2026-12-10") => sch.parseSchedule(csv, today) as any;
const hdr = "Date,Online/Offline,Sharing Firman,MAKAN 1,MAKAN 2\n";
ok("Parser", "Tanggal berbagai format", ["17 Dec 2026", "Kamis, 17 Des 2026", "2026-12-17", "17/12/2026", "17 Dec"].every((x) => sch.parseSheetDate(x, "2026-12-10") === "2026-12-17"));
ok("Parser", "Tanggal tanpa tahun memilih tahun terdekat (7 Jan dibaca 30 Des → tahun depan)", sch.parseSheetDate("7 Jan", "2026-12-30") === "2027-01-07");
ok("Parser", "Tanggal mustahil (31 Nov) ditolak", sch.parseSheetDate("31 Nov 2026", "2026-12-10") === null);
ok("Parser", "Nama: pemisah / , & dan, tanda '-' dan #REF! diabaikan", sch.splitNames("Sam/Febe, Dedy & Rita dan Irene").length === 5 && sch.splitNames("-").length === 0 && sch.splitNames("#REF!").length === 0);
ok("Parser", "CSV dengan kutip dan koma di dalam sel", P(hdr + '"17 Dec 2026",Offline,"Sam, Jr",Febe,Dedy\n').rows[0].firman.length === 2);
ok("Parser", "Header tidak ada → error jelas", !!P("a,b\n1,2\n").error);
ok("Link", "Link sheet → URL ekspor CSV per tab", sch.sheetCsvUrl("https://docs.google.com/spreadsheets/d/ABC_123/edit?gid=203990182#gid=203990182") === "https://docs.google.com/spreadsheets/d/ABC_123/export?format=csv&gid=203990182");

// ---------- 2. anggota & alias ----------
for (const w of ["fer", "andi", "citra", "dewi", "eka"]) await start(w);
const ms = (await call("fer", "members.list")).body; const id = (n: string) => ms.find((m: any) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi", "Eka"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });
for (const w of ["fer", "andi", "citra", "dewi", "eka"]) { await sql`update date.members set bot_started = true where telegram_id = ${U[w].id}`; }
// Dedi (nama di sheet "Dedy") → alias ke Eka; "Ferdinand" → alias ke Fer
await sql`insert into date.member_aliases (alias, member_id) values ('dedy', ${id("Eka")}), ('ferdinand', ${id("Fer")})`;
const mem = (await sql`select id, first_name, last_name, username, status from date.members`) as any[];
const al = (await sql`select alias, member_id from date.member_aliases`) as any[];
const rs = sch.resolveNames(["Andi", " citra.", "Dedy", "Ferdinand", "Xavier", "FER"], mem, al);
ok("Alias", "Nama depan cocok tanpa peduli huruf/spasi/titik", rs.get("Andi")?.first_name === "Andi" && rs.get(" citra.")?.first_name === "Citra" && rs.get("FER")?.first_name === "Fer");
ok("Alias", "Alias memetakan Dedy→Eka dan Ferdinand→Fer", rs.get("Dedy")?.first_name === "Eka" && rs.get("Ferdinand")?.first_name === "Fer");
ok("Alias", "Nama tak dikenal → null (tidak ditebak)", rs.get("Xavier") === null);

// ---------- 3. sheet → pengingat DL/CT ----------
const today = core.todayWIB();
const addD = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const wd = new Date(Date.parse(today + "T00:00:00Z")).getUTCDay();
// acara mingguan = 3 hari lagi (dalam jendela); sesuaikan weekly_day
const T = addD(today, 3);
await call("fer", "settings.update", { weekly_day: new Date(Date.parse(T + "T00:00:00Z")).getUTCDay() });
const dm = (d: string) => { const [y, m, dd] = d.split("-"); return `${+dd} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m - 1]} ${y}`; };
const setSheet = (body: string, status = 200, type = "text/csv") => { G.__sheet = { status, body, type }; sch.invalidateSchedule(); };
const SHEET = "https://docs.google.com/spreadsheets/d/TESTID/edit?gid=1";
r_settings: {
  const r = await call("citra", "settings.update", { schedule_sheet_url: SHEET });
  ok("Pengaturan", "DM tidak bisa memasang link sheet", r.status === 403);
  const bad = await call("fer", "settings.update", { schedule_sheet_url: "https://evil.example/x" });
  ok("Pengaturan", "Link bukan Google Sheet ditolak", bad.status === 400);
  const good = await call("fer", "settings.update", { schedule_sheet_url: SHEET, online_time: "19:30" });
  ok("Pengaturan", "Link sheet + jam online tersimpan", good.status === 200);
}
setSheet(hdr + `${dm(T)},Offline,Andi,Citra,Dedy\n${dm(addD(T, 7))},Online,Fer,-,-\n`);
tg.length = 0;
let n = await notify("pagi");
let msgF = lastTo("fer", /belum dikonfirmasi/);
ok("Saran", "08.00: DL & CT dapat saran dari sheet", n.planning.needed && n.planning.sent === 2 && !!msgF, n.planning);
const txt = msgF?.body.text ?? "";
ok("Saran", "Pesan memuat jenis, jam 19.00, Firman Andi, Konsumsi Citra & Eka (via alias Dedy)", /DATE offline/.test(txt) && /19\.00/.test(txt) && /Firman \/ Sharing: Andi/.test(txt) && /Konsumsi: Citra, Eka/.test(txt), txt);
const mk = JSON.stringify(msgF?.body.reply_markup);
ok("Saran", "Tombol: Sesuai jadwal, Ganti jadi online/hangout, app, Libur", mk.includes(`w:c:${T}`) && mk.includes(`w:o:${T}`) && mk.includes(`w:h:${T}`) && !mk.includes(`w:d:${T}`) && mk.includes(`w:x:${T}`), mk);
ok("Saran", "DM tidak dapat pengingat perencanaan", !lastTo("citra", /belum dikonfirmasi/));
tg.length = 0; n = await notify("sore");
ok("Saran", "18.00: pengingat kedua hari itu terkirim ke DL & CT (slot sendiri)", n.planning.sent === 2 && !!lastTo("andi", /belum dikonfirmasi/), n.planning);
tg.length = 0; n = await notify("sore");
ok("Saran", "Cron 18.00 terpanggil dua kali → tidak dobel", n.planning.sent === 0);
tg.length = 0; n = await notify("siang");
ok("Saran", "12.00 tidak mengirim pengingat perencanaan", !n.planning.needed && !lastTo("fer", /belum dikonfirmasi/));

// ---------- 4. konfirmasi satu ketukan ----------
tg.length = 0;
await cb("citra", `w:c:${T}`);
ok("Konfirmasi", "DM tidak bisa konfirmasi (acara tidak dibuat)", (await sql`select count(*)::int c from date.events`)[0].c === 0);
await cb("andi", `w:c:${T}`);
const ev = (await sql`select id, kind, title, location, to_char(starts_at at time zone 'Asia/Jakarta','HH24:MI') t from date.events`) as any[];
ok("Konfirmasi", "CT tap 'Sesuai jadwal' → DATE offline 19:00 di Brokoli House", ev.length === 1 && ev[0].kind === "date" && ev[0].t === "19:00" && ev[0].location === "Brokoli House", ev);
const duties = (await sql`select d.role, array_agg(m.first_name order by m.first_name) names from date.duties d join date.duty_assignees a on a.duty_id = d.id join date.members m on m.id = a.member_id group by d.role order by d.role`) as any[];
ok("Konfirmasi", "Tugas otomatis: Firman/Sharing=Andi, Konsumsi=Citra+Eka (2 orang)", duties.length === 2 && duties.find((d) => d.role === "Firman / Sharing")?.names.join() === "Andi" && duties.find((d) => d.role === "Konsumsi")?.names.join() === "Citra,Eka", duties);
ok("Konfirmasi", "Undangan RSVP terkirim ke anggota dan yang bertugas dikabari", !!lastTo("dewi", /DATE offline/) && !!lastTo("citra", /Kamu dapat jadwal tugas/) && !!lastTo("eka", /Kamu dapat jadwal tugas/));
ok("Konfirmasi", "Balasan ke CT merangkum acara & tugas", /dibuat untuk/.test(lastTo("andi", /dibuat untuk/)?.body.text ?? "") && /Konsumsi: Citra, Eka/.test(lastTo("andi", /dibuat untuk/)?.body.text ?? ""));
await cb("fer", `w:c:${T}`);
ok("Konfirmasi", "Ketukan kedua (DL) tidak membuat acara/tugas dobel", (await sql`select count(*)::int c from date.events`)[0].c === 1 && (await sql`select count(*)::int c from date.duties`)[0].c === 2);
tg.length = 0; await sql`delete from date.notification_log`; n = await notify("pagi");
ok("Konfirmasi", "Setelah satu DL/CT konfirmasi → pengingat berhenti untuk semua", !n.planning.needed && n.planning.sent === 0, n.planning);
tg.length = 0; n = await notify("sore");
ok("Konfirmasi", "18.00 juga berhenti", !n.planning.needed && n.planning.sent === 0);

// ---------- 5. nama tak dikenal, Libur, Hangout, Online ----------
await sql`delete from date.events`; await sql`delete from date.notification_log`;
setSheet(hdr + `${dm(T)},Offline,Xavier,Citra,Dedy\n`);
tg.length = 0; n = await notify("pagi");
ok("Nama", "Nama 'Xavier' tidak dikenali → DL & CT diberi tahu + disuruh minta alias", n.planning.sent === 2 && /Nama tidak dikenali:<\/b> Xavier/.test(lastTo("fer", /belum dikonfirmasi/)?.body.text ?? "") && /alias/.test(lastTo("andi", /belum dikonfirmasi/)?.body.text ?? ""), n.planning.text);
tg.length = 0; await cb("fer", `w:c:${T}`);
const dn = (await sql`select d.role, array_agg(m.first_name) names from date.duties d join date.duty_assignees a on a.duty_id = d.id join date.members m on m.id = a.member_id group by d.role`) as any[];
ok("Nama", "Konfirmasi tetap jalan: tugas Konsumsi dibuat, Firman (nama tak dikenal) dilewati dan dilaporkan", dn.length === 1 && dn[0].role === "Konsumsi" && /Xavier/.test(lastTo("fer", /dibuat untuk/)?.body.text ?? ""), dn);
await sql`delete from date.events`; await sql`delete from date.notification_log`;
// alias ditambah → nama dikenali
await sql`insert into date.member_aliases (alias, member_id) values ('xavier', ${id("Dewi")})`; sch.invalidateSchedule();
tg.length = 0; n = await notify("pagi");
ok("Nama", "Setelah alias 'xavier' ditambahkan → dikenali, tanpa peringatan", !/Nama tidak dikenali/.test(n.planning.text) && /Firman \/ Sharing: Dewi/.test(n.planning.text), n.planning.text);
await sql`delete from date.notification_log`;

setSheet(hdr + `${dm(T)},Libur,,,\n`);
tg.length = 0; n = await notify("pagi");
ok("Libur", "Sheet menulis Libur → tidak ada pengingat apa pun ke DL/CT", !n.planning.needed && n.planning.sent === 0 && !lastTo("fer", /belum dikonfirmasi/), n.planning);
ok("Libur", "Beranda DL tanpa banner perencanaan", (await call("fer", "home")).body.lead.plan === null);

setSheet(hdr + `${dm(T)},Hangout,,-,-\n`);
tg.length = 0; n = await notify("pagi");
ok("Hangout", "Saran Hangout tanpa tugas", /Hangout/.test(n.planning.text) && !/Konsumsi|Firman/.test(n.planning.text), n.planning.text);
await cb("andi", `w:c:${T}`);
const hv = (await sql`select kind, title, to_char(starts_at at time zone 'Asia/Jakarta','HH24:MI') t from date.events`) as any[];
ok("Hangout", "Hangout 19:00, tanpa tugas, undangan RSVP tetap terkirim", hv.length === 1 && hv[0].kind === "hangout" && hv[0].t === "19:00" && (await sql`select count(*)::int c from date.duties`)[0].c === 0 && !!lastTo("dewi", /Hangout/));
await sql`delete from date.events`; await sql`delete from date.notification_log`;

setSheet(hdr + `${dm(T)},Online,Andi,-,-\n`);
tg.length = 0; await notify("pagi"); await cb("fer", `w:c:${T}`);
const ov = (await sql`select kind, to_char(starts_at at time zone 'Asia/Jakarta','HH24:MI') t, online_url from date.events`) as any[];
ok("Online", "DATE online 19:30 dengan link Discord + hanya tugas Firman", ov.length === 1 && ov[0].kind === "date_online" && ov[0].t === "19:30" && !!ov[0].online_url && (await sql`select count(*)::int c from date.duties`)[0].c === 1, ov);
await sql`delete from date.events`; await sql`delete from date.notification_log`;

// ganti jenis dari saran: sheet bilang Offline, DL pilih Online
setSheet(hdr + `${dm(T)},Offline,Andi,Citra,Dedy\n`);
await cb("fer", `w:o:${T}`);
const sw = (await sql`select kind, to_char(starts_at at time zone 'Asia/Jakarta','HH24:MI') t from date.events`) as any[];
ok("Ganti jenis", "Sheet Offline, DL pilih Online → acara online 19:30", sw.length === 1 && sw[0].kind === "date_online" && sw[0].t === "19:30", sw);
await sql`delete from date.events`; await sql`delete from date.notification_log`;

// ---------- 6. tanggal sheet lain dari default (mis. Senin) ----------
const mon = addD(today, 1); // lebih awal dari T, dalam jendela
setSheet(hdr + `${dm(mon)},Offline,Andi,Citra,Dedy\n${dm(T)},Online,Fer,-,-\n`);
tg.length = 0; n = await notify("pagi");
ok("Tanggal", "Tanggal sheet paling awal dalam jendela dipakai, bukan hari default", n.planning.target === mon, n.planning);
await sql`delete from date.notification_log`;

// ---------- 7. sheet gagal dibaca → DL/CT diberi tahu ----------
setSheet("", 403, "text/html");
tg.length = 0; n = await notify("pagi");
let bad = lastTo("fer", /belum dikonfirmasi/)?.body.text ?? "";
ok("Gagal", "Sheet tidak bisa diakses → DL & CT diberitahu alasannya + tombol manual (offline/online/hangout)", n.planning.sent === 2 && /tidak bisa dibaca/.test(bad) && /403/.test(bad) && JSON.stringify(lastTo("fer", /belum dikonfirmasi/)?.body.reply_markup).includes("w:h:"), bad);
await sql`delete from date.notification_log`;
setSheet("<!DOCTYPE html><html>login</html>", 200, "text/html");
tg.length = 0; await notify("pagi");
ok("Gagal", "Halaman login Google (belum di-share) → pesan 'siapa pun dengan link'", /siapa pun dengan link/.test(lastTo("fer", /belum dikonfirmasi/)?.body.text ?? ""));
await sql`delete from date.notification_log`;
setSheet("Foo,Bar\n1,2\n");
tg.length = 0; await notify("pagi");
ok("Gagal", "Header berubah → 'header kolom tidak ditemukan'", /header kolom/.test(lastTo("fer", /belum dikonfirmasi/)?.body.text ?? ""));
await sql`delete from date.notification_log`;
G.__sheet = { throw: true }; sch.invalidateSchedule();
tg.length = 0; await notify("pagi");
ok("Gagal", "Timeout → dilaporkan, bot tidak crash", /timeout/.test(lastTo("fer", /belum dikonfirmasi/)?.body.text ?? ""));
tg.length = 0; await sql`delete from date.notification_log`;
setSheet("", 500, "text/plain"); await cb("fer", `w:c:${T}`);
ok("Gagal", "Tap 'Sesuai jadwal' saat sheet rusak → ditolak dengan pesan jelas, tidak ada acara", (await sql`select count(*)::int c from date.events`)[0].c === 0);
await cb("fer", `w:d:${T}`);
ok("Gagal", "Pilih manual saat sheet rusak → acara dibuat tanpa tugas + peringatan sheet", (await sql`select count(*)::int c from date.events`)[0].c === 1 && /Google Sheet tidak bisa dibaca/.test(lastTo("fer", /dibuat untuk/)?.body.text ?? ""));
await sql`delete from date.events`; await sql`delete from date.notification_log`;
await call("fer", "settings.update", { schedule_sheet_url: "" }); sch.invalidateSchedule();
tg.length = 0; n = await notify("pagi");
ok("Gagal", "Link sheet dikosongkan → kembali ke pesan lama tanpa peringatan error", n.planning.needed && !/tidak bisa dibaca/.test(n.planning.text) && /Pilih jenis acaranya/.test(n.planning.text), n.planning.text);

// ---------- 8. pengganti tugas ----------
await sql`delete from date.events`;
const evId = (await call("fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: new Date(Date.now() + 3 * 864e5).toISOString(), broadcast: false })).body.event.id;
const duty = (await call("fer", "duties.save", { event_id: evId, role: "Konsumsi", member_ids: [id("Citra"), id("Eka")], notify: false })).body.duty;
let r = await call("dewi", "duties.swap_options", { duty_id: duty.id });
ok("Pengganti", "Anggota yang tidak bertugas tidak bisa membuka opsi (403)", r.status === 403, r);
r = await call("citra", "duties.swap_options", { duty_id: duty.id });
ok("Pengganti", "Pemilik tugas melihat SEMUA anggota aktif yang belum bertugas (kecuali dirinya & partner)", r.status === 200 && r.body.candidates.map((c: any) => c.name).sort().join() === "Andi,Dewi,Fer" && r.body.assignees.length === 2, r.body);
tg.length = 0;
r = await call("citra", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Dewi") });
ok("Pengganti", "Citra minta Dewi menggantikan", r.status === 200 && r.body.to === "Dewi", r);
const req = lastTo("dewi", /Permintaan menggantikan tugas/)?.body.text ?? "";
ok("Pengganti", "Pesan ke Dewi jelas: acara, tugas, menggantikan siapa, partner, kapan", /Konsumsi/.test(req) && /DATE Mingguan/.test(req) && /Menggantikan: Citra/.test(req) && /Bareng: Eka/.test(req) && /\d{4}|Des|Jan|Feb|Mar/.test(req), req);
ok("Pengganti", "Hanya Dewi yang dikabari saat permintaan dibuat (tidak ada DM lain)", tg.filter((c) => c.method === "sendMessage").every((c) => c.body.chat_id === U.dewi.id));
ok("Pengganti", "Tugas belum pindah sebelum Dewi menjawab", (await sql`select count(*)::int c from date.duty_assignees where duty_id = ${duty.id} and member_id = ${id("Citra")}`)[0].c === 1);
const swapId = (await sql`select id from date.duty_swaps where status = 'pending'`)[0].id;
ok("Pengganti", "Daftar tugas menampilkan permintaan yang menunggu", (await call("citra", "duties.list")).body.duties[0].swaps?.[0]?.to_name === "Dewi");
r = await call("eka", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer"), from_member_id: id("Citra") });
ok("Pengganti", "Partner tidak bisa mencarikan pengganti untuk orang lain (403)", r.status === 403, r);
r = await call("citra", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Eka") });
ok("Pengganti", "Tidak boleh memilih orang yang sudah bertugas", r.status === 400, r);
tg.length = 0; await cb("eka", `s:${swapId}:y`);
ok("Pengganti", "Orang lain tidak bisa menjawab permintaan untuk Dewi", (await sql`select status from date.duty_swaps where id = ${swapId}`)[0].status === "pending");
await cb("dewi", `s:${swapId}:y`);
const asg = (await sql`select m.first_name, a.status from date.duty_assignees a join date.members m on m.id = a.member_id where a.duty_id = ${duty.id} order by 1`) as any[];
ok("Pengganti", "Dewi 'Saya ambil' → Dewi menggantikan Citra, status langsung terkonfirmasi", asg.map((x) => x.first_name).join() === "Dewi,Eka" && asg.find((x) => x.first_name === "Dewi").status === "confirmed", asg);
ok("Pengganti", "Citra dikabari + DL/CT dikabari; Dewi dapat konfirmasi", !!lastTo("citra", /menggantikan tugasmu/) && !!lastTo("fer", /menggantikan Citra/) && !!lastTo("andi", /menggantikan Citra/) && !!lastTo("dewi", /Kamu sekarang bertugas/));
tg.length = 0; await cb("dewi", `s:${swapId}:y`);
ok("Pengganti", "Tombol ditekan dua kali → tidak memindahkan lagi", (await sql`select count(*)::int c from date.duty_assignees where duty_id = ${duty.id}`)[0].c === 2);
// DL/CT atas nama orang lain + ditolak
r = await call("andi", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer"), from_member_id: id("Eka") });
ok("Pengganti", "CT bisa mencarikan pengganti untuk Eka (pilih siapa yang digantikan)", r.status === 200 && r.body.from === "Eka", r);
const sw2 = (await sql`select id from date.duty_swaps where status = 'pending'`)[0].id;
tg.length = 0; await cb("fer", `s:${sw2}:n`);
ok("Pengganti", "Fer menolak → tugas tetap pada Eka; CT (peminta) dikabari", (await sql`select count(*)::int c from date.duty_assignees where duty_id = ${duty.id} and member_id = ${id("Eka")}`)[0].c === 1 && !!lastTo("andi", /tidak bisa menggantikan Eka/));
r = await call("andi", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer") });
ok("Pengganti", "DL/CT tanpa menyebut siapa yang digantikan saat ada >1 pemilik → diminta memilih", r.status === 400 && /Pilih dulu/.test(r.body.error), r);
// batalkan
r = await call("andi", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer"), from_member_id: id("Eka") });
const sw3 = (await sql`select id from date.duty_swaps where status = 'pending'`)[0].id;
tg.length = 0; r = await call("andi", "duties.swap_cancel", { id: sw3 });
ok("Pengganti", "Permintaan bisa dibatalkan; Fer dikabari tidak perlu menanggapi", r.body.changed === true && !!lastTo("fer", /dibatalkan/));
await cb("fer", `s:${sw3}:y`);
ok("Pengganti", "Menjawab permintaan yang sudah dibatalkan tidak memindahkan tugas", (await sql`select count(*)::int c from date.duty_assignees where duty_id = ${duty.id} and member_id = ${id("Fer")}`)[0].c === 0);
// pengganti belum membuka bot (Telegram menolak 403) → permintaan tidak menggantung
G.__tgFail = new Set([U.fer.id]);
tg.length = 0;
r = await call("andi", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer"), from_member_id: id("Eka") });
ok("Pengganti", "Pengganti belum membuka bot → ditolak dengan pesan jelas, tidak ada permintaan menggantung", r.status === 400 && /belum mengaktifkan bot/.test(r.body.error) && (await sql`select count(*)::int c from date.duty_swaps where status = 'pending'`)[0].c === 0, r);
G.__tgFail = new Set();
await sql`update date.members set bot_started = true where id = ${id("Fer")}`;
// acara lewat
await sql`delete from date.duty_swaps`;
await sql`update date.events set starts_at = ${new Date(Date.now() - 2 * 864e5).toISOString()} where id = ${evId}`;
r = await call("eka", "duties.swap_request", { duty_id: duty.id, to_member_id: id("Fer") });
ok("Pengganti", "Acara sudah lewat → tidak bisa cari pengganti", r.status === 400 && /sudah lewat/.test(r.body.error), r);
r = await call("andi", "events.repeat", { id: evId });
ok("Hapus", "'Ulangi +7 hari' sudah dihapus (aksi tidak dikenal)", r.status >= 400, r);

console.log(log.join("\n"));
console.log(fails ? `\n${fails} GAGAL` : "\nSEMUA LULUS");
Deno.exit(fails ? 1 : 0);
