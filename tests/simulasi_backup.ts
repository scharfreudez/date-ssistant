// Ambil backup dari /date/backup (data hasil simulasi_peran) lalu simpan ke /tmp/backup-test.json.
import "./sim_lib.ts"; // memasang mock fetch Telegram & storage
await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
const dbm = await import("/home/claude/date-ssistant/supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0;
const ok = (n: string, c: boolean, x?: unknown) => { console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : "  → " + JSON.stringify(x)?.slice(0, 300)}`); if (!c) fails++; };
const get = (h: Record<string, string>) => fetch("http://localhost:8000/date/backup", { headers: h });
let r = await get({});
ok("Tanpa secret → 401", r.status === 401);
r = await get({ "x-backup-secret": "testcron" });
ok("Secret cron tidak berlaku untuk backup → 401", r.status === 401);
r = await get({ "x-backup-secret": "testbackup" });
const b = await r.json();
ok("Secret benar → 200 + format DATE-ssistant", r.status === 200 && b.app === "DATE-ssistant" && b.format === 1);
ok("Tidak ada tabel yang terlewat", b.missing_tables.length === 0, b.missing_tables);
ok("Berisi data anggota & tagihan", b.counts.members >= 5 && b.counts.bills >= 1, b.counts);
ok("Link bukti transfer ikut (bila ada)", b.proofs.every((p: any) => p.path && p.url), b.proofs);
await Deno.writeTextFile("/tmp/backup-test.json", JSON.stringify(b));
console.log("counts", JSON.stringify(b.counts), "proofs", b.proofs.length);
await dbm.sql.end();
Deno.exit(fails ? 1 : 0);
