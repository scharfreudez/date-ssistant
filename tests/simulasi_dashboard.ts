// Simulasi /date/dashboard: kunci, status ditentukan/belum/libur, dan rekap nama.
// deno-lint-ignore-file no-explicit-any
const { bot, call, U } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql, invalidateConfig } = await import("../supabase/functions/date/db.ts");
const { addDays, todayWIB } = await import("../supabase/functions/date/core.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)?.slice(0, 500)}`); };
const raw = (h: Record<string, string>, method = "GET") => fetch("http://localhost:8000/date/dashboard", { method, headers: h });
const get = async () => (await raw({ "x-dashboard-secret": "testdash" })).json() as Promise<any>;
const at = (d: string, t = "19:30") => `${d}T${t}:00+07:00`;

for (const s of ["", "testcron", "testbackup", "testhook"]) { const r = await raw(s ? { "x-dashboard-secret": s } : {}); ok(`Secret "${s}" ditolak`, r.status === 401 && (await r.text()) === "unauthorized"); }
ok("Selain GET ditolak", (await raw({ "x-dashboard-secret": "testdash" }, "POST")).status === 405);

for (const w of ["fer", "andi", "dewi", "eka"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[]; for (const n of ["Andi", "Dewi"]) await call("fer", "members.approve", { id: ms.find((m) => m.name === n).id, accept: true });
const today = todayWIB(), wd = new Date(today + "T00:00:00Z").getUTCDay();
await sql`insert into date.settings values ('weekly_day', ${String((wd + 3) % 7)}) on conflict (key) do update set value = excluded.value`; invalidateConfig();
const target = addDays(today, 3);
let d = await get(); ok("Belum ada acara: belum, tanggal target", d.status === "belum" && d.date === target && d.next === null && d.last === null, d);

await call("fer", "events.create", { kind: "date", title: "DATE jauh", starts_at: at(addDays(target, 14)), broadcast: false });
d = await get(); ok("Acara jauh tidak menutupi minggu ini yang belum dibuat", d.status === "belum" && d.date === target && d.next.title === "DATE jauh", d);
await sql`insert into date.settings values ('skip_date', ${target}) on conflict (key) do update set value = excluded.value`; invalidateConfig();
d = await get(); ok("Minggu ini libur, acara berikutnya sudah ada: ditentukan", d.status === "ditentukan" && d.date === addDays(target, 14), d);
await sql`delete from date.events`; d = await get(); ok("Libur tanpa acara lain: libur", d.status === "libur" && d.date === target, d);
await sql`update date.settings set value = '' where key = 'skip_date'`; invalidateConfig();

const ev = (await call("fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: at(target), location: "Rumah Andi", broadcast: false })).body.event;
const mem = await sql<{ id: string; first_name: string }[]>`select id, first_name from date.members`, id = (n: string) => mem.find((m) => m.first_name === n)!.id;
await sql`insert into date.rsvps (event_id, member_id, status, reason) values (${ev.id}, ${id("Fer")}, 'hadir', null), (${ev.id}, ${id("Andi")}, 'tidak', 'RAHASIA sakit')`;
d = await get(); ok("Acara dibuat: ditentukan + tanggal + lokasi", d.status === "ditentukan" && d.date === target && d.next.location === "Rumah Andi", d);
ok("Rekap nama hadir, tidak, belum dari anggota aktif", d.next.total === 3 && d.next.hadir.join() === "Fer" && d.next.tidak.join() === "Andi" && d.next.belum.join() === "Dewi", d.next);
ok("Alasan, id, dan pendaftar tidak ikut terkirim", !/RAHASIA|Eka|telegram|member_id/.test(JSON.stringify(d)), d);
await sql`insert into date.events (kind, title, starts_at) values ('other', 'Bukan DATE', now() + interval '1 hour')`;
ok("Acara jenis lain diabaikan", (await get()).next.title === "DATE Mingguan");

await sql`update date.events set starts_at = now() - interval '1 hour' where id = ${ev.id}`;
d = await get(); ok("Sedang berlangsung tetap berikutnya", d.status === "ditentukan" && d.next.title === "DATE Mingguan", d);
await sql`update date.settings set value = ${String(wd)} where key = 'weekly_day'`; await sql`update date.events set starts_at = ${at(today, "00:00")}::timestamptz where id = ${ev.id}`; invalidateConfig();
if (Date.now() - Date.parse(at(today, "00:00")) > 3 * 3600e3) {
  d = await get(); ok("Acara hari ini selesai: jadi terakhir, berikutnya minggu depan belum dibuat", d.status === "belum" && d.date === addDays(today, 7) && d.last.hadir.join() === "Fer" && d.next === null, d);
}
await sql`update date.events set status = 'cancelled'`; d = await get(); ok("Acara batal tidak dihitung", d.next === null && d.last === null && d.status === "belum", d);
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(fail ? 1 : 0);
