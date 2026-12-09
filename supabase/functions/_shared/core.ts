// Logika bersama: DB, anggota, pending items, reminder, RSVP, konfirmasi bayar
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  esc, fmtDate, fmtDateTime, isHttpUrl, MYJPCC_URL, openAppButton, rupiah, tg, type TgUser,
} from "./telegram.ts";

export const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export type Member = {
  id: string; telegram_id: number; username: string | null; first_name: string; last_name: string | null;
  photo_url: string | null; is_admin: boolean; bot_started: boolean; notify_enabled: boolean; bank_info: string | null;
};
export type EventRow = {
  id: string; kind: "date" | "hangout"; title: string; starts_at: string; location: string | null;
  description: string | null; absen_url: string | null; status: string; created_by: string | null;
};
export type Bill = {
  id: string; kind: "patungan" | "kas" | "piutang"; title: string; description: string | null;
  creditor_id: string; bank_info: string | null; due_date: string | null; closed: boolean; created_by: string | null; created_at: string;
};
export type BillItem = {
  id: string; bill_id: string; debtor_id: string; amount: number; status: "unpaid" | "submitted" | "paid";
  proof_path: string | null; note: string | null; submitted_at: string | null; paid_at: string | null; confirmed_by: string | null;
};

const ADMIN_IDS = (Deno.env.get("ADMIN_TELEGRAM_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) {
    console.error(res.error);
    throw new HttpError(500, "Gagal mengakses database");
  }
  return res.data;
}

export const memberName = (m?: Pick<Member, "first_name" | "last_name" | "username"> | null) =>
  !m ? "Anggota" : [m.first_name, m.last_name].filter(Boolean).join(" ").trim() || (m.username ? "@" + m.username : "Anggota");

/** Daftarkan/perbarui anggota dari data Telegram. Admin ditentukan oleh env ADMIN_TELEGRAM_IDS. */
export async function upsertMember(u: TgUser, opts: { botStarted?: boolean } = {}): Promise<Member> {
  const row: Record<string, unknown> = {
    telegram_id: u.id,
    username: u.username ?? null,
    first_name: u.first_name ?? "",
    last_name: u.last_name ?? null,
    last_seen_at: new Date().toISOString(),
  };
  if (u.photo_url) row.photo_url = u.photo_url;
  if (ADMIN_IDS.length) row.is_admin = ADMIN_IDS.includes(String(u.id));
  if (opts.botStarted || u.allows_write_to_pm) row.bot_started = true;
  return must(await db.from("members").upsert(row, { onConflict: "telegram_id" }).select("*").single()) as Member;
}

export async function getMemberByTelegram(tid: number): Promise<Member | null> {
  const { data } = await db.from("members").select("*").eq("telegram_id", tid).maybeSingle();
  return data as Member | null;
}

/** Kirim DM; tandai bot_started sesuai hasil (403 = user belum /start atau memblokir bot). */
export async function sendTo(m: Member, text: string, reply_markup?: unknown) {
  const r = await tg("sendMessage", {
    chat_id: m.telegram_id, text, parse_mode: "HTML", disable_web_page_preview: true,
    ...(reply_markup ? { reply_markup } : {}),
  });
  if (r.ok !== m.bot_started && (r.ok || r.error_code === 403)) {
    await db.from("members").update({ bot_started: r.ok }).eq("id", m.id);
    m.bot_started = r.ok;
  }
  return r;
}

// ---------- tanggal WIB ----------
export const todayWIB = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
export const startOfTodayWIB = () => new Date(`${todayWIB()}T00:00:00+07:00`);
const UNCONFIRMED_WINDOW_DAYS = 14;

// ---------- snapshot data kecil (komunitas < 100 orang) ----------
export type Snapshot = {
  members: Member[]; memberById: Map<string, Member>;
  bills: Map<string, Bill>; items: BillItem[]; events: EventRow[];
  rsvps: { event_id: string; member_id: string; status: string }[];
};

export async function snapshot(): Promise<Snapshot> {
  const from = startOfTodayWIB().toISOString();
  const to = new Date(Date.now() + UNCONFIRMED_WINDOW_DAYS * 86400e3).toISOString();
  const [members, bills, events] = await Promise.all([
    db.from("members").select("*"),
    db.from("bills").select("*").eq("closed", false),
    db.from("events").select("*").eq("status", "scheduled").gte("starts_at", from).lte("starts_at", to).order("starts_at"),
  ]).then((rs) => rs.map(must));
  const billIds = (bills as Bill[]).map((b) => b.id);
  const eventIds = (events as EventRow[]).map((e) => e.id);
  const [items, rsvps] = await Promise.all([
    billIds.length ? db.from("bill_items").select("*").in("bill_id", billIds).neq("status", "paid") : { data: [], error: null },
    eventIds.length ? db.from("rsvps").select("event_id,member_id,status").in("event_id", eventIds) : { data: [], error: null },
  ]).then((rs) => rs.map(must));
  const ms = members as Member[];
  return {
    members: ms,
    memberById: new Map(ms.map((m) => [m.id, m])),
    bills: new Map((bills as Bill[]).map((b) => [b.id, b])),
    items: items as BillItem[],
    events: events as EventRow[],
    rsvps: rsvps as Snapshot["rsvps"],
  };
}

export type Pending = {
  outstanding: (BillItem & { bill: Bill; creditor_name: string; bank: string | null })[];
  outstandingUnpaidTotal: number;
  unconfirmed: EventRow[];
  todayHadir: EventRow[];
  toVerify: (BillItem & { bill: Bill; debtor_name: string })[];
};

export function pendingFor(s: Snapshot, memberId: string): Pending {
  const now = Date.now();
  const outstanding = s.items
    .filter((i) => i.debtor_id === memberId && s.bills.has(i.bill_id))
    .map((i) => {
      const bill = s.bills.get(i.bill_id)!;
      const cr = s.memberById.get(bill.creditor_id);
      return { ...i, bill, creditor_name: memberName(cr), bank: bill.bank_info || cr?.bank_info || null };
    })
    .sort((a, b) => (a.bill.due_date ?? "9999").localeCompare(b.bill.due_date ?? "9999"));
  const mine = new Map(s.rsvps.filter((r) => r.member_id === memberId).map((r) => [r.event_id, r.status]));
  const today = todayWIB();
  const wibDay = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  return {
    outstanding,
    outstandingUnpaidTotal: outstanding.filter((i) => i.status === "unpaid").reduce((a, i) => a + Number(i.amount), 0),
    unconfirmed: s.events.filter((e) => !mine.has(e.id) && new Date(e.starts_at).getTime() > now),
    todayHadir: s.events.filter((e) => mine.get(e.id) === "hadir" && wibDay(e.starts_at) === today && new Date(e.starts_at).getTime() > now),
    toVerify: s.items
      .filter((i) => i.status === "submitted" && s.bills.get(i.bill_id)?.creditor_id === memberId)
      .map((i) => ({ ...i, bill: s.bills.get(i.bill_id)!, debtor_name: memberName(s.memberById.get(i.debtor_id)) })),
  };
}

export const absenLink = (e: Pick<EventRow, "absen_url">) =>
  isHttpUrl(e.absen_url) ? e.absen_url! : isHttpUrl(MYJPCC_URL) ? MYJPCC_URL : null;

const kindLabel = (k: string) => (k === "hangout" ? "Hangout" : "DATE");

export const rsvpButtons = (e: EventRow) => [
  { text: `✅ Hadir · ${e.title.slice(0, 18)}`, callback_data: `r:${e.id}:h` },
  { text: "❌ Tidak bisa", callback_data: `r:${e.id}:t` },
];

/** Susun pesan reminder; null jika tidak ada yang perlu ditindaklanjuti (=> tidak kirim apa pun). */
export function buildReminder(m: Member, p: Pending, slot: "pagi" | "sore") {
  const unpaid = p.outstanding.filter((i) => i.status === "unpaid");
  const showToday = slot === "pagi" ? p.todayHadir : [];
  if (!unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !showToday.length) return null;

  const L: string[] = [`${slot === "pagi" ? "Selamat pagi" : "Selamat sore"}, ${esc(m.first_name || "teman")} 👋`];
  if (showToday.length) {
    L.push("", "🙌 <b>Hari ini kita ketemu</b>");
    for (const e of showToday) L.push(`• ${esc(e.title)} — ${fmtDateTime(e.starts_at)}${e.location ? ` · ${esc(e.location)}` : ""}`);
  }
  if (p.unconfirmed.length) {
    L.push("", "📅 <b>Belum konfirmasi kehadiran</b>");
    for (const e of p.unconfirmed) L.push(`• ${kindLabel(e.kind)}: ${esc(e.title)} — ${fmtDateTime(e.starts_at)}`);
  }
  if (unpaid.length) {
    L.push("", "💸 <b>Outstanding yang perlu ditransfer</b>");
    for (const i of unpaid) {
      L.push(`• ${esc(i.bill.title)} — <b>${rupiah(i.amount)}</b> ke ${esc(i.creditor_name)}` +
        (i.bill.due_date ? ` (sebelum ${fmtDate(i.bill.due_date)})` : ""));
    }
    if (unpaid.length > 1) L.push(`Total: <b>${rupiah(p.outstandingUnpaidTotal)}</b>`);
    L.push("Kalau sudah transfer, upload buktinya di app ya 🙏");
  }
  if (p.toVerify.length) {
    L.push("", "🧾 <b>Bukti transfer menunggu konfirmasimu</b>");
    for (const i of p.toVerify) L.push(`• ${esc(i.debtor_name)} — ${esc(i.bill.title)} ${rupiah(i.amount)}`);
  }

  const keyboard: unknown[][] = p.unconfirmed.slice(0, 4).map(rsvpButtons);
  for (const e of showToday) {
    const link = absenLink(e);
    if (link) keyboard.push([{ text: `📝 Absen myJPCC · ${e.title.slice(0, 20)}`, url: link }]);
  }
  const app = openAppButton();
  if (app.length) keyboard.push(app);
  return { text: L.join("\n"), reply_markup: keyboard.length ? { inline_keyboard: keyboard } : undefined };
}

// ---------- RSVP ----------
export async function setRsvp(eventId: string, member: Member, status: "hadir" | "tidak", reason?: string | null) {
  const ev = must(await db.from("events").select("*").eq("id", eventId).maybeSingle()) as EventRow | null;
  if (!ev || ev.status !== "scheduled") throw new HttpError(404, "Acara tidak ditemukan atau dibatalkan");
  if (new Date(ev.starts_at).getTime() + 6 * 3600e3 < Date.now()) throw new HttpError(400, "Acara sudah lewat");
  must(await db.from("rsvps").upsert({
    event_id: eventId, member_id: member.id, status, reason: reason ?? null, responded_at: new Date().toISOString(),
  }));
  return ev;
}

export function rsvpFollowUp(ev: EventRow, status: "hadir" | "tidak") {
  if (status === "tidak") return { text: `Oke, tercatat tidak hadir di <b>${esc(ev.title)}</b>. Sampai ketemu di lain waktu 🙏` };
  const link = absenLink(ev);
  return {
    text: `Sip, tercatat <b>hadir</b> di ${esc(ev.title)} (${fmtDateTime(ev.starts_at)}).` +
      (link ? "\n\nLanjut isi absen di aplikasi myJPCC ya 👇" : ""),
    reply_markup: link ? { inline_keyboard: [[{ text: "📝 Absen di myJPCC", url: link }]] } : undefined,
  };
}

export async function broadcastEvent(ev: EventRow, intro = "baru dijadwalkan") {
  const members = must(await db.from("members").select("*").eq("notify_enabled", true)) as Member[];
  const text = [
    `📅 <b>${kindLabel(ev.kind)}: ${esc(ev.title)}</b> ${intro}`,
    `🗓 ${fmtDateTime(ev.starts_at)}`,
    ev.location ? `📍 ${esc(ev.location)}` : "",
    ev.description ? `\n${esc(ev.description)}` : "",
    "\nKamu bisa hadir?",
  ].filter(Boolean).join("\n");
  const app = openAppButton("Lihat di app");
  const markup = { inline_keyboard: [rsvpButtons(ev), ...(app.length ? [app] : [])] };
  let sent = 0;
  for (const m of members) if ((await sendTo(m, text, markup)).ok) sent++;
  await db.from("events").update({ broadcast_at: new Date().toISOString() }).eq("id", ev.id);
  return sent;
}

// ---------- pembayaran ----------
export async function confirmPayment(itemId: string, actor: Member, accept: boolean) {
  const item = must(await db.from("bill_items").select("*").eq("id", itemId).maybeSingle()) as BillItem | null;
  if (!item) throw new HttpError(404, "Data tidak ditemukan");
  const bill = must(await db.from("bills").select("*").eq("id", item.bill_id).single()) as Bill;
  if (bill.creditor_id !== actor.id && !actor.is_admin) throw new HttpError(403, "Hanya penerima dana atau admin yang bisa konfirmasi");
  if (item.status === "paid" && accept) return { item, bill, changed: false };

  const patch = accept
    ? { status: "paid", paid_at: new Date().toISOString(), confirmed_by: actor.id }
    : { status: "unpaid", paid_at: null, confirmed_by: null };
  must(await db.from("bill_items").update(patch).eq("id", itemId));

  if (accept) {
    const left = must(await db.from("bill_items").select("id").eq("bill_id", bill.id).neq("status", "paid")) as unknown[];
    if (!left.length) await db.from("bills").update({ closed: true }).eq("id", bill.id);
  }
  const debtor = must(await db.from("members").select("*").eq("id", item.debtor_id).single()) as Member;
  await sendTo(debtor, accept
    ? `✅ Transfer <b>${rupiah(item.amount)}</b> untuk <b>${esc(bill.title)}</b> sudah dikonfirmasi ${esc(memberName(actor))}. Terima kasih!`
    : `ℹ️ Bukti transfer untuk <b>${esc(bill.title)}</b> (${rupiah(item.amount)}) belum bisa dikonfirmasi ${esc(memberName(actor))}. Mohon cek lagi dan upload ulang ya.`,
    { inline_keyboard: [openAppButton()].filter((r) => r.length) });
  return { item: { ...item, ...patch }, bill, changed: true };
}
