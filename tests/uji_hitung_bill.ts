import { BillError, computeBill } from "../supabase/functions/date/billing.ts";
let ok = 0, bad = 0; const t = (n: string, c: boolean, x?: unknown) => { console.log((c ? "✅ " : "❌ ") + n + (c ? "" : " → " + JSON.stringify(x))); c ? ok++ : bad++; };
const by = (r: any, id: string) => r.allocations.find((a: any) => a.member_id === id);
const L = (name: string, amount: number, ...ids: string[]) => ({ name, qty: 1, amount, shares: ids.map((member_id) => ({ member_id, units: 1 })) });
// Contoh: subtotal 300rb, diskon 30rb, total 297rb → service/pajak 27rb
let r = computeBill([L("Nasi", 100000, "A"), L("Steak", 200000, "B")], { subtotal: 300000, discount: 30000, total: 297000 });
t("Service+pajak dihitung = total − (subtotal − diskon) = 27.000", r.extra === 27000, r);
t("A (1/3 subtotal): item 100.000 − diskon 10.000 + service/pajak 9.000 = 99.000", by(r, "A").items_amount === 100000 && by(r, "A").discount_amount === 10000 && by(r, "A").extra_amount === 9000 && by(r, "A").total === 99000, by(r, "A"));
t("B (2/3 subtotal): 200.000 − 20.000 + 18.000 = 198.000", by(r, "B").total === 198000 && by(r, "B").discount_amount === 20000, by(r, "B"));
// Tanpa diskon, contoh lama (service 5% + PB1 10%)
r = computeBill([L("Nasi", 100000, "A"), L("Steak", 200000, "B")], { subtotal: 300000, discount: 0, total: 346500 });
t("Tanpa diskon: A = 115.500 (tetap sama dengan versi sebelumnya)", by(r, "A").total === 115500, by(r, "A"));
// Diskon lebih besar daripada service: total < subtotal → service/pajak tetap positif, yang mengecil diskon
r = computeBill([L("Paket", 200000, "A", "B")], { subtotal: 200000, discount: 50000, total: 165000 });
t("Diskon besar: total 165.000 dibagi rata 82.500 / 82.500, diskon 25.000 per orang", by(r, "A").total === 82500 && by(r, "B").total === 82500 && by(r, "A").discount_amount === 25000, r.allocations);
// Subtotal tidak cocok dengan item
const err = (f: () => unknown) => { try { f(); return ""; } catch (e) { return e instanceof BillError ? e.message : "other:" + e; } };
t("Item belum sama dengan subtotal → pesan kurang Rp…", /kurang Rp20\.000/.test(err(() => computeBill([L("X", 80000, "A")], { subtotal: 100000, discount: 0, total: 110000 }))));
t("Item melebihi subtotal → pesan lebih Rp…", /lebih Rp5\.000/.test(err(() => computeBill([L("X", 105000, "A")], { subtotal: 100000, discount: 0, total: 110000 }))));
t("Diskon > subtotal ditolak", /Diskon/.test(err(() => computeBill([L("X", 1000, "A")], { subtotal: 1000, discount: 5000, total: 100 }))));
t("Item tanpa pemilik ditolak", /belum dipilih/.test(err(() => computeBill([{ name: "Y", qty: 1, amount: 1000, shares: [] }], { discount: 0, total: 1000 }))));
// qty dengan porsi
r = computeBill([{ name: "Es teh", qty: 3, amount: 15000, shares: [{ member_id: "A", units: 2 }, { member_id: "B", units: 1 }] }], { discount: 0, total: 15000 });
t("Qty 3: A 2 porsi = 10.000, B 1 porsi = 5.000", by(r, "A").total === 10000 && by(r, "B").total === 5000);
// fuzz: semua jumlah pas, rincian konsisten
let fuzz = true;
for (let n = 0; n < 3000; n++) {
  const ppl = ["A", "B", "C", "D", "E", "F", "G"].slice(0, 1 + Math.floor(Math.random() * 7));
  const lines = Array.from({ length: 1 + Math.floor(Math.random() * 15) }, (_, i) => ({
    name: "i" + i, qty: 1, amount: Math.floor(Math.random() * 250000) + 1,
    shares: [...new Set([ppl[0], ...ppl.filter(() => Math.random() < 0.4)])].map((m) => ({ member_id: m, units: 1 + Math.floor(Math.random() * 3) })),
  }));
  const S = lines.reduce((a, l) => a + l.amount, 0);
  const D = Math.random() < 0.5 ? 0 : Math.floor(Math.random() * S * 0.5);
  const T = Math.round((S - D) * (1 + Math.random() * 0.2)) + Math.floor(Math.random() * 1000) - 500;
  if (T <= 0) continue;
  const res = computeBill(lines, { subtotal: S, discount: D, total: T });
  const sum = (k: string) => res.allocations.reduce((a: number, x: any) => a + x[k], 0);
  const okk = sum("total") === T && sum("items_amount") === S && sum("discount_amount") === D &&
    res.allocations.every((a) => a.items_amount - a.discount_amount + a.extra_amount === a.total && Number.isInteger(a.total) && a.total >= 0);
  if (!okk) { fuzz = false; console.log({ S, D, T, res }); break; }
}
t("3.000 bill acak: total, subtotal, dan diskon semua orang pas ke struk; item − diskon + service = total", fuzz);
console.log(`${ok}/${ok + bad} lulus`);
Deno.exit(bad ? 1 : 0);
