// Dipanggil pg_cron jam 08.00, 12.00 & 18.00 WIB. Hanya kirim ke anggota yang punya hal untuk ditindaklanjuti.
// Hutang & bukti transfer hanya diingatkan tanggal 25 dan 1 jam 08.00 (body.money_day bisa memaksa, untuk uji).
import { activeLeads, buildReminder, db, isMoneyDay, loadRuntime, pendingFor, planningMessage, planningStatus, sendTo, snapshot, suggestionFor, todayWIB } from "./core.ts";
import { kasReminders } from "./kas.ts";
import { loadSchedule } from "./schedule.ts";

export async function handleNotify(req: Request): Promise<Response> {
  const t0 = Date.now(), lap: Record<string, number> = {};
  const conf = await loadRuntime();
  lap.runtime = Date.now() - t0;
  if (!conf.cronSecret || req.headers.get("x-cron-secret") !== conf.cronSecret) {
    return new Response("unauthorized", { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const slot: "pagi" | "siang" | "sore" = body.slot === "sore" ? "sore" : body.slot === "siang" ? "siang" : "pagi";
  const dryRun = body.dry_run === true;
  const s = await snapshot();
  lap.snapshot = Date.now() - t0;
  const day = todayWIB();
  const money = slot === "pagi" && (body.money_day === true || isMoneyDay(day));
  const stats = { slot, day, money, sent: 0, nothing_pending: 0, already_sent: 0, failed: 0, muted: 0, preview: [] as unknown[] };

  for (const m of s.members) {
    if (!m.notify_enabled) { stats.muted++; continue; }
    const msg = buildReminder(m, pendingFor(s, m.id), slot, money);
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
  // Perencanaan acara mingguan: jam 08.00 dan 18.00, hanya untuk DL/CT, sampai ada yang konfirmasi, menandai libur,
  // atau sheet menulis Libur. Saran jenis acara + tugas diambil dari Google Sheet (bila dikonfigurasi).
  lap.members = Date.now() - t0;
  const planning = { needed: false, target: "", sent: 0, text: "" };
  if (slot === "pagi" || slot === "sore") {
    const p = await planningStatus(conf, day, await loadSchedule(conf, day));
    planning.needed = p.needed; planning.target = p.target;
    if (p.needed) {
      const msg = planningMessage(conf, p, p.row ? await suggestionFor(conf, p.row) : null);
      planning.text = msg.text;
      if (!dryRun) {
        const logSlot = slot === "pagi" ? "plan" : "plan_sore";
        for (const l of await activeLeads()) {
          const log = await db.from("notification_log").insert({ member_id: l.id, slot: logSlot, day });
          if (log.error) continue;
          const r = await sendTo(l, msg.text, msg.reply_markup);
          if (r.ok) planning.sent++;
          else await db.from("notification_log").delete().match({ member_id: l.id, slot: logSlot, day });
        }
      }
    }
  }
  const kas = slot === "pagi" ? await kasReminders(dryRun, day) : null;
  lap.total = Date.now() - t0;
  // Catatan durasi per tahap (ms) untuk memantau run cron yang lambat di log Supabase.
  console.log(JSON.stringify({ notify: slot, dry: dryRun, sent: stats.sent, failed: stats.failed, plan_sent: planning.sent, ms: lap }));
  return new Response(JSON.stringify({ ...stats, planning, kas, ms: lap }), { headers: { "content-type": "application/json" } });
}
