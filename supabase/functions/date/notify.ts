// Dipanggil pg_cron jam 08.00 & 18.00 WIB. Hanya kirim ke anggota yang punya hal untuk ditindaklanjuti.
import { buildReminder, db, loadRuntime, pendingFor, sendTo, snapshot, todayWIB } from "./core.ts";

export async function handleNotify(req: Request): Promise<Response> {
  const conf = await loadRuntime();
  if (!conf.cronSecret || req.headers.get("x-cron-secret") !== conf.cronSecret) {
    return new Response("unauthorized", { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const slot: "pagi" | "sore" = body.slot === "sore" ? "sore" : "pagi";
  const dryRun = body.dry_run === true;
  const s = await snapshot();
  const day = todayWIB();
  const stats = { slot, day, sent: 0, nothing_pending: 0, already_sent: 0, failed: 0, muted: 0, preview: [] as unknown[] };

  for (const m of s.members) {
    if (!m.notify_enabled) { stats.muted++; continue; }
    const msg = buildReminder(m, pendingFor(s, m.id), slot);
    if (!msg) { stats.nothing_pending++; continue; }
    if (dryRun) { stats.preview.push({ to: m.first_name, text: msg.text }); continue; }
    const log = await db.from("notification_log").insert({ member_id: m.id, slot, day });
    if (log.error) { stats.already_sent++; continue; }
    const r = await sendTo(m, msg.text, msg.reply_markup);
    if (r.ok) stats.sent++;
    else {
      stats.failed++;
      await db.from("notification_log").delete().match({ member_id: m.id, slot, day });
    }
  }
  return new Response(JSON.stringify(stats), { headers: { "content-type": "application/json" } });
}
