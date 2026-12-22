// Ulang tahun: daftar lengkap (menu) dan 30 hari ke depan (beranda), untuk semua anggota. Tanpa pengingat bot.
import { activeMembers, type Member, todayWIB } from "./core.ts";
import { sql } from "./db.ts";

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

async function listFor(me: Member) {
  const [all, members, today] = [await loadAll(), await activeMembers(), todayWIB()];
  return all.map((b) => ({ name: b.name, month: b.month, day: b.day, in_days: daysUntil(b, today), me: ownerOf(b, all, members) === me.id }))
    .sort((a, b) => a.in_days - b.in_days || a.name.localeCompare(b.name));
}

/** Yang berulang tahun hari ini sampai 30 hari ke depan (beranda). */
export const birthdaysSoon = async (me: Member) => (await listFor(me)).filter((b) => b.in_days <= 30);

export const birthdayHandlers = { "birthdays.list": async (me: Member) => ({ items: await listFor(me) }) };
