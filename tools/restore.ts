// Pulihkan data DATE-ssistant dari file backup JSON (hasil /date/backup yang tersimpan di Google Drive).
//
// Pemakaian:
//   TARGET_DB_URL=postgres://... deno run -A tools/restore.ts date-backup-2027-01-05.json            (cek saja)
//   TARGET_DB_URL=postgres://... deno run -A tools/restore.ts date-backup-2027-01-05.json --replace  (timpa)
//
// Syarat: skema "date" di database tujuan sudah dibuat dari supabase/migrations (urut).
// --replace MENGHAPUS semua data skema date di database tujuan lalu mengisinya dari backup,
// dalam satu transaksi (gagal di tengah = tidak ada yang berubah).
// Gambar bukti transfer ada di folder Drive "bukti-transfer"; nama file = path storage dengan "/" diganti "__".
import postgres from "npm:postgres@3.4.5";

const ORDER = [
  "settings", "members", "events", "rsvps", "event_notes", "duties", "duty_assignees", "duty_messages",
  "bills", "bill_lines", "bill_line_shares", "payments", "bill_items", "notes", "resolutions", "resolution_status", "notification_log",
  "member_aliases", "duty_swaps", "claims", "bill_drafts", "bot_sessions", "birthdays",
];
const [file, ...flags] = Deno.args;
if (!file) { console.error("Pakai: deno run -A tools/restore.ts <file-backup.json> [--replace]"); Deno.exit(2); }
const url = Deno.env.get("TARGET_DB_URL");
if (!url) { console.error("Set TARGET_DB_URL ke database tujuan."); Deno.exit(2); }
const backup = JSON.parse(await Deno.readTextFile(file));
if (backup.app !== "DATE-ssistant" || backup.format !== 1) { console.error("Bukan file backup DATE-ssistant format 1."); Deno.exit(2); }

const sql = postgres(url, { prepare: false, max: 1 });
const live = (await sql`select table_name as t from information_schema.tables where table_schema = 'date' and table_type = 'BASE TABLE'`).map((r) => r.t as string);
const unknown = Object.keys(backup.tables).filter((t) => !live.includes(t));
const notInBackup = live.filter((t) => !(t in backup.tables));
console.log(`Backup ${backup.generated_at}`);
for (const t of ORDER) if (t in backup.tables) console.log(`  ${t.padEnd(18)} ${String(backup.tables[t].length).padStart(5)} baris`);
if (unknown.length) { console.error(`Tabel di backup tidak ada di tujuan: ${unknown.join(", ")}. Jalankan migration dulu.`); Deno.exit(1); }
if (notInBackup.length) console.warn(`Peringatan: tabel tujuan tanpa data di backup (dibiarkan kosong): ${notInBackup.join(", ")}`);

if (!flags.includes("--replace")) {
  console.log("\nMode cek saja. Tambahkan --replace untuk menimpa data di database tujuan.");
  await sql.end(); Deno.exit(0);
}
await sql.begin(async (tx) => {
  await tx.unsafe(`truncate ${live.map((t) => `date."${t}"`).join(", ")} cascade`);
  for (const t of ORDER) {
    let rows = backup.tables[t] as Record<string, unknown>[] | undefined;
    if (!rows?.length) continue;
    // resolusi merujuk ke resolusi lain (adopted_from): masukkan yang asli dulu
    if (t === "resolutions") rows = [...rows].sort((a, b) => Number(!!a.adopted_from) - Number(!!b.adopted_from));
    for (let i = 0; i < rows.length; i += 500) {
      await tx.unsafe(`insert into date."${t}" select * from jsonb_populate_recordset(null::date."${t}", $1::text::jsonb)`, [JSON.stringify(rows.slice(i, i + 500))]);
    }
  }
  for (const t of ORDER) {
    if (!(t in backup.tables)) continue;
    const [{ n }] = await tx.unsafe(`select count(*)::int as n from date."${t}"`);
    if (n !== backup.tables[t].length) throw new Error(`Jumlah baris ${t} tidak cocok: ${n} vs ${backup.tables[t].length}`);
  }
});
console.log("\n✅ Restore selesai, jumlah baris semua tabel cocok dengan backup.");
await sql.end();
