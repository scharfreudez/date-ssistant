// Demo alur jadwal Google Sheet dengan jam palsu: mencetak pesan bot apa adanya, per hari.
// Jalankan pada DB kosong: bash /tmp/resetdb.sh && deno run -A tests/demo_alur_jadwal.ts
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

Object.assign(U, {
  sherli: { id: 2002, first_name: "Sherli", last_name: "Lie" }, sam: { id: 2001, first_name: "Sam" },
  lisda: { id: 2003, first_name: "Lisda" }, irene: { id: 2004, first_name: "Irene" },
  deddy: { id: 2005, first_name: "Dedi" }, agnes: { id: 2006, first_name: "Agnes" },
});
const NAMA: Record<number, string> = {};
for (const [k, u] of Object.entries(U)) NAMA[u.id] = k[0].toUpperCase() + k.slice(1);

const call = async (who: string, action: string, data: Record<string, unknown> = {}) => {
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": await initData(U[who]) }, body: JSON.stringify({ action, ...data }) });
  return { status: r.status, body: await r.json() };
};
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const tap = (w: string, data: string) => bot({ callback_query: { id: "q", from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } });
const notify = async (slot: string) => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot }) })).json();

const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
let mark = 0;
/** Cetak semua pesan bot sejak cetakan terakhir. only = batasi penerima. */
function show(only?: string[]) {
  const ids = only?.map((w) => U[w].id);
  for (const c of tg.slice(mark)) {
    if (!["sendMessage", "editMessageText"].includes(c.method) || !c.body?.text) continue;
    if (ids && !ids.includes(Number(c.body.chat_id))) continue;
    console.log(`\n  ┌─ ke ${NAMA[c.body.chat_id] ?? c.body.chat_id}${c.method === "editMessageText" ? " (pesan diperbarui)" : ""}`);
    for (const l of plain(c.body.text).split("\n")) console.log("  │ " + l);
    // deno-lint-ignore no-explicit-any
    const kb = c.body.reply_markup?.inline_keyboard as any[][] | undefined;
    if (kb?.length) console.log("  │ Tombol: " + kb.map((r) => r.map((b) => `[${b.text}]`).join(" ")).join(" "));
    console.log("  └─");
  }
  mark = tg.length;
}
const h = (t: string) => console.log(`\n━━━━━━━━ ${t} ━━━━━━━━`);
const nPlan = (r: { planning?: { sent?: number } }) => r.planning?.sent ?? 0;

// ---------- persiapan: anggota, alias, sheet ----------
for (const w of ["fer", "sherli", "sam", "lisda", "irene", "deddy", "agnes"]) await start(w);
// deno-lint-ignore no-explicit-any
const ms = (await call("fer", "members.list")).body as any[];
const id = (n: string) => ms.find((m) => m.name.startsWith(n)).id;
for (const n of ["Sherli", "Sam", "Lisda", "Irene", "Dedi", "Agnes"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Sherli"), role: "ct" });
await sql`update date.members set bot_started = true`;
await sql`insert into date.member_aliases (alias, member_id) values ('deddy', ${id("Dedi")}), ('dedy', ${id("Dedi")})`;
await call("fer", "settings.update", { schedule_sheet_url: "https://docs.google.com/spreadsheets/d/CONTOH/edit?gid=1" });
G.__sheet = { status: 200, type: "text/csv", body:
`Date,Online/Offline,Sharing Firman,MAKAN 1,MAKAN 2
17 Dec 2026,Offline,Lisda,Sam,Febe
24 Dec 2026,Libur,,,
31 Dec 2026,Online,Irene,,
7 Jan 2027,Hangout,,,
14 Jan 2027,Offline,Deddy,Agnes,Sam
` };
sch.invalidateSchedule();
mark = tg.length;
console.log("Sheet contoh (format baru):\n  17 Des Offline · Firman Lisda · Makan Sam, Febe   ← Febe belum terdaftar\n  24 Des Libur\n  31 Des Online · Firman Irene\n  7 Jan Hangout\n  14 Jan Offline · Firman Deddy · Makan Agnes, Sam   ← 'Deddy' dicocokkan lewat alias ke Dedi");
console.log("Anggota: Fer (DL), Sherli (CT), Sam, Lisda, Irene, Dedi, Agnes.");

h("Minggu 13 Des, 08.00 — pengingat perencanaan pertama");
clock("2026-12-13T08:00:00"); let r = await notify("pagi");
console.log(`(terkirim ke ${nPlan(r)} orang: DL & CT; anggota lain tidak dapat apa-apa)`); show(["fer"]);

h("Minggu 13 Des, 18.00 — belum ada yang konfirmasi");
clock("2026-12-13T18:00:00"); r = await notify("sore"); console.log(`(dikirim ulang ke ${nPlan(r)} orang)`); mark = tg.length;

h("Senin 14 Des, 08.00 — masih belum");
clock("2026-12-14T08:00:00"); r = await notify("pagi"); console.log(`(dikirim ulang ke ${nPlan(r)} orang)`); mark = tg.length;

h("Senin 14 Des, 09.12 — Sherli (CT) menekan ✅ Sesuai jadwal");
clock("2026-12-14T09:12:00"); await tap("sherli", "w:c:2026-12-17"); show();

h("Senin 14 Des, 09.30 — Fer masih menekan tombol lama ✅ Sesuai jadwal");
clock("2026-12-14T09:30:00"); await tap("fer", "w:c:2026-12-17");
console.log("(jawaban popup Telegram: " + JSON.stringify(tg.slice(mark).filter((c) => c.method === "answerCallbackQuery").map((c) => c.body.text)) + ")"); show();

h("Senin 14 Des, 18.00 — sudah dikonfirmasi, pengingat perencanaan berhenti");
clock("2026-12-14T18:00:00"); r = await notify("sore"); console.log(`(pengingat perencanaan terkirim ke ${nPlan(r)} orang)`); mark = tg.length;

h("Selasa 15 Des, 10.00 — Sam tidak bisa, cari pengganti: pilih Agnes");
clock("2026-12-15T10:00:00");
// deno-lint-ignore no-explicit-any
const dSam = ((await call("sam", "duties.list")).body.duties as any[]).find((d) => d.role === "Konsumsi");
const sw = await call("sam", "duties.swap_request", { duty_id: dSam.id, to_member_id: id("Agnes") });
console.log(`(app Sam: "Permintaan terkirim ke ${sw.body.to}". Tugas masih atas nama Sam.)`); show();

h("Selasa 15 Des, 10.20 — Agnes menekan ✅ Saya ambil");
clock("2026-12-15T10:20:00");
const swId = (await sql`select id from date.duty_swaps where status = 'pending'`)[0].id;
await tap("agnes", `s:${swId}:y`); show();
// deno-lint-ignore no-explicit-any
const after = ((await call("fer", "duties.list")).body.duties as any[]).find((d) => d.id === dSam.id);
console.log(`\n(Konsumsi sekarang: ${after.assignees.map((a: { name: string; status: string }) => `${a.name} [${a.status}]`).join(", ")})`);

h("Minggu 20 Des, 08.00 — 24 Des di sheet = Libur");
clock("2026-12-20T08:00:00"); r = await notify("pagi"); console.log(`(pengingat perencanaan: ${nPlan(r)} — libur, tidak ada notifikasi)`); mark = tg.length;

h("Minggu 27 Des, 08.00 — sheet tidak bisa dibaca (belum dibagikan)");
clock("2026-12-27T08:00:00");
G.__sheet = { status: 200, type: "text/html", body: "<html>Sign in - Google Accounts</html>" }; sch.invalidateSchedule();
r = await notify("pagi"); show(["fer"]);

h("Minggu 27 Des, 18.00 — sheet sudah dibetulkan, 31 Des Online");
clock("2026-12-27T18:00:00");
G.__sheet.type = "text/csv"; G.__sheet.body = "Date,Online/Offline,Sharing Firman,MAKAN 1,MAKAN 2\n31 Dec 2026,Online,Irene,,\n"; sch.invalidateSchedule();
r = await notify("sore"); show(["fer"]);
await tap("fer", "w:c:2026-12-31"); show(["fer", "irene"]);

await sql.end(); Deno.exit(0);
