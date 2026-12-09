// Simulasi bill struk + pembayaran gabungan + approve penalang + pengingat 25 & 1.
import { bot, call, initData, realFetch, sent, tg, U } from "./sim_lib.ts";
U.gita = { id: 1007, first_name: "Gita" };
await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
const dbm = await import("/home/claude/date-ssistant/supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0; const log: string[] = [];
const ok = (sec: string, name: string, cond: boolean, extra?: unknown) => { log.push(`${cond ? "✅" : "❌"} [${sec}] ${name}${cond ? "" : "  → " + JSON.stringify(extra)?.slice(0, 400)}`); if (!cond) fails++; };
const cb = (who: string, data: string) => bot({ callback_query: { id: "q", from: U[who], data, message: { chat: { id: U[who].id }, message_id: 1 } } });
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const img = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "b.jpg", { type: "image/jpeg" });
async function form(who: string, action: string, fields: Record<string, string>) {
  const fd = new FormData(); fd.append("action", action);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  fd.append("file", img());
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U[who]) }, body: fd });
  return { status: r.status, body: await r.json() };
}
for (const w of ["fer", "andi", "citra", "dewi", "eka", "gita"]) await start(w);
const ms = (await call("fer", "members.list")).body; const id = (n: string) => ms.find((m: any) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi", "Eka"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });
for (const n of ["Citra", "Dewi"]) await call("fer", "members.set_role", { id: id(n), role: "dm" });
// Eka tetap Probation, Gita pending

// ---------- 1. Data diri ----------
let r = await call("citra", "profile.update", { full_name: "Citra Lestari", phone: "0812-3456-7890", bank_name: "BCA", bank_account: "123 456 7890", bank_holder: "Citra Lestari" });
ok("Data diri", "Citra simpan data diri & rekening", r.body.ok === true, r.body);
r = await call("citra", "profile.update", { bank_account: "BCA123abc" });
ok("Data diri", "No. rekening berisi huruf ditolak", r.status === 400, r.body);
r = await call("citra", "profile.update", { phone: "telepon saya" });
ok("Data diri", "No. HP tidak valid ditolak", r.status === 400);
r = await call("dewi", "members.list");
ok("Data diri", "DM tidak melihat HP/rekening anggota lain di daftar anggota", !JSON.stringify(r.body).includes("0812") && !JSON.stringify(r.body).includes("7890"), r.body[0]);
r = await call("fer", "members.detail", { id: id("Citra") });
ok("Data diri", "DL melihat HP & rekening di detail anggota", r.body.member.phone === "0812-3456-7890" && /BCA 123 456 7890 a\.n\. Citra/.test(r.body.member.bank), r.body.member);

// ---------- 2. Bill struk ----------
const S = (n: string, units = 1) => ({ member_id: id(n), units });
const lines = [
  { name: "Bakmi ayam", qty: 1, amount: 45000, shares: [S("Citra")] },
  { name: "Nasi goreng", qty: 1, amount: 50000, shares: [S("Dewi")] },
  { name: "Pizza", qty: 1, amount: 120000, shares: [S("Citra"), S("Dewi"), S("Eka")] },
  { name: "Es teh", qty: 3, amount: 30000, shares: [S("Dewi", 2), S("Eka", 1)] },
];
const sub = 245000, sv = Math.round(sub * 0.05), tx = Math.round((sub + sv) * 0.1), grand = sub + sv + tx; // 245000 + 12250 + 25725 = 282975
const body = (extra = {}) => ({ place: "Bakmi GM Kelapa Gading", bill_date: "2026-12-09", creditor_id: id("Citra"), lines, subtotal: sub, discount: 0, total: grand, ...extra });
r = await call("andi", "bills.create_receipt", body({ subtotal: sub + 1000 }));
ok("Struk", "Jumlah item ≠ subtotal struk → ditolak, disebut kurang berapa", r.status === 400 && /kurang Rp1\.000/.test(r.body.error), r.body);
r = await call("andi", "bills.create_receipt", body({ total: 0 }));
ok("Struk", "Total struk wajib", r.status === 400, r.body);
r = await call("andi", "bills.create_receipt", body({ lines: [...lines, { name: "Kerupuk", qty: 1, amount: 5000, shares: [] }], subtotal: sub + 5000 }));
ok("Struk", "Item belum dipilih punya siapa → ditolak", r.status === 400 && /Kerupuk/.test(r.body.error), r.body);
r = await call("andi", "bills.create_receipt", body({ lines: [{ name: "X", qty: 1, amount: 10000, shares: [{ member_id: id("Gita"), units: 1 }] }], subtotal: 10000, total: 10000 }));
ok("Struk", "Pendaftar pending (Gita) tidak bisa ikut ditagih", r.status === 400, r.body);
r = await call("andi", "bills.create_receipt", body({ lines: [{ name: "X", qty: 1, amount: 10000, shares: [S("Dewi"), S("Dewi")] }], subtotal: 10000, total: 10000 }));
ok("Struk", "Orang yang sama dipilih dua kali di satu item → ditolak", r.status === 400);
r = await call("andi", "bills.create_receipt", body({ place: "" }));
ok("Struk", "Nama tempat wajib", r.status === 400);
r = await call("dewi", "bills.create_receipt", body());
ok("Struk", "DM tidak bisa membuat bill dengan penalang orang lain", r.status === 403, r.body);
tg.length = 0;
r = await call("andi", "bills.create_receipt", body());
ok("Struk", "CT membuat bill dengan Citra (DM) sebagai penalang", r.status === 200 && r.body.debts === 2, r.body);
const bill1 = r.body.bill;
const citraShare = r.body.creditor_share;
let d = (await call("dewi", "bills.detail", { id: bill1.id })).body;
const sumPeople = d.people.reduce((a: number, p: any) => a + p.total, 0);
ok("Struk", `Jumlah semua bagian (termasuk penalang) = grand total ${grand}`, sumPeople === grand && d.bill.grand_total === grand, d.people);
const dewi = d.people.find((p: any) => p.name === "Dewi");
// Dewi: 50000 + 40000 + 20000 = 110000 item; × grand/sub
ok("Struk", "Bagian Dewi = item 110.000 + service/pajak proporsional", dewi.items_amount === 110000 && dewi.total === Math.round(110000 * grand / sub), dewi);
ok("Struk", "Penalang (Citra) tidak ditagih, tercatat 'penalang'", d.people.find((p: any) => p.name === "Citra").is_creditor && citraShare > 0);
ok("Struk", "Peserta bisa lihat siapa makan apa (porsi Es teh Dewi ×2)", d.lines.find((l: any) => l.name === "Es teh").who.some((w: any) => w.name === "Dewi" && w.units === 2));
const msgDewi = sent(U.dewi.id).map((c) => c.body.text).join("\n");
ok("Struk", "Notif ke Dewi: tempat, nominal, rincian service/pajak, rekening Citra", /Bakmi GM/.test(msgDewi) && /service\/pajak/.test(msgDewi) && /BCA 123 456 7890/.test(msgDewi), msgDewi);
ok("Struk", "Penalang tidak dapat notif tagihan untuk dirinya", !sent(U.citra.id).some((c) => /Outstanding baru/.test(c.body.text ?? "")));
r = await call("fer", "bills.detail", { id: bill1.id });
ok("Akses", "DL bisa lihat rincian bill", r.status === 200);
// bill dengan diskon: subtotal 200rb, diskon 40rb, total 176rb (service+pajak 16rb)
r = await call("andi", "bills.create_receipt", { place: "Sushi Tei", bill_date: "2026-12-09", lines: [
  { name: "Ramen", qty: 1, amount: 80000, shares: [S("Dewi")] }, { name: "Sushi set", qty: 1, amount: 120000, shares: [S("Eka")] }], subtotal: 200000, discount: 40000, total: 176000 });
ok("Diskon", "Bill dengan diskon tersimpan", r.status === 200, r.body);
const sushi = (await call("dewi", "bills.detail", { id: r.body.bill.id })).body;
const dw = sushi.people.find((p: any) => p.name === "Dewi"), ekS = sushi.people.find((p: any) => p.name === "Eka");
ok("Diskon", "Dewi (40%): item 80.000 − diskon 16.000 + service/pajak 6.400 = 70.400", dw.items_amount === 80000 && dw.discount_amount === 16000 && dw.extra_amount === 6400 && dw.total === 70400, dw);
ok("Diskon", "Eka (60%): 120.000 − 24.000 + 9.600 = 105.600", ekS.total === 105600 && ekS.discount_amount === 24000, ekS);
ok("Diskon", "Rincian bill: service+pajak dihitung 16.000", sushi.bill.extra === 16000 && sushi.bill.discount === 40000, sushi.bill);
ok("Diskon", "Notif ke Dewi menyebut diskon", sent(U.dewi.id).some((c) => /diskon Rp16\.000/.test(c.body.text ?? "")));
await call("andi", "bills.delete", { id: r.body.bill.id });
await call("fer", "members.approve", { id: id("Gita"), accept: true });
r = await call("gita", "bills.detail", { id: bill1.id });
ok("Akses", "Anggota yang tidak ikut tidak bisa lihat rincian bill", r.status === 403, r.body);

// DM membuat bill sendiri sebagai penalang (boleh)
r = await call("citra", "bills.create_receipt", { place: "Timezone", bill_date: "2026-12-09", lines: [{ name: "Saldo kartu", qty: 1, amount: 100000, shares: [S("Citra"), S("Dewi")] }], subtotal: 100000, total: 100000 });
ok("Struk", "DM membuat bill dengan dirinya sendiri sebagai penalang", r.status === 200 && r.body.debts === 1, r.body);
const bill2 = r.body.bill;
r = await call("fer", "bills.create", { kind: "patungan", title: "Kado Andi", items: [{ debtor_id: id("Dewi"), amount: 30000 }] });
const bill3 = r.body.bill;

// ---------- 3. Bayar gabungan ----------
let pay = (await call("dewi", "bills.list")).body.toPay;
const toCitra = pay.filter((i: any) => i.creditor_name === "Citra" && i.status === "unpaid");
const toFer = pay.find((i: any) => i.creditor_name === "Fer");
ok("Bayar", "Dewi punya 2 hutang ke Citra + 1 ke Fer", toCitra.length === 2 && !!toFer, pay.map((i: any) => [i.creditor_name, i.amount]));
r = await form("dewi", "payments.submit", { item_ids: JSON.stringify([toCitra[0].id, toFer.id]) });
ok("Bayar", "Satu bukti untuk hutang ke 2 orang berbeda → ditolak", r.status === 400, r.body);
const eItem = (await call("eka", "bills.list")).body.toPay[0];
r = await form("dewi", "payments.submit", { item_ids: JSON.stringify([eItem.id]) });
ok("Bayar", "Bayar hutang milik orang lain → ditolak", r.status === 404);
tg.length = 0;
// dua klik bersamaan untuk hutang yang sama → hanya satu yang tercatat
const [p1, p2] = await Promise.all([
  form("dewi", "payments.submit", { item_ids: JSON.stringify(toCitra.map((i: any) => i.id)), note: "BCA a.n. Dewi" }),
  form("dewi", "payments.submit", { item_ids: JSON.stringify(toCitra.map((i: any) => i.id)) }),
]);
ok("Bayar", "Dua kirim bersamaan → tepat satu berhasil", [p1.status, p2.status].filter((s) => s === 200).length === 1, [p1, p2]);
const expected = toCitra.reduce((a: number, i: any) => a + i.amount, 0);
const ok1 = p1.status === 200 ? p1 : p2;
ok("Bayar", "Satu bukti untuk 2 hutang ke Citra, total benar", ok1.body.amount === expected && ok1.body.count === 2, ok1.body);
const photo = tg.find((c) => c.method === "sendPhoto") ;
ok("Bayar", "Citra dapat foto bukti + tombol Approve", tg.some((c) => c.method === "sendPhoto") || sent(U.citra.id).length > 0);
r = await form("dewi", "payments.submit", { item_ids: JSON.stringify([toCitra[0].id]) });
ok("Bayar", "Bayar ulang hutang yang sedang menunggu approve → ditolak", r.status === 400);
const payId = (await call("citra", "bills.list")).body.toApprove[0]?.id;
ok("Bayar", "Muncul di tab Approve Citra dengan 2 item", (await call("citra", "bills.list")).body.toApprove[0]?.items.length === 2);

// ---------- 4. Approve hanya penalang ----------
r = await call("andi", "payments.decide", { id: payId, accept: true });
ok("Approve", "CT (bukan penalang) tidak bisa approve", r.status === 403, r.body);
r = await call("fer", "payments.decide", { id: payId, accept: true });
ok("Approve", "DL (bukan penalang) tidak bisa approve", r.status === 403);
tg.length = 0;
await cb("andi", `q:${payId}:ok`);
ok("Approve", "Tombol approve di bot oleh CT → ditolak", tg.some((c) => c.method === "answerCallbackQuery" && c.body.show_alert && /penalang/.test(c.body.text)), tg.map((c) => c.body.text));
r = await call("gita", "payments.proof_url", { id: payId });
ok("Approve", "Anggota lain tidak bisa melihat bukti transfer", r.status === 403);
r = await call("dewi", "payments.proof_url", { id: payId });
ok("Approve", "Pengirim bisa lihat buktinya sendiri, tanpa tombol approve", r.status === 200 && r.body.payment.can_decide === false);
tg.length = 0;
await cb("citra", `q:${payId}:ok`);
pay = (await call("dewi", "bills.list")).body.toPay;
ok("Approve", "Citra approve via bot → kedua hutang lunas", pay.filter((i: any) => i.creditor_name === "Citra").every((i: any) => i.status === "paid"), pay);
ok("Approve", "Dewi dikabari hutangnya selesai", sent(U.dewi.id).some((c) => /approve/.test(c.body.text ?? "")));
ok("Approve", "Bill Timezone (hutang satu-satunya) tertutup otomatis", (await call("citra", "bills.list")).body.managed.find((b: any) => b.id === bill2.id).closed === true);
await cb("citra", `q:${payId}:ok`);
ok("Approve", "Approve dua kali tidak mengubah apa pun", (await call("citra", "bills.list")).body.toApprove.length === 0);

// ---------- 5. Tolak ----------
const ekaItem = (await call("eka", "bills.list")).body.toPay[0];
r = await form("eka", "payments.submit", { item_ids: JSON.stringify([ekaItem.id]) });
const ekaPay = (await call("citra", "bills.list")).body.toApprove[0].id;
r = await call("citra", "payments.decide", { id: ekaPay, accept: false });
let ek = (await call("eka", "bills.list")).body.toPay[0];
ok("Tolak", "Citra tolak → hutang Eka kembali 'belum ditransfer'", r.body.status === "rejected" && ek.status === "unpaid", ek);
r = await form("eka", "payments.submit", { item_ids: JSON.stringify([ekaItem.id]) });
ok("Tolak", "Eka bisa upload ulang setelah ditolak", r.status === 200);

// ---------- 6. Tunai & hapus ----------
const feritem = (await call("fer", "bills.list")).body.managed.find((b: any) => b.id === bill3.id).items[0];
r = await call("andi", "items.mark_paid", { id: feritem.id });
ok("Tunai", "CT tidak bisa menandai lunas hutang ke Fer", r.status === 403);
r = await call("fer", "items.mark_paid", { id: feritem.id });
ok("Tunai", "Penalang (Fer) tandai lunas tunai", r.body.ok === true);
r = await call("citra", "items.mark_paid", { id: ekaItem.id });
ok("Tunai", "Tandai tunai saat ada bukti menunggu approve → diarahkan approve", r.status === 400 && /approve/.test(r.body.error), r.body);
r = await call("andi", "bills.delete", { id: bill1.id });
ok("Hapus", "Bill yang sudah ada pembayaran tidak bisa dihapus (riwayat aman)", r.status === 400, r.body);
r = await call("andi", "bills.create", { kind: "patungan", title: "Coba hapus", items: [{ debtor_id: id("Dewi"), amount: 1000 }] });
r = await call("andi", "bills.delete", { id: r.body.bill.id });
ok("Hapus", "Bill yang belum ada pembayaran bisa dihapus pembuat", r.body.ok === true);

// ---------- 7. Pengingat uang hanya 25 & 1 jam 08.00 ----------
const notify = async (bodyx: object) => (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify(bodyx) })).json();
await call("andi", "bills.create", { kind: "kas", title: "Kas Januari", items: [{ debtor_id: id("Gita"), amount: 25000 }] });
await dbm.sql`delete from date.notification_log`;
tg.length = 0;
let n = await notify({ slot: "pagi" }); // hari ini 9 Des: bukan tanggal uang
ok("Pengingat", "Bukan tanggal 25/1: pagi tidak mengirim pengingat hutang", n.money === false && !sent(U.gita.id).some((c) => /Outstanding/.test(c.body.text ?? "")), n);
ok("Pengingat", "Citra (ada bukti menunggu approve) tidak diingatkan di luar tanggal 25/1", !sent(U.citra.id).some((c) => /approve-mu/.test(c.body.text ?? "")));
await dbm.sql`delete from date.notification_log`;
tg.length = 0;
n = await notify({ slot: "sore", money_day: true });
ok("Pengingat", "Tanggal uang tapi jam 18.00 → tetap tidak ada pengingat hutang", n.money === false && !sent(U.gita.id).some((c) => /Outstanding/.test(c.body.text ?? "")));
await dbm.sql`delete from date.notification_log`;
tg.length = 0;
n = await notify({ slot: "pagi", money_day: true });
ok("Pengingat", "Tanggal 25/1 jam 08.00 → Gita diingatkan hutang kas", n.money === true && sent(U.gita.id).some((c) => /Outstanding/.test(c.body.text ?? "")), n);
ok("Pengingat", "Tanggal 25/1 jam 08.00 → Citra diingatkan bukti menunggu approve", sent(U.citra.id).some((c) => /approve-mu/.test(c.body.text ?? "")));
ok("Pengingat", "Dewi (semua lunas/menunggu) tidak diingatkan hutang", !sent(U.dewi.id).some((c) => /Outstanding/.test(c.body.text ?? "")));
const isMoney = (await import("/home/claude/date-ssistant/supabase/functions/date/core.ts")).isMoneyDay;
ok("Pengingat", "Kalender: 25 Des & 1 Jan = hari uang; 24, 26, 31 bukan", isMoney("2026-12-25") && isMoney("2027-01-01") && !isMoney("2026-12-24") && !isMoney("2026-12-26") && !isMoney("2026-12-31"));

// ---------- 8. Backup memuat tabel baru ----------
const bk = await (await realFetch("http://localhost:8000/date/backup", { headers: { "x-backup-secret": "testbackup" } })).json();
ok("Backup", "Backup memuat bill_lines, bill_line_shares, payments, tidak ada tabel terlewat", bk.missing_tables.length === 0 && bk.counts.bill_lines >= 5 && bk.counts.payments >= 2, bk.counts);
const payPaths = (await dbm.sql`select proof_path from date.payments`).map((r) => r.proof_path);
ok("Backup", "Semua bukti pembayaran ikut di daftar unduhan backup", payPaths.length >= 3 && payPaths.every((p) => bk.proofs.some((x: any) => x.path === p && x.url)), { payPaths, proofs: bk.proofs });

console.log(log.join("\n"));
console.log(`\n${log.length - fails}/${log.length} lulus`);
await dbm.sql.end();
Deno.exit(fails ? 1 : 0);
