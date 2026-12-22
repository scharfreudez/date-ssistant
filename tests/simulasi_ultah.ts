// Simulasi beranda: ulang tahun (30 hari + daftar lengkap) dan status absen untuk DL/CT. Nama contoh saja (repo publik).
// deno-lint-ignore-file no-explicit-any
const { bot, call, realFetch, tg, U } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
const { daysUntil } = await import("../supabase/functions/date/birthday.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)}`); };
for (const w of ["fer", "andi", "citra", "dewi", "eka"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[], id = (n: string) => ms.find((m) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi"]) await call("fer", "members.approve", { id: id(n), accept: true }); // Eka tetap menunggu
const bd = (name: string, plus: number, mid: string | null = null) => { const d = new Date(Date.now() + 7 * 3600e3 + plus * 864e5); return sql`insert into date.birthdays (name, month, day, member_id) values (${name}, ${d.getUTCMonth() + 1}, ${d.getUTCDate()}, ${mid})`; };

console.log("— Ulang tahun");
let r = await call("andi", "home"); ok("Kosong tidak error", r.status === 200 && r.body.birthdays.length === 0, r);
await bd("Maria Andi Contoh", 0); await bd("Hari Ketiga Puluh", 30); await bd("Hari Ketiga Puluh Satu", 31); await bd("Kemarin", -1); await bd("Ferdi Contoh", 200, id("Fer"));
r = await call("andi", "home"); ok("Beranda anggota biasa: hari ini s.d. 30 hari, terdekat dulu", r.body.birthdays.map((b: any) => b.in_days).join() === "0,30", r.body.birthdays);
r = await call("andi", "birthdays.list"); ok("Daftar lengkap terurut", r.body.items.length === 5 && r.body.items[4].name === "Kemarin", r.body);
ok("Tanda 'Kamu' dari nama", r.body.items.filter((x: any) => x.me).map((x: any) => x.name).join() === "Maria Andi Contoh", r.body);
ok("Tanda 'Kamu' dari member_id", (await call("fer", "birthdays.list")).body.items.find((x: any) => x.me)?.name === "Ferdi Contoh");
ok("Yang belum disetujui tidak bisa melihat", (await call("eka", "birthdays.list")).status === 403 && !(await call("eka", "home")).body.birthdays);
ok("Hitung hari", daysUntil({ month: 1, day: 16 }, "2026-12-22") === 25 && daysUntil({ month: 12, day: 21 }, "2026-12-22") === 364 && daysUntil({ month: 2, day: 29 }, "2027-02-27") === 1 && daysUntil({ month: 2, day: 29 }, "2028-02-28") === 1);
ok("Tanggal mustahil ditolak", await sql`insert into date.birthdays (name, month, day) values ('Salah', 4, 31)`.then(() => false, () => true));

console.log("— Status absen");
ok("Tanpa acara: kosong", (await call("fer", "home")).body.lead.attendance.length === 0);
const ev = async (t: string, h: number) => (await call("fer", "events.create", { kind: "date", title: t, starts_at: new Date(Date.now() + h * 3600e3).toISOString(), broadcast: false })).body.event;
const e = await ev("DATE dekat", 48); await ev("DATE jauh", 24 * 20);
await call("andi", "rsvp.set", { event_id: e.id, status: "hadir" }); await call("citra", "rsvp.set", { event_id: e.id, status: "tidak", reason: "lembur" });
const at = (await call("fer", "home")).body.lead.attendance, n = (k: string) => at[0][k].map((x: any) => x.name).sort().join();
ok("Hanya acara 7 hari ke depan", at.length === 1 && at[0].title === "DATE dekat", at);
ok("Hadir, tidak (dengan alasan), belum", n("hadir") === "Andi" && n("tidak") === "Citra" && at[0].tidak[0].reason === "lembur" && n("belum") === "Dewi,Fer", at);
ok("Anggota biasa tidak menerima nama-namanya", !/lembur|"attendance"/.test(JSON.stringify((await call("dewi", "home")).body)));
console.log("— Tanpa pengingat bot");
tg.length = 0; await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: '{"slot":"pagi"}' });
ok("Pengingat pagi tidak menyebut ulang tahun", !tg.some((x) => /ulang tahun/i.test(x.body?.text ?? "")));
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(0);
