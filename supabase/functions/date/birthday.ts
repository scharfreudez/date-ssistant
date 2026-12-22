// Ulang tahun: daftar untuk semua anggota (api) dan pengingat jam 00.00 WIB (/date/birthday, dipanggil pg_cron).
import { activeMembers, db, loadRuntime, type Member, sendTo, todayWIB } from "./core.ts";
import { sql } from "./db.ts";
import { esc, openAppButton } from "./telegram.ts";

export type Birthday = { id: string; name: string; month: number; day: number; member_id: string | null };
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean);

/** Akun milik orang yang berulang tahun: member_id bila diisi, kalau tidak nama depan Telegram yang cocok dengan tepat satu orang. */
export function ownerOf(b: Birthday, all: Birthday[], members: Member[]): string | null {
  if (b.member_id) return b.member_id;
  const taken = new Set(all.map((x) => x.member_id).filter(Boolean));
  const hit = members.filter((m) => {
    const first = words(m.first_name)[0];
    return !!first && !taken.has(m.id) && words(b.name).includes(first) && all.filter((x) => words(x.name).includes(first)).length === 1;
  });
  return hit.length === 1 ? hit[0].id : null;
}

const loadAll = async () => [...await sql<Birthday[]>`select id, name, month, day, member_id from date.birthdays order by month, day, name`];

/** Hari menuju ulang tahun berikutnya (0 = hari ini). 29 Feb → 28 Feb di tahun bukan kabisat. */
export function daysUntil(b: Pick<Birthday, "month" | "day">, today: string): number {
  const t = Date.parse(today + "T00:00:00Z"), y = Number(today.slice(0, 4));
  const at = (yr: number) => Date.UTC(yr, b.month - 1, Math.min(b.day, new Date(Date.UTC(yr, b.month, 0)).getUTCDate()));
  return Math.round(((at(y) >= t ? at(y) : at(y + 1)) - t) / 864e5);
}

export const birthdayHandlers = {
  async "birthdays.list"(me: Member) {
    const [all, members, today] = [await loadAll(), await activeMembers(), todayWIB()];
    return { items: all.map((b) => ({ name: b.name, month: b.month, day: b.day, in_days: daysUntil(b, today), me: ownerOf(b, all, members) === me.id }))
      .sort((a, b) => a.in_days - b.in_days || a.name.localeCompare(b.name)) };
  },
};

const join = (n: string[]) => n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} dan ${n[n.length - 1]}`;
export function birthdayMessage(m: Member, people: { name: string; owner: string | null }[]): string {
  const others = people.filter((p) => p.owner !== m.id).map((p) => `<b>${esc(p.name)}</b>`), lines: string[] = [];
  if (others.length < people.length) lines.push(`🎉 <b>Selamat ulang tahun, ${esc(m.first_name || "teman")}!</b>\nTuhan memberkati tahun barumu.`);
  if (others.length) lines.push(`🎂 Hari ini ${join(others)} ${lines.length ? "juga " : ""}berulang tahun!\nJangan lupa kirim ucapan dan doakan ya.`);
  return lines.join("\n\n");
}

export async function handleBirthday(req: Request): Promise<Response> {
  const conf = await loadRuntime();
  if (!conf.cronSecret || req.headers.get("x-cron-secret") !== conf.cronSecret) return new Response("unauthorized", { status: 401 });
  const body = await req.json().catch(() => ({})), dry = body.dry_run === true;
  // Tanggal lain hanya boleh untuk uji tanpa kirim.
  const day: string = dry && /^\d{4}-\d{2}-\d{2}$/.test(body.day ?? "") ? body.day : todayWIB();
  const today = [...await sql<Birthday[]>`select id, name, month, day, member_id from date.birthdays_on(${day}::date)`];
  const out = { day, birthdays: today.length, sent: 0, already_sent: 0, failed: 0, muted: 0, preview: [] as unknown[] };
  if (today.length) {
    const members = await activeMembers(), all = await loadAll();
    const people = today.map((b) => ({ name: b.name, owner: ownerOf(b, all, members) }));
    const button = openAppButton("Buka app");
    for (const m of members) {
      if (!m.notify_enabled) { out.muted++; continue; }
      const text = birthdayMessage(m, people);
      if (dry) { out.preview.push({ to: m.first_name, text }); continue; }
      const key = { member_id: m.id, slot: "ultah", day };
      if ((await db.from("notification_log").insert(key)).error) { out.already_sent++; continue; }
      if ((await sendTo(m, text, button.length ? { inline_keyboard: [button] } : undefined)).ok) out.sent++;
      else { out.failed++; await db.from("notification_log").delete().match(key); } // dicoba lagi oleh run 00.05
    }
  }
  console.log(JSON.stringify({ birthday: day, dry, n: out.birthdays, sent: out.sent, failed: out.failed }));
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
}
