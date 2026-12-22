// Simulasi ulang tahun: daftar untuk semua peran, pengingat 00.00, tidak dobel, 29 Feb, syarat cron. Nama contoh saja (repo publik).
// deno-lint-ignore-file no-explicit-any
const { bot, call, realFetch, tg, U } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
const { daysUntil } = await import("../supabase/functions/date/birthday.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)}`); };
const hit = async (body: any = {}, secret = "testcron") => { const r = await realFetch("http://localhost:8000/date/birthday", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": secret }, body: JSON.stringify(body) }); return r.status === 200 ? r.json() : { status: r.status }; };
const msg = (w: string) => String(tg.filter((x) => x.method === "sendMessage" && x.body.chat_id === U[w].id).pop()?.body.text ?? "");
for (const w of ["fer", "andi", "citra", "dewi", "eka"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[], id = (n: string) => ms.find((m) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi"]) await call("fer", "members.approve", { id: id(n), accept: true }); // Eka tetap menunggu
const now = new Date(Date.now() + 7 * 3600e3), D = now.getUTCDate(), M = now.getUTCMonth() + 1;
const bd = (name: string, m: number, d: number, mid: string | null = null) => sql`insert into date.birthdays (name, month, day, member_id) values (${name}, ${m}, ${d}, ${mid})`;
let r = await call("andi", "birthdays.list"); ok("Daftar kosong tidak error", r.status === 200 && r.body.items.length === 0, r);
await bd("Tamu Kabisat", 2, 29); tg.length = 0;
r = await hit(); ok("Tidak ada yang ultah → tidak ada pesan", (M === 2 && D >= 28) || (r.birthdays === 0 && tg.length === 0), r);
ok("Secret salah ditolak", (await hit({}, "salah")).status === 401);
await bd("Maria Andi Contoh", M, D); await bd("Belum Punya Akun", M, D); await bd("Ferdi Contoh", 7, 13, id("Fer"));

console.log("— Daftar");
r = await call("andi", "birthdays.list"); ok("Anggota biasa melihat semua, terdekat dulu", r.body.items.length === 4 && r.body.items[0].in_days === 0, r.body);
ok("Tanda 'Kamu' dari nama", r.body.items.filter((x: any) => x.me).map((x: any) => x.name).join() === "Maria Andi Contoh", r.body);
ok("Tanda 'Kamu' dari member_id", (await call("fer", "birthdays.list")).body.items.find((x: any) => x.me)?.name === "Ferdi Contoh");
ok("Yang belum disetujui tidak bisa melihat", (await call("eka", "birthdays.list")).status === 403);

console.log("— Pengingat 00.00");
await call("dewi", "profile.update", { notify_enabled: false });
r = await hit({ dry_run: true }); ok("Uji tanpa kirim", r.preview.length === 3 && tg.length === 0, r);
(globalThis as any).__tgFail = new Set([U.citra.id]); r = await hit();
ok("Terkirim ke semua yang aktif, kecuali yang mematikan pengingat", r.sent === 2 && r.failed === 1 && r.muted === 1, r);
ok("Orang lain dapat kabar dua nama", /Belum Punya Akun<\/b> dan <b>Maria Andi Contoh<\/b> berulang tahun/.test(msg("fer")), msg("fer"));
ok("Yang ultah dapat ucapan, plus yang lain", /Selamat ulang tahun, Andi/.test(msg("andi")) && /Belum Punya Akun<\/b> juga berulang tahun/.test(msg("andi")) && !/Maria/.test(msg("andi")), msg("andi"));
ok("Pendaftar yang belum disetujui tidak dikirimi", !tg.some((x) => x.body.chat_id === U.eka.id));
(globalThis as any).__tgFail = new Set(); tg.length = 0; r = await hit();
ok("Run 00.05 hanya mengulang yang gagal", r.sent === 1 && r.already_sent === 2 && tg.length === 1 && tg[0].body.chat_id === U.citra.id, r);
r = await hit({ day: "2027-07-13" }); ok("Tanggal lain diabaikan bila bukan uji", r.day !== "2027-07-13");

console.log("— Tanggal");
const on = async (d: string) => (await hit({ dry_run: true, day: d })).birthdays;
ok("29 Feb: 28 Feb di 2027, 29 Feb di 2028", await on("2027-02-28") === 1 && await on("2028-02-28") === 0 && await on("2028-02-29") === 1 && await on("2027-03-01") === 0);
ok("Hitung hari", daysUntil({ month: 1, day: 16 }, "2026-12-22") === 25 && daysUntil({ month: 12, day: 22 }, "2026-12-22") === 0 && daysUntil({ month: 12, day: 21 }, "2026-12-22") === 364 && daysUntil({ month: 2, day: 29 }, "2027-02-27") === 1);
ok("Tanggal mustahil ditolak", await bd("Salah", 4, 31).then(() => false, () => true));
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(0);
