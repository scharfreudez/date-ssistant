import { bot, call, realFetch, sent, tg, U } from "./sim_lib.ts";
await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
const core = await import("/home/claude/date-ssistant/supabase/functions/date/core.ts");
const dbm = await import("/home/claude/date-ssistant/supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0; const log: string[] = [];
const ok = (sec: string, name: string, cond: boolean, extra?: unknown) => { log.push(`${cond ? "✅" : "❌"} [${sec}] ${name}${cond ? "" : "  → " + JSON.stringify(extra)?.slice(0, 300)}`); if (!cond) fails++; };
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const cb = (w: string, data: string) => bot({ callback_query: { id: "q", from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } });
const notify = async (slot = "pagi") => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot }) })).json();
const sql = dbm.sql;

for (const w of ["fer", "andi", "citra"]) await start(w);
const ms = (await call("fer", "members.list")).body; const id = (n: string) => ms.find((m: any) => m.name === n).id;
for (const n of ["Andi", "Citra"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });

// --- jendela pengingat (unit) ---
const conf = await dbm.config();
const sun = await core.planningStatus(conf, "2026-12-13"), fri = await core.planningStatus(conf, "2026-12-11"), thu = await core.planningStatus(conf, "2026-12-17");
ok("Jendela", "Minggu 13 Des → target Kamis 17 Des, mulai diingatkan", sun.target === "2026-12-17" && sun.inWindow, sun);
ok("Jendela", "Senin–Kamis tetap diingatkan (Kamis pagi = kesempatan terakhir)", thu.target === "2026-12-17" && thu.inWindow);
ok("Jendela", "Jumat 11 Des (setelah acara) → belum diingatkan", !fri.inWindow, fri);

// --- jenis acara ---
const T = new Date(Date.now() + 9 * 864e5).toISOString();
let r = await call("fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: T, broadcast: false });
ok("Jenis", "DATE offline tanpa lokasi → otomatis 'Brokoli House'", r.body.event?.location === "Brokoli House", r.body);
const evOff = r.body.event;
r = await call("fer", "events.create", { kind: "date_online", title: "DATE Online", starts_at: T, broadcast: false });
ok("Jenis", "DATE online tanpa link → otomatis link Discord", r.body.event?.online_url === "https://discord.gg/DhMPcA6JD" && !r.body.event.location, r.body);
r = await call("fer", "events.create", { kind: "hangout", title: "Hangout", starts_at: T, broadcast: false });
ok("Jenis", "Hangout tanpa lokasi ditolak", r.status === 400 && /Lokasi hangout/.test(r.body.error), r.body);
r = await call("fer", "events.create", { kind: "other", title: "Natal bersama", starts_at: T, location: "GBI", broadcast: false });
ok("Jenis", "Acara lain dengan judul bebas", r.body.event?.kind === "other");
tg.length = 0;
r = await call("andi", "events.update", { id: evOff.id, kind: "date_online", title: "DATE Online (hujan)", starts_at: T, broadcast: true });
ok("Edit", "CT edit DATE offline → online + kabari ulang", r.body.event?.kind === "date_online" && r.body.event.online_url && r.body.sent === 3, r.body);
ok("Edit", "Pesan perubahan berisi tombol 'Gabung online'", sent(U.citra.id).some((c) => JSON.stringify(c.body.reply_markup).includes("discord.gg")));
r = await call("citra", "events.update", { id: evOff.id, kind: "date", title: "x", starts_at: T });
ok("Edit", "DM tidak bisa edit acara (403)", r.status === 403);
await sql`delete from date.events`;

// --- pengingat perencanaan mingguan ---
const today = core.todayWIB();
await call("fer", "settings.update", { weekly_day: new Date(Date.parse(today + "T00:00:00Z") + 864e5).getUTCDay() }); // besok
tg.length = 0;
let n = await notify();
ok("Rencana", "08.00: DL & CT dapat pengingat 'acara belum dikonfirmasi'", n.planning.needed && n.planning.sent === 2, n.planning);
ok("Rencana", "DM tidak dapat pengingat perencanaan", !sent(U.citra.id).some((c) => /belum dikonfirmasi/.test(c.body.text)));
const btns = JSON.stringify(sent(U.fer.id).find((c) => /belum dikonfirmasi/.test(c.body.text))?.body.reply_markup);
ok("Rencana", "Tombol: offline · Brokoli House, online, hangout, buka app, libur", btns.includes("w:d:") && btns.includes("Brokoli House") && btns.includes("w:o:") && btns.includes("w:h:") && btns.includes("w:x:") && btns.includes("web_app"));
tg.length = 0; n = await notify();
ok("Rencana", "Cron terpanggil dua kali → tidak dobel", n.planning.sent === 0);
r = await call("fer", "home");
ok("Rencana", "Beranda DL menampilkan banner perencanaan", !!r.body.lead.plan, r.body.lead);
r = await call("citra", "home");
ok("Rencana", "Beranda DM tanpa banner perencanaan", !r.body.lead);
// hari berikutnya: buat cepat dari tombol bot
await sql`delete from date.notification_log`;
const target = n.planning.target;
tg.length = 0;
await cb("andi", `w:d:${target}`);
const evs = await sql`select kind, location, title, to_char(starts_at at time zone 'Asia/Jakarta','YYYY-MM-DD HH24:MI') t from date.events`;
ok("Rencana", "CT tap 'DATE offline' → acara 19:00 di Brokoli House + undangan", evs.length === 1 && evs[0].location === "Brokoli House" && evs[0].t === `${target} 19:00` && sent(U.citra.id).length > 0, evs);
await cb("fer", `w:o:${target}`);
ok("Rencana", "Tombol kedua (DL) tidak membuat acara dobel", (await sql`select count(*)::int c from date.events`)[0].c === 1);
n = await notify();
ok("Rencana", "Setelah acara dibuat → pengingat berhenti", !n.planning.needed && n.planning.sent === 0, n.planning);
// libur
await sql`delete from date.events`; await sql`delete from date.notification_log`;
await cb("citra", `w:x:${target}`);
ok("Rencana", "DM tidak bisa menandai libur", !(await sql`select value from date.settings where key='skip_date'`)[0].value);
await cb("fer", `w:x:${target}`);
n = await notify();
ok("Rencana", "Setelah ditandai libur → pengingat berhenti", !n.planning.needed, n.planning);
r = await call("citra", "settings.update", { weekly_day: 2 });
ok("Pengaturan", "DM tidak bisa ubah pengaturan (403)", r.status === 403);
r = await call("andi", "settings.update", { weekly_day: 4, weekly_time: "19:00", default_location: "Brokoli House", discord_url: "https://discord.gg/DhMPcA6JD" });
r = await call("fer", "home");
ok("Pengaturan", "CT ubah hari Kamis jam 19:00 → terbaca di app", r.body.config.weekly_day === 4 && r.body.config.weekly_time === "19:00", r.body.config);
r = await call("andi", "settings.update", { weekly_time: "25:00" });
ok("Pengaturan", "Jam tidak valid ditolak", r.status === 400);

console.log(log.join("\n")); console.log(fails ? `\n${fails} GAGAL` : "\nSEMUA LULUS");
Deno.exit(fails ? 1 : 0);
