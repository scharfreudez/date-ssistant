import { computeBill, BillError } from "../supabase/functions/date/billing.ts";
let ok = 0, bad = 0; const t = (n: string, c: boolean, x?: unknown) => { console.log((c ? "✅ " : "❌ ") + n + (c ? "" : " → " + JSON.stringify(x))); c ? ok++ : bad++; };
const by = (r: any, id: string) => r.allocations.find((a: any) => a.member_id === id);
// contoh di pesan: subtotal 300rb, service 5%, PB1 10% dari (subtotal+service)
let r = computeBill([
  { name: "Nasi goreng", qty: 1, amount: 100000, shares: [{ member_id: "A", units: 1 }] },
  { name: "Steak", qty: 1, amount: 200000, shares: [{ member_id: "B", units: 1 }] },
], { discount: 0, service_amount: 15000, tax_amount: 31500, adjust_amount: 0 });
t("Contoh: grand total 346.500", r.grand_total === 346500, r);
t("Contoh: A (subtotal 100rb) = 115.500, rincian 100.000 + 15.500", by(r, "A").total === 115500 && by(r, "A").items_amount === 100000 && by(r, "A").charges_amount === 15500, by(r, "A"));
// bagi 3 yang tidak habis dibagi
r = computeBill([{ name: "Pizza", qty: 1, amount: 100000, shares: ["A", "B", "C"].map((m) => ({ member_id: m, units: 1 })) }],
  { discount: 0, service_amount: 5000, tax_amount: 10500, adjust_amount: 0 });
const sum = r.allocations.reduce((a: number, x: any) => a + x.total, 0);
t("Bagi 3: jumlah bagian = grand total persis (115.500)", sum === 115500 && r.grand_total === 115500, r.allocations);
t("Bagi 3: selisih antar orang maksimal Rp1", Math.max(...r.allocations.map((a: any) => a.total)) - Math.min(...r.allocations.map((a: any) => a.total)) <= 1, r.allocations);
// 2 porsi untuk 3 orang dengan bobot unit
r = computeBill([{ name: "Es teh", qty: 3, amount: 15000, shares: [{ member_id: "A", units: 2 }, { member_id: "B", units: 1 }] }],
  { discount: 0, service_amount: 0, tax_amount: 0, adjust_amount: 0 });
t("Qty 3: A ambil 2 unit = 10.000, B 1 unit = 5.000", by(r, "A").total === 10000 && by(r, "B").total === 5000, r.allocations);
// diskon + pembulatan negatif
r = computeBill([
  { name: "Paket", qty: 1, amount: 123456, shares: [{ member_id: "A", units: 1 }, { member_id: "B", units: 1 }] },
  { name: "Kopi", qty: 1, amount: 33333, shares: [{ member_id: "C", units: 1 }] },
], { discount: 20000, service_amount: 6839, tax_amount: 14363, adjust_amount: -91 });
t("Diskon + pembulatan: jumlah tetap = grand total", r.allocations.reduce((a: number, x: any) => a + x.total, 0) === r.grand_total, r);
t("Diskon: bagian service bisa negatif tapi items+charges = total", r.allocations.every((a: any) => a.items_amount + a.charges_amount === a.total));
// error
const err = (f: () => unknown) => { try { f(); return ""; } catch (e) { return e instanceof BillError ? e.message : "other"; } };
t("Item tanpa pemilik ditolak", /belum dipilih/.test(err(() => computeBill([{ name: "X", qty: 1, amount: 1000, shares: [] }], { discount: 0, service_amount: 0, tax_amount: 0, adjust_amount: 0 }))));
t("Diskon > subtotal ditolak", /Diskon/.test(err(() => computeBill([{ name: "X", qty: 1, amount: 1000, shares: [{ member_id: "A", units: 1 }] }], { discount: 5000, service_amount: 0, tax_amount: 0, adjust_amount: 0 }))));
// fuzz: 2000 bill acak, jumlah selalu = grand total, tidak ada total negatif
let fuzzOk = true;
for (let n = 0; n < 2000; n++) {
  const ppl = ["A", "B", "C", "D", "E", "F"].slice(0, 1 + Math.floor(Math.random() * 6));
  const lines = Array.from({ length: 1 + Math.floor(Math.random() * 12) }, (_, i) => ({
    name: "i" + i, qty: 1, amount: Math.floor(Math.random() * 200000) + 1,
    shares: ppl.filter(() => Math.random() < 0.5).concat(ppl[0]).filter((v, j, a) => a.indexOf(v) === j).map((m) => ({ member_id: m, units: 1 + Math.floor(Math.random() * 3) })),
  }));
  const S = lines.reduce((a, l) => a + l.amount, 0);
  const sv = Math.round(S * 0.05), tx = Math.round((S + sv) * 0.1);
  const res = computeBill(lines, { discount: 0, service_amount: sv, tax_amount: tx, adjust_amount: 0 });
  const s = res.allocations.reduce((a, x) => a + x.total, 0);
  if (s !== res.grand_total || res.allocations.some((a) => a.total < 0 || !Number.isInteger(a.total))) { fuzzOk = false; console.log(lines, res); break; }
}
t("2.000 bill acak: jumlah bagian selalu = grand total, semua bilangan bulat ≥ 0", fuzzOk);
console.log(`${ok}/${ok + bad} lulus`);
