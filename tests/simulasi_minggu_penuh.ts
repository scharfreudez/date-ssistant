// Simulasi satu minggu penuh dengan semua peran dan perilaku berbeda (jam palsu, 13–25 Des 2026).
// Tujuan: mengukur beban notifikasi dan jumlah ketukan per orang, serta mencetak setiap pesan bot untuk ditinjau.
// Jalankan pada DB kosong: bash tests/reset_db_lokal.sh && deno run -A tests/simulasi_minggu_penuh.ts
const RD = Date; const OFF = { v: 0 };
class FakeDate extends RD {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) { if (a.length === 0) super(RD.now() + OFF.v); else super(...(a as [])); }
  static now() { return RD.now() + OFF.v; }
}
// deno-lint-ignore no-explicit-any
(globalThis as any).Date = FakeDate;
const clock = (wib: string) => { OFF.v = RD.parse(wib + "+07:00") - RD.now(); NOW = wib; };
let NOW = ""; clock("2026-12-12T20:00:00");

const { bot, realFetch, tg, U, initData } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const sch = await import("../supabase/functions/date/schedule.ts");
const dbm = await import("../supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
const sql = dbm.sql;
// deno-lint-ignore no-explicit-any
const G = globalThis as any;
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "✅" : "❌"} ${name}${info ? " → " + info : ""}`); };

// Pemeran: peran + perilaku
const CAST: Record<string, { u: { id: number; first_name: string; last_name?: string }; role: string; perilaku: string }> = {
  fer: { u: { id: 1001, first_name: "Fer" }, role: "DL", perilaku: "aktif, hadir" },
  sherli: { u: { id: 2002, first_name: "Sherli" }, role: "CT", perilaku: "konfirmasi jadwal, buat bill" },
  sam: { u: { id: 2001, first_name: "Sam" }, role: "DM", perilaku: "penalang bill, approve bukti" },
  lisda: { u: { id: 2003, first_name: "Lisda" }, role: "DM", perilaku: "Firman, cepat menjawab, bayar transfer" },
  dedi: { u: { id: 2005, first_name: "Dedi" }, role: "DM", perilaku: "Konsumsi, minta diganti Agnes" },
  irene: { u: { id: 2004, first_name: "Irene" }, role: "DM", perilaku: "tidak bisa hadir" },
  agnes: { u: { id: 2006, first_name: "Agnes" }, role: "Probation", perilaku: "jawab telat (Rabu), ambil tugas pengganti, belum bayar" },
  yordan: { u: { id: 2009, first_name: "Yordan" }, role: "Probation", perilaku: "diam total (tidak pernah menjawab)" },
  maria: { u: { id: 2007, first_name: "Maria" }, role: "pending", perilaku: "baru daftar, belum disetujui" },
  venny: { u: { id: 2010, first_name: "Venny" }, role: "nonaktif", perilaku: "sudah nonaktif" },
};
for (const [k, c] of Object.entries(CAST)) U[k] = c.u;
const byChat = new Map(Object.entries(CAST).map(([k, c]) => [c.u.id, k]));
const taps: Record<string, number> = {}; const tap1 = (w: string) => { taps[w] = (taps[w] ?? 0) + 1; };

const call = async (who: string, action: string, data: Record<string, unknown> = {}, count = true) => {
  if (count) tap1(who);
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": await initData(U[who]) }, body: JSON.stringify({ action, ...data }) });
  return { status: r.status, body: await r.json() };
};
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const tap = (w: string, data: string) => { tap1(w); return bot({ callback_query: { id: "q" + Math.random(), from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } }); };
const notify = async (slot: string) => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot }) })).json();
const pay = async (who: string, itemIds: string[]) => {
  tap1(who); tap1(who); // pilih hutang + unggah bukti
  const fd = new FormData(); fd.append("action", "payments.submit"); fd.append("item_ids", JSON.stringify(itemIds));
  fd.append("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "bukti.jpg", { type: "image/jpeg" }));
  return (await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U[who]) }, body: fd })).status;
};

// Rekam pesan bot per orang dengan waktu simulasi
type Msg = { at: string; to: string; kind: string; text: string; buttons: number; chars: number };
const msgs: Msg[] = []; let seen = 0;
const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const kindOf = (t: string) =>
  /belum dikonfirmasi\./.test(t) && /Google Sheet|jenis acara/i.test(t) ? "perencanaan" :
  /sudah mengonfirmasi|menandai .*libur/.test(t) ? "info DL/CT" :
  /^Selamat (pagi|siang|sore)/.test(t) ? "pengingat" :
  /dijadwalkan|Acara baru|📅 .*DATE/.test(t) && /Hadir/.test(t) ? "undangan" :
  /menggantikan|Saya ambil|pengganti/i.test(t) ? "pengganti" :
  /tugas|Firman|Konsumsi/i.test(t) ? "tugas" :
  /Rp|tagihan|bukti|transfer|lunas|hutang/i.test(t) ? "uang" :
  /daftar|menunggu persetujuan|Probation|disetujui|diterima/i.test(t) ? "keanggotaan" : "lain";
function collect() {
  for (const c of tg.slice(seen)) {
    if (c.method !== "sendMessage" || !c.body?.text) continue;
    const to = byChat.get(Number(c.body.chat_id)) ?? String(c.body.chat_id);
    const text = plain(String(c.body.text));
    // deno-lint-ignore no-explicit-any
    const kb = (c.body.reply_markup?.inline_keyboard as any[][] | undefined) ?? [];
    msgs.push({ at: NOW, to, kind: kindOf(text), text, buttons: kb.flat().length, chars: text.length });
  }
  seen = tg.length;
}

// ===== Persiapan =====
for (const w of Object.keys(CAST)) await start(w);
// deno-lint-ignore no-explicit-any
const ms = (await call("fer", "members.list", {}, false)).body as any[];
const id = (n: string) => ms.find((m) => m.name.startsWith(n)).id;
for (const n of ["Sherli", "Sam", "Lisda", "Dedi", "Irene", "Agnes", "Yordan", "Venny"]) await call("fer", "members.approve", { id: id(n), accept: true }, false);
await call("fer", "members.set_role", { id: id("Sherli"), role: "ct" }, false);
for (const n of ["Sam", "Lisda", "Dedi", "Irene"]) await call("fer", "members.set_role", { id: id(n), role: "dm" }, false);
await call("fer", "members.set_status", { id: id("Venny"), status: "inactive" }, false);
await sql`update date.members set bot_started = true`;
await sql`insert into date.member_aliases values ('deddy', ${id("Dedi")})`;
await call("fer", "settings.update", { schedule_sheet_url: "https://docs.google.com/spreadsheets/d/CONTOH/edit?gid=1" }, false);
G.__sheet = { status: 200, type: "text/csv", body: "Date,Online/Offline,Sharing Firman,MAKAN 1,MAKAN 2\n17 Dec 2026,Offline,Lisda,Sam,Deddy\n24 Dec 2026,Libur,,,\n" };
sch.invalidateSchedule();
for (const k of Object.keys(taps)) delete taps[k];
seen = tg.length; // pesan pendaftaran tidak dihitung

// ===== Minggu–Kamis =====
const slots = async (day: string, list: ("pagi" | "siang" | "sore")[]) => {
  for (const s of list) { clock(`${day}T${s === "pagi" ? "08" : s === "siang" ? "12" : "18"}:00:00`); await notify(s); collect(); }
};
await slots("2026-12-13", ["pagi", "siang", "sore"]);             // Minggu
await slots("2026-12-14", ["pagi"]);                               // Senin pagi
clock("2026-12-14T09:10:00"); await tap("sherli", "w:c:2026-12-17"); collect();
const ev = (await sql`select id from date.events where status = 'scheduled'`)[0];
const duty = async (role: string) => (await sql`select id from date.duties where role = ${role}`)[0].id;
const dFirman = await duty("Firman / Sharing"), dKons = await duty("Konsumsi");
clock("2026-12-14T09:30:00");
for (const w of ["fer", "sherli", "sam", "lisda", "dedi"]) await tap(w, `r:${ev.id}:h`);
await tap("irene", `r:${ev.id}:t`);
await tap("lisda", `d:${dFirman}:y`); await tap("sam", `d:${dKons}:y`);
collect();
await slots("2026-12-14", ["siang", "sore"]);
clock("2026-12-15T07:30:00");                                      // Selasa: Dedi minta diganti Agnes
const sw = await call("dedi", "duties.swap_request", { duty_id: dKons, to_member_id: id("Agnes") }); tap1("dedi"); collect();
ok("Dedi bisa mengirim permintaan pengganti", sw.status === 200, JSON.stringify(sw.body));
await slots("2026-12-15", ["pagi", "siang", "sore"]);
clock("2026-12-16T07:45:00");                                      // Rabu: Agnes baru menjawab
await tap("agnes", `r:${ev.id}:h`);
const swId = (await sql`select id from date.duty_swaps where status = 'pending'`)[0]?.id;
if (swId) await tap("agnes", `s:${swId}:y`);
collect();
await slots("2026-12-16", ["pagi", "siang", "sore"]);
await slots("2026-12-17", ["pagi", "siang", "sore"]);             // Kamis

// ===== Kamis malam: bill makan bersama, penalang Sam =====
clock("2026-12-17T21:30:00");
const S = (n: string, units = 1) => ({ member_id: id(n), units });
const lines = [
  { name: "Nasi goreng", qty: 4, amount: 160000, shares: [S("Fer"), S("Lisda"), S("Agnes"), S("Sam")] },
  { name: "Es teh", qty: 3, amount: 30000, shares: [S("Fer"), S("Lisda"), S("Agnes")] },
  { name: "Pisang goreng", qty: 1, amount: 25000, shares: [S("Fer"), S("Sam"), S("Lisda"), S("Agnes")] },
];
const rb = await call("sherli", "bills.create_receipt", { place: "Warung Palmerah", bill_date: "2026-12-17", creditor_id: id("Sam"), lines, subtotal: 215000, discount: 0, total: 236500 });
tap1("sherli"); tap1("sherli"); tap1("sherli"); // isi angka struk, isi item, pilih orang
collect();
ok("CT membuat bill struk dengan Sam sebagai penalang", rb.status === 200, JSON.stringify(rb.body).slice(0, 200));
clock("2026-12-17T22:00:00");
// deno-lint-ignore no-explicit-any
const myItems = async (w: string) => ((await call(w, "home", {}, false)).body.pending.outstanding as any[]).map((x) => x.id);
const pl = await pay("lisda", await myItems("lisda")); const pf = await pay("fer", await myItems("fer")); collect();
ok("Lisda & Fer upload bukti", pl === 200 && pf === 200);
clock("2026-12-17T22:30:00");
// deno-lint-ignore no-explicit-any
const toApprove = (await call("sam", "bills.list", {}, false)).body.toApprove as any[];
for (const p of toApprove) await tap("sam", `q:${p.id}:ok`);
collect();
ok("Sam approve 2 bukti lewat tombol bot", toApprove.length === 2, String(toApprove.length));

// ===== Minggu berikutnya: 24 Des libur, tanggal 25 pengingat uang =====
await slots("2026-12-20", ["pagi", "sore"]);
await slots("2026-12-25", ["pagi"]);

// ===== Ringkasan =====
const people = Object.keys(CAST);
const kinds = ["perencanaan", "info DL/CT", "undangan", "pengingat", "tugas", "pengganti", "uang", "keanggotaan", "lain"];
console.log("\n=== Pesan bot per orang (13–25 Des) ===");
console.log(["Orang", "Peran", "Total", ...kinds, "Ketukan"].join(" | "));
for (const w of people) {
  const m = msgs.filter((x) => x.to === w);
  console.log([w, CAST[w].role, m.length, ...kinds.map((k) => m.filter((x) => x.kind === k).length), taps[w] ?? 0].join(" | "));
}
const longest = [...msgs].sort((a, b) => b.chars - a.chars).slice(0, 3);
console.log("\n=== 3 pesan terpanjang ===");
for (const m of longest) console.log(`${m.at} ke ${m.to} (${m.kind}, ${m.chars} karakter, ${m.buttons} tombol)`);
console.log("\n=== Pengingat yang diterima Yordan (diam total) ===");
for (const m of msgs.filter((x) => x.to === "yordan")) console.log(`${m.at} [${m.kind}] ${m.text.split("\n").slice(0, 3).join(" / ").slice(0, 160)}`);
console.log("\n=== Semua pesan Agnes ===");
for (const m of msgs.filter((x) => x.to === "agnes")) console.log(`${m.at} [${m.kind}] ${m.text.replace(/\n+/g, " / ").slice(0, 220)}`);

// Cek perilaku
const of = (w: string, k?: string) => msgs.filter((x) => x.to === w && (!k || x.kind === k));
ok("Pending (Maria) & nonaktif (Venny) tidak dapat pesan acara/pengingat", of("maria").length === 0 && of("venny").length === 0, `${of("maria").length}/${of("venny").length}`);
ok("Irene (sudah jawab tidak hadir) berhenti diingatkan soal acara itu", !of("irene", "pengingat").some((m) => m.at > "2026-12-14T09:30" && m.text.includes("Belum konfirmasi")));
ok("Libur 24 Des → tidak ada pesan perencanaan Minggu 20 Des", !msgs.some((m) => m.at.startsWith("2026-12-20") && m.kind === "perencanaan"));
ok("Tanggal 25: Agnes diingatkan hutangnya", of("agnes").some((m) => m.at.startsWith("2026-12-25") && /Rp/.test(m.text)));
const yordanRem = of("yordan", "pengingat").length;
console.log(`\nINFO Yordan (diam) menerima ${yordanRem} pengingat dalam 4 hari (Senin siang–Kamis sore).`);
console.log(`\n${pass} lulus, ${fail} gagal`);
await Deno.writeTextFile(`${Deno.env.get("OUT_DIR") ?? "/tmp"}/minggu_penuh_pesan.txt`, msgs.map((m) => `[${m.at}] → ${m.to} (${m.kind}, ${m.chars} kar, ${m.buttons} tombol)\n${m.text}\n`).join("\n"));
await sql.end(); Deno.exit(0);
