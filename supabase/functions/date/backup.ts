// Ekspor cadangan untuk Google Drive (ditarik oleh Google Apps Script milik DL, lihat tools/backup-apps-script.gs).
// Dikunci dengan secret tersendiri (vault date_backup_secret), BUKAN secret cron, supaya yang memegang
// skrip backup tidak bisa memicu notifikasi atau setup bot.
import { BUCKET, sql, storage } from "./db.ts";
import { photoPath } from "./avatar.ts";
import { loadRuntime } from "./core.ts";

/** Urutan aman untuk restore (induk dulu). Harus memuat semua tabel di skema date. */
export const BACKUP_TABLES = [
  "settings", "members", "events", "rsvps", "event_notes", "duties", "duty_assignees", "duty_messages",
  "bills", "bill_lines", "bill_line_shares", "payments", "bill_items", "notes", "resolutions", "resolution_status", "notification_log", "member_aliases", "duty_swaps", "claims", "bill_drafts", "bot_sessions", "birthdays",
];
export const BACKUP_FORMAT = 1;

export async function handleBackup(req: Request): Promise<Response> {
  const conf = await loadRuntime();
  if (!conf.backupSecret || req.headers.get("x-backup-secret") !== conf.backupSecret) {
    return new Response("unauthorized", { status: 401 });
  }
  // Pastikan tidak ada tabel baru yang terlewat dari daftar.
  const live = (await sql<{ t: string }[]>`select table_name as t from information_schema.tables where table_schema = 'date' and table_type = 'BASE TABLE'`).map((r) => r.t);
  const missing = live.filter((t) => !BACKUP_TABLES.includes(t));
  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  // Satu transaksi repeatable read = satu snapshot yang konsisten antar tabel.
  await sql.begin("isolation level repeatable read read only", async (tx) => {
    for (const t of BACKUP_TABLES.filter((x) => live.includes(x))) {
      const [r] = await tx.unsafe(`select coalesce(jsonb_agg(x), '[]'::jsonb) as rows from date."${t}" x`);
      tables[t] = r.rows as unknown[];
      counts[t] = tables[t].length;
    }
  });
  // Bukti transfer: link unduh sementara (15 menit). Skrip Drive hanya mengunduh yang belum ada.
  // Semua gambar: bukti transfer lama (per hutang), bukti pembayaran gabungan, foto struk.
  const paths = [...new Set([
    ...((tables.bill_items ?? []) as { proof_path: string | null }[]).map((i) => i.proof_path),
    ...((tables.payments ?? []) as { proof_path: string | null }[]).map((p) => p.proof_path),
    ...((tables.claims ?? []) as { receipt_path: string; payout_path: string | null }[]).flatMap((c) => [c.receipt_path, c.payout_path]),
    ...((tables.bill_drafts ?? []) as { shot_path: string | null; status: string }[]).filter((x) => (x.status === "review" || x.status === "waiting")).map((x) => x.shot_path),
    ...((tables.members ?? []) as { avatar?: string | null }[]).map((m) => photoPath(m.avatar)),
    ...((tables.bills ?? []) as { receipt_path: string | null }[]).map((b) => b.receipt_path),
  ].filter(Boolean) as string[])];
  let proofs: { path: string; url: string | null }[] = [];
  if (paths.length) {
    // Storage bermasalah tidak boleh menggagalkan backup data; link kosong = ditandai gagal oleh skrip Drive.
    try {
      const { data, error } = await storage.from(BUCKET).createSignedUrls(paths, 900);
      if (error) throw error;
      const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      proofs = paths.map((path) => ({ path, url: byPath.get(path) ?? null }));
    } catch (e) {
      console.error("backup: gagal membuat link bukti", e);
      proofs = paths.map((path) => ({ path, url: null }));
    }
  }
  return new Response(JSON.stringify({
    app: "DATE-ssistant", format: BACKUP_FORMAT, generated_at: new Date().toISOString(),
    counts, missing_tables: missing, tables, proofs,
  }), { headers: { "content-type": "application/json" } });
}
