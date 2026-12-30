// Uji bahasa Inggris: semua pesan server punya terjemahan, dan tidak ada teks tampilan yang lupa dibungkus T(). Pakai: node tests/uji_bahasa.mjs
import fs from "node:fs";
const R = new URL("..", import.meta.url), rd = (p) => fs.readFileSync(new URL(p, R), "utf8");
globalThis.window = {}; (0, eval)(rd("docs/lang.js"));
const tr = window.DATE_LANG.server; let bad = 0, n = 0;
const F = "supabase/functions/date/", ID = /\b(yang|belum|sudah|tidak|harus|kamu|pilih|isi|hanya|acara|tagihan|hutang|bukti|gagal|orang|klaim)\b/i;
// Tombol & pesan chat bot (tetap Indonesia) dan fitur notes (dinonaktifkan di tampilan) tidak diperiksa.
const msgs = new Set();
for (const f of ["api", "core", "kas", "billing", "review", "avatar"]) {
  for (const l of rd(F + f + ".ts").split("\n")) {
    if (!/HttpError\(|BillError\(|json\(\{ error|err\(|warn\(|text:|\.flag/.test(l) || /console\.warn/.test(l)) continue;
    for (const m of l.matchAll(/"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.|\$\{(?:[^{}`]|`[^`]*`|\{[^{}]*\})*\})*)`/g)) {
      const raw = m[1] ?? m[2]; if (ID.test(raw.replace(/\$\{(?:[^{}`]|`[^`]*`)*\}/g, "")) && /\s/.test(raw) && raw.length > 9 && !/^[✅❌🙏]|<b>|\bnotes\b/u.test(raw)) msgs.add(raw);
    }
  }
}
for (const raw of msgs) {
  const variants = /"lebih" : "kurang"|"kurang" : "lebih"/.test(raw) ? ["lebih", "kurang"] : [""];
  for (const v of variants) {
    const s = raw.replace(/\\"/g, '"').replace(/\$\{(?:[^{}`]|`[^`]*`)*\}/g, (x) => /lebih/.test(x) ? v : "Rp1");
    n++; const out = tr(s); if (out === s) { bad++; console.log("❌ belum diterjemahkan:", s); }
  }
}
console.log(`${bad ? "❌" : "✅"} ${n} pesan server, ${bad} tanpa terjemahan`);
// T(id, en): placeholder ${…} harus sama di kedua bahasa
const app = rd("docs/app.js"); let t = 0, miss = 0;
for (const m of app.matchAll(/T\(("(?:[^"\\]|\\.)*"), ("(?:[^"\\]|\\.)*")\)/g)) { t++; if (m[1] === m[2] && /[a-z]{4}/i.test(m[1]) && !/Resolusi|hangout|Timezone/.test(m[1])) { miss++; console.log("❌ sama persis:", m[1]); } }
console.log(`${miss ? "❌" : "✅"} ${t} teks tampilan sederhana berpasangan`);
process.exit(bad || miss ? 1 : 0);
