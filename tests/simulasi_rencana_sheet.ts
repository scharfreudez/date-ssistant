// Simulasi rencana dari Google Sheet di tab Acara & Jadwal, dan pembacaan tahun untuk sheet yang menampilkan "14 Jan" tanpa tahun.
// deno-lint-ignore-file no-explicit-any
const { bot, call, U } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql, invalidateConfig } = await import("../supabase/functions/date/db.ts");
const sch = await import("../supabase/functions/date/schedule.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)?.slice(0, 500)}`); };
const MN = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), iso = (t: number) => new Date(t).toISOString().slice(0, 10), short = (d: string) => `${+d.slice(8)} ${MN[+d.slice(5, 7) - 1]}`;
const weeks = (from: string, n: number) => Array.from({ length: n }, (_, i) => iso(Date.parse(from) + i * 7 * 864e5));
const Y27 = weeks("2027-01-14", 48);

console.log("— Tahun");
for (const today of ["2026-12-22", "2027-01-01", "2027-06-15", "2027-10-20", "2027-12-31"]) {
  const got = sch.tableDates(Y27.map(short), today, 4); ok(`Setahun 2027 terbaca benar pada ${today}`, got.join() === Y27.join(), got.filter((x, i) => x !== Y27[i]));
}
const cross = weeks("2026-11-05", 20); ok("Tabel melewati tahun baru", sch.tableDates(cross.map(short), "2026-12-22", 4).join() === cross.join());
ok("Satu tanggal digeser ke Jumat tidak mengubah tahun", sch.tableDates([...Y27.slice(0, 5).map(short), "19 Feb"], "2026-12-22", 4)[5] === "2027-02-19");
ok("Tanggal bertahun tetap apa adanya, sel kosong null", sch.tableDates(["17 Dec 2026", "", "2027-01-07"], "2026-12-22", 4).join("|") === "2026-12-17||2027-01-07");

console.log("— Tampilan");
for (const w of ["fer", "andi", "dewi", "eka"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[]; for (const n of ["Andi", "Dewi"]) await call("fer", "members.approve", { id: ms.find((m) => m.name === n).id, accept: true });
let r = await call("fer", "events.list"); ok("Tanpa link sheet: tidak ada rencana, tidak error", r.status === 200 && r.body.plan.length === 0 && !r.body.plan_error);
const wd = new Date(Date.now() + 7 * 3600e3), th = iso(Date.parse(iso(wd.getTime())) + (((4 - wd.getUTCDay() + 7) % 7) || 7) * 864e5), D = weeks(th, 5);
const csv = ["Date,Online/Offline,Sharing Firman,PW,MAKAN 1,MAKAN 2,,,", `${short(D[0])},Offline,Andi,,Belum Daftar,,,,`, `${short(D[1])},Online,Dewi,,Andi,,Nama,Firman,Makan`, `${short(D[2])},Hangout,Andi,,,,Andi,3,3`, `${short(D[3])},Libur,,,,,,,`, `${short(D[4])},,,,,,,,`].join("\r\n");
(globalThis as any).__sheet = { status: 200, type: "text/csv", body: csv };
await call("fer", "settings.update", { schedule_sheet_url: "https://docs.google.com/spreadsheets/d/abc123/edit?gid=1#gid=1" }); invalidateConfig(); sch.invalidateSchedule();
r = await call("fer", "events.list"); const p = r.body.plan;
ok("DL: semua tanggal & jenis sama dengan sheet", p.map((x: any) => x.date).join() === D.join() && p.map((x: any) => x.kind).join() === "offline,online,hangout,libur,", p);
ok("DL: nama tampil walau belum daftar; online tanpa konsumsi; hangout tanpa petugas", p[0].firman[0] === "Andi" && p[0].makan[0] === "Belum Daftar" && !p[1].makan.length && !p[2].firman.length, p);
r = await call("andi", "duties.list"); ok("Anggota: hanya tugas sendiri, tanpa nama orang lain", r.body.plan[0].mine.join() === "Firman / Sharing" && r.body.plan[1].mine.length === 0 && !/Belum Daftar|Dewi/.test(JSON.stringify(r.body.plan)), r.body.plan);
ok("Yang belum disetujui tidak bisa melihat", (await call("eka", "events.list")).status === 403);
let md = (await call("andi", "home")).body.my_duties;
ok("Beranda: tugasku dari sheet, hanya milik sendiri, terdekat dulu", md.length === 1 && md[0].date === D[0] && md[0].kind === "date" && md[0].roles.join() === "Firman / Sharing" && md[0].status === null, md);
await call("fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: `${D[0]}T19:00:00+07:00`, broadcast: false });
r = await call("fer", "duties.list"); ok("Acara yang sudah dibuat keluar dari rencana", r.body.plan.length === 4 && r.body.plan[0].date === D[1] && r.body.events.length === 1, r.body.plan);
const evId = r.body.events[0].id, andi = ms.find((m) => m.name === "Andi").id;
ok("Acara dibuat tanpa tugas → rencana tanggal itu tidak dobel", (await call("andi", "home")).body.my_duties.length === 0);
await call("fer", "duties.save", { event_id: evId, role: "Konsumsi", member_ids: [andi], notify: false });
md = (await call("andi", "home")).body.my_duties; ok("Beranda: tugas dari acara tampil dengan status", md.length === 1 && md[0].status === "pending" && md[0].roles[0] === "Konsumsi" && md[0].date === D[0], md);
await call("andi", "duties.respond", { duty_id: (await call("andi", "duties.list")).body.duties[0].id, status: "declined" }); ok("Yang ditolak tidak tampil", (await call("andi", "home")).body.my_duties.length === 0);
await sql`delete from date.duties`;
ok("Menampilkan rencana tidak membuat acara/tugas", (await sql`select (select count(*)::int from date.events) e, (select count(*)::int from date.duties) d`)[0].e === 1);
(globalThis as any).__sheet = { status: 200, type: "text/html", body: "<html>login</html>" }; sch.invalidateSchedule();
ok("Sheet tidak terbaca: DL diberi tahu, anggota tidak, tab tetap jalan", (await call("fer", "events.list")).body.plan_error === true && (await call("andi", "events.list")).body.plan_error === false);
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(0);
