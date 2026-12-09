// Dipanggil pg_cron jam 08.00 & 18.00 WIB. Hanya kirim ke anggota yang punya hal untuk ditindaklanjuti.
import { activeLeads, buildReminder, db, loadRuntime, pendingFor, planningMessage, planningStatus, sendTo, snapshot, todayWIB } from "./core.ts";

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
  // Perencanaan acara mingguan: hanya jam 08.00, untuk DL/CT, sampai acara dibuat atau ditandai libur.
  const planning = { needed: false, target: "", sent: 0 };
  if (slot === "pagi") {
    const p = await planningStatus(conf);
    planning.needed = p.needed; planning.target = p.target;
    if (p.needed && !dryRun) {
      const msg = planningMessage(conf, p);
      for (const l of await activeLeads()) {
        const log = await db.from("notification_log").insert({ member_id: l.id, slot: "plan", day });
        if (log.error) continue;
        const r = await sendTo(l, msg.text, msg.reply_markup);
        if (r.ok) planning.sent++;
        else await db.from("notification_log").delete().match({ member_id: l.id, slot: "plan", day });
      }
    }
  }
  return new Response(JSON.stringify({ ...stats, planning }), { headers: { "content-type": "application/json" } });
}
