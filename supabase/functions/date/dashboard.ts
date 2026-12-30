// Ringkasan acara berikutnya untuk dashboard pribadi DL (repo desktop-widget). Hanya baca, hanya GET.
// Dikunci dengan secret tersendiri (vault date_dashboard_secret), bukan secret cron atau backup, dan dipanggil dari
// server dashboard, bukan dari browser (sengaja tanpa CORS). Alasan tidak hadir, tagihan, dan kontak tidak ikut dikirim.
import { activeMembers, addDays, db, loadRuntime, memberName, must, planningStatus, todayWIB, type EventRow } from "./core.ts";
import { loadSchedule } from "./schedule.ts";

const KINDS = ["date", "date_online", "hangout"];
const ONGOING = 3 * 3600e3; // acara yang mulai kurang dari 3 jam lalu masih dianggap "berikutnya"
const dayWIB = (iso: string) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);
const headers = { "content-type": "application/json", "cache-control": "no-store" };

export async function handleDashboard(req: Request): Promise<Response> {
  const conf = await loadRuntime();
  if (!conf.dashboardSecret || req.headers.get("x-dashboard-secret") !== conf.dashboardSecret) return new Response("unauthorized", { status: 401 });
  if (req.method !== "GET") return new Response("method not allowed", { status: 405 });

  const now = Date.now(), today = todayWIB();
  const events = must(await db.from("events").select("*").eq("status", "scheduled").in("kind", KINDS)
    .gte("starts_at", new Date(now - 60 * 86400e3).toISOString()).order("starts_at")) as EventRow[];
  const coming = events.filter((e) => Date.parse(e.starts_at) >= now - ONGOING);
  const past = events.filter((e) => Date.parse(e.starts_at) < now - ONGOING);
  const next = coming[0], last = past[past.length - 1];

  const sheet = await loadSchedule(conf, today);
  let plan = await planningStatus(conf, today, sheet);
  // Acara hari ini sudah selesai: yang ditanyakan adalah minggu depan.
  if (plan.target === today && last && dayWIB(last.starts_at) === today && !(next && dayWIB(next.starts_at) === today)) {
    plan = await planningStatus(conf, addDays(today, 1), sheet);
  }

  const shown = [next, last].filter(Boolean) as EventRow[];
  const members = await activeMembers();
  const rsvps = shown.length
    ? must(await db.from("rsvps").select("event_id,member_id,status").in("event_id", shown.map((e) => e.id))) as { event_id: string; member_id: string; status: string }[]
    : [];
  const recap = (e: EventRow) => {
    const by = new Map(rsvps.filter((r) => r.event_id === e.id).map((r) => [r.member_id, r.status]));
    const names = (s?: string) => members.filter((m) => by.get(m.id) === s).map((m) => memberName(m));
    return {
      kind: e.kind, title: e.title, starts_at: e.starts_at, location: e.location,
      total: members.length, hadir: names("hadir"), tidak: names("tidak"), belum: names(undefined),
    };
  };

  const off = plan.skipped || plan.libur;
  const decided = !!next && (dayWIB(next.starts_at) <= plan.target || off);
  return new Response(JSON.stringify({
    generated_at: new Date(now).toISOString(),
    // ditentukan = acaranya sudah dibuat; belum = tanggal target ada tetapi acaranya belum dibuat; libur = minggu itu diliburkan
    status: decided ? "ditentukan" : off ? "libur" : "belum",
    date: decided ? dayWIB(next.starts_at) : plan.target,
    next: next ? recap(next) : null,
    last: last ? recap(last) : null,
  }), { headers });
}
