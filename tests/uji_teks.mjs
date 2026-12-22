// Uji pembaca teks pembagian: node tests/uji_teks.mjs
import fs from "node:fs"; globalThis.window = {}; (0, eval)(fs.readFileSync(new URL("../docs/split.js", import.meta.url), "utf8"));
const f = window.DATE_SPLIT.fromText, C = [
  ["Dewi: 85.000 (Bakmi ayam, es teh)", ["Dewi", 85000, "Bakmi ayam, es teh"]], ["Dewi: Rp 85.000,00", ["Dewi", 85000, ""]], ["2. *Andi*: 80rb - Nasi goreng", ["Andi", 80000, "Nasi goreng"]],
  ["Budi 70,000", ["Budi", 70000, ""]], ["Dewi: 2 bakmi, 1 es teh = 85.000", ["Dewi", 85000, "2 bakmi, 1 es teh"]], ["Dewi: 2 bakmi, 1 es teh 85.000", ["Dewi", 85000, "2 bakmi, 1 es teh"]],
  ["Dewi: Bakmi ayam, es teh: 85.000", ["Dewi", 85000, "Bakmi ayam, es teh"]], ["| Dewi | 85.000 | Bakmi ayam |", ["Dewi", 85000, "Bakmi ayam"]], ["Dewi: 85.000 (Bakmi 45.000, es teh 2x20.000)", ["Dewi", 85000, "Bakmi 45.000, es teh 2x20.000"]],
  ["Dewi - 85000", ["Dewi", 85000, ""]], ["Dewi Sari\t85000\tBakmi", ["Dewi Sari", 85000, "Bakmi"]], ["Dewi: 1,5jt (tiket)", ["Dewi", 1500000, "tiket"]], ["Dewi, 85.000, Bakmi", ["Dewi", 85000, "Bakmi"]],
];
let bad = 0; const eq = (n, a, b) => { const o = JSON.stringify(a) === JSON.stringify(b); bad += !o; console.log((o ? "✅ " : "❌ ") + n + (o ? "" : " → " + JSON.stringify(a))); };
for (const [t, w] of C) { const r = f(t).rows[0] || {}; eq(t, [r.name, r.amount, r.detail], w); }
eq("Total, header, pemisah, dan nama kosong", f("Nama | Nominal | Pesanan\n---|---|---\nDewi: 10.000\nAndi: \nTotal: 10.000"), { rows: [{ name: "Dewi", amount: 10000, detail: "" }], total: 10000, bad: [] });
eq("Baris tak terbaca dilaporkan", f("Dewi: 10.000\nmakasih ya semua").bad, ["makasih ya semua"]);
const x = [{ name: "Dewi", amount: 85000, detail: "Bakmi 2, es teh" }]; eq("Bolak-balik teks", f(window.DATE_SPLIT.toText(x)).rows, x);
process.exit(bad ? 1 : 0);
