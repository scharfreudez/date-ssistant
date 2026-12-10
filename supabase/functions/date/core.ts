// Logika bersama: DB, anggota & peran, pending items, reminder, RSVP, jadwal tugas, konfirmasi bayar
import { type Config, config, db } from "./db.ts";
import {
  esc, fmtDate, fmtDateTime, isHttpUrl, openAppButton, rupiah, RUNTIME, tg, type TgUser,
} from "./telegram.ts";

export { db };

/** Muat konfigurasi (vault + date.settings) sebelum menangani request. */
export async function loadRuntime() {
  const c = await config();
  RUNTIME.webappUrl = c.webappUrl;
  RUNTIME.myjpccUrl = c.myjpccUrl;
  return c;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export type Role = "dl" | "ct" | "dm" | "probation";
export const ROLE_LABEL: Record<Role, string> = { dl: "Date Leader", ct: "Core Team", dm: "Date Member", probation: "Probation" };
export const THEMES = ["professional", "clean", "dark", "cute", "classic"];

export type Member = {
  id: string; telegram_id: number; username: string | null; first_name: string; last_name: string | null;
  photo_url: string | null; role: Role; theme: string; bot_started: boolean; notify_enabled: boolean; bank_info: string | null;
  full_name?: string | null; phone?: string | null; bank_name?: string | null; bank_account?: string | null; bank_holder?: string | null; ewallet?: string | null;
  /** pending = menunggu persetujuan DL/CT, inactive = dinonaktifkan (riwayat tetap ada). */
  status: "pending" | "active" | "inactive";
};
export type EventRow = {
  id: string; kind: "date" | "date_online" | "hangout" | "other"; title: string; starts_at: string; location: string | null;
  online_url: string | null; description: string | null; absen_url: string | null; status: string; created_by: string | null;
};
export type Bill = {
  id: string; kind: "patungan" | "kas" | "piutang"; title: string; description: string | null;
  creditor_id: string; bank_info: string | null; due_date: string | null; closed: boolean; created_by: string | null; created_at: string;
  place?: string | null; bill_date?: string | null; grand_total?: number | null;
};
export type BillItem = {
  id: string; bill_id: string; debtor_id: string; amount: number; status: "unpaid" | "submitted" | "paid";
  proof_path: string | null; note: string | null; submitted_at: string | null; paid_at: string | null; confirmed_by: string | null;
  payment_id?: string | null; items_amount?: number | null; charges_amount?: number | null; discount_amount?: number | null;
};
export type Payment = {
  id: string; debtor_id: string; creditor_id: string; amount: number; proof_path: string; note: string | null;
  status: "submitted" | "approved" | "rejected"; created_at: string; decided_at: string | null; decided_by: string | null;
};

/** Rekening tujuan transfer: data rekening terstruktur, atau teks bebas lama. */
export function bankLine(m?: Partial<Member> | null): string | null {
  if (!m) return null;
  const main = m.bank_account ? [m.bank_name, m.bank_account, m.bank_holder ? `a.n. ${m.bank_holder}` : ""].filter(Boolean).join(" ") : (m.bank_info || "");
  const parts = [main, m.ewallet ? `e-wallet: ${m.ewallet}` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
export type Duty = { id: string; event_id: string; role: string; notes: string | null; created_by: string | null; created_at: string };
export type DutyAssignee = { duty_id: string; member_id: string; status: "pending" | "confirmed" | "declined"; reason: string | null };

/** DL & CT boleh melihat dan mengelola semuanya. */
export const isLead = (m?: Pick<Member, "role"> | null) => !!m && (m.role === "dl" || m.role === "ct");
export const isActive = (m?: Pick<Member, "status"> | null) => !!m && m.status === "active";

export async function activeLeads(): Promise<Member[]> {
  return must(await db.from("members").select("*").in("role", ["dl", "ct"]).eq("status", "active")) as Member[];
}
export async function activeMembers(): Promise<Member[]> {
  return must(await db.from("members").select("*").eq("status", "active").order("first_name")) as Member[];
}


export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) {
    console.error(res.error);
    throw new HttpError(500, "Gagal mengakses database. Coba lagi sebentar.");
  }
  return res.data;
}

export const memberName = (m?: Pick<Member, "first_name" | "last_name" | "username"> | null) =>
  !m ? "Anggota" : [m.first_name, m.last_name].filter(Boolean).join(" ").trim() || (m.username ? "@" + m.username : "Anggota");

export async function getMemberByTelegram(tid: number): Promise<Member | null> {
  const { data } = await db.from("members").select("*").eq("telegram_id", tid).maybeSingle();
  return data as Member | null;
}

/** Daftarkan/perbarui anggota dari data Telegram. Anggota baru = Probation; DL/CT dikabari. */
export async function upsertMember(u: TgUser, opts: { botStarted?: boolean } = {}): Promise<Member> {
  const base: Record<string, unknown> = {
    username: u.username ?? null,
    first_name: u.first_name ?? "",
    last_name: u.last_name ?? null,
    last_seen_at: new Date().toISOString(),
  };
  if (u.photo_url) base.photo_url = u.photo_url;
  if (opts.botStarted || u.allows_write_to_pm) base.bot_started = true;
  const { dlIds } = await config();
  // Date Leader awal: Telegram ID di settings dl_telegram_ids, atau orang pertama yang login bila belum ada DL.
  let isBootDL = dlIds.includes(String(u.id));

  const existing = await getMemberByTelegram(u.id);
  if (existing) {
    if (isBootDL && existing.role !== "dl") base.role = "dl";
    return must(await db.from("members").update(base).eq("id", existing.id).select("*").single()) as Member;
  }
  if (!isBootDL && !dlIds.length) {
    const anyDL = must(await db.from("members").select("id").eq("role", "dl").limit(1)) as unknown[];
    isBootDL = anyDL.length === 0;
  }
  const { data, error } = await db.from("members")
    .insert({ ...base, telegram_id: u.id, role: isBootDL ? "dl" : "probation", status: isBootDL ? "active" : "pending" })
    .select("*").single();
  if (error) { // balapan dua request pertama: ambil yang sudah ada
    const again = await getMemberByTelegram(u.id);
    if (again) return again;
    throw new HttpError(500, "Gagal mendaftarkan akun. Coba buka ulang app.");
  }
  const m = data as Member;
  if (!isBootDL) {
    for (const l of await activeLeads()) {
      await sendTo(l,
        `🙋 <b>${esc(memberName(m))}</b>${m.username ? ` (@${esc(m.username)})` : ""} minta bergabung ke DATE-ssistant.\n` +
          `Sebelum disetujui, dia tidak bisa melihat acara, anggota, atau data apa pun.`,
        { inline_keyboard: [[
          { text: "✅ Terima (Probation)", callback_data: `a:${m.id}:y` },
          { text: "✖️ Tolak", callback_data: `a:${m.id}:n` },
        ]] });
    }
  }
  return m;
}

/** DL/CT menerima atau menolak pendaftar baru. */
export async function approveMember(actor: Member, memberId: string, accept: boolean) {
  if (!isLead(actor) || !isActive(actor)) throw new HttpError(403, "Khusus Date Leader dan Core Team.");
  const m = must(await db.from("members").select("*").eq("id", memberId).maybeSingle()) as Member | null;
  if (!m) throw new HttpError(404, "Anggota tidak ditemukan.");
  if (m.status !== "pending") return { member: m, changed: false };
  const status = accept ? "active" : "inactive";
  must(await db.from("members").update({ status }).eq("id", m.id));
  await sendTo(m, accept
    ? `🎉 Kamu sudah diterima di DATE-ssistant sebagai <b>Probation</b>. Buka app untuk lihat acara dan jadwal.`
    : `Maaf, pendaftaranmu di DATE-ssistant belum bisa diterima. Hubungi Date Leader kalau ini keliru.`,
    accept ? { inline_keyboard: [openAppButton()].filter((r) => r.length) } : undefined);
  return { member: { ...m, status }, changed: true };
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
export const wibDay = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
const REMINDER_WINDOW_DAYS = 7; // hanya acara 7 hari ke depan yang diingatkan (acara bisa dibuat berminggu-minggu sebelumnya)

// ---------- snapshot data kecil (komunitas < 100 orang) ----------
export type Snapshot = {
  members: Member[]; memberById: Map<string, Member>;
  bills: Map<string, Bill>; items: BillItem[]; events: EventRow[]; eventById: Map<string, EventRow>;
  rsvps: { event_id: string; member_id: string; status: string }[];
  duties: Duty[]; assignees: DutyAssignee[];
};

const empty = { data: [], error: null };

export async function snapshot(): Promise<Snapshot> {
  const from = startOfTodayWIB().toISOString();
  const to = new Date(Date.now() + REMINDER_WINDOW_DAYS * 86400e3).toISOString();
  const [members, bills, events] = await Promise.all([
    db.from("members").select("*"),
    db.from("bills").select("*").eq("closed", false),
    db.from("events").select("*").eq("status", "scheduled").gte("starts_at", from).lte("starts_at", to).order("starts_at"),
  ]).then((rs) => rs.map(must));
  const billIds = (bills as Bill[]).map((b) => b.id);
  const eventIds = (events as EventRow[]).map((e) => e.id);
  const [items, rsvps, duties] = await Promise.all([
    billIds.length ? db.from("bill_items").select("*").in("bill_id", billIds).neq("status", "paid") : empty,
    eventIds.length ? db.from("rsvps").select("event_id,member_id,status").in("event_id", eventIds) : empty,
    eventIds.length ? db.from("duties").select("*").in("event_id", eventIds) : empty,
  ]).then((rs) => rs.map(must));
  const dutyIds = (duties as Duty[]).map((d) => d.id);
  const assignees = dutyIds.length ? must(await db.from("duty_assignees").select("*").in("duty_id", dutyIds)) : [];
  const ms = (members as Member[]).filter(isActive);
  const evs = events as EventRow[];
  return {
    members: ms,
    memberById: new Map((members as Member[]).map((m) => [m.id, m])), // termasuk nonaktif, agar nama tetap tampil
    bills: new Map((bills as Bill[]).map((b) => [b.id, b])),
    items: items as BillItem[],
    events: evs,
    eventById: new Map(evs.map((e) => [e.id, e])),
    rsvps: rsvps as Snapshot["rsvps"],
    duties: duties as Duty[],
    assignees: assignees as DutyAssignee[],
  };
}

export type MyDuty = Duty & { event: EventRow; status: DutyAssignee["status"]; partners: string[] };

export type Pending = {
  outstanding: (BillItem & { bill: Bill; creditor_name: string; bank: string | null })[];
  outstandingUnpaidTotal: number;
  unconfirmed: EventRow[];
  todayHadir: EventRow[];
  dutiesPending: MyDuty[];
  dutiesToday: MyDuty[];
  toVerify: (BillItem & { bill: Bill; debtor_name: string })[];
};

export function pendingFor(s: Snapshot, memberId: string): Pending {
  const now = Date.now();
  const outstanding = s.items
    .filter((i) => i.debtor_id === memberId && s.bills.has(i.bill_id))
    .map((i) => {
      const bill = s.bills.get(i.bill_id)!;
      const cr = s.memberById.get(bill.creditor_id);
      return { ...i, bill, creditor_name: memberName(cr), bank: bill.bank_info || bankLine(cr) };
    })
    .sort((a, b) => (a.bill.due_date ?? "9999").localeCompare(b.bill.due_date ?? "9999"));
  const mine = new Map(s.rsvps.filter((r) => r.member_id === memberId).map((r) => [r.event_id, r.status]));
  const today = todayWIB();
  const future = (e: EventRow) => new Date(e.starts_at).getTime() > now;

  const myDuties: MyDuty[] = s.assignees
    .filter((a) => a.member_id === memberId)
    .map((a) => {
      const d = s.duties.find((x) => x.id === a.duty_id)!;
      const event = s.eventById.get(d.event_id)!;
      const partners = s.assignees
        .filter((x) => x.duty_id === d.id && x.member_id !== memberId)
        .map((x) => memberName(s.memberById.get(x.member_id)));
      return { ...d, event, status: a.status, partners };
    })
    .filter((d) => d.event && future(d.event))
    .sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));

  return {
    outstanding,
    outstandingUnpaidTotal: outstanding.filter((i) => i.status === "unpaid").reduce((a, i) => a + Number(i.amount), 0),
    unconfirmed: s.events.filter((e) => !mine.has(e.id) && future(e)),
    todayHadir: s.events.filter((e) => mine.get(e.id) === "hadir" && wibDay(e.starts_at) === today && future(e)),
    dutiesPending: myDuties.filter((d) => d.status === "pending"),
    dutiesToday: myDuties.filter((d) => d.status === "confirmed" && wibDay(d.event.starts_at) === today),
    toVerify: s.items
      .filter((i) => i.status === "submitted" && s.bills.get(i.bill_id)?.creditor_id === memberId)
      .map((i) => ({ ...i, bill: s.bills.get(i.bill_id)!, debtor_name: memberName(s.memberById.get(i.debtor_id)) })),
  };
}

export const absenLink = (e: Pick<EventRow, "absen_url">) =>
  isHttpUrl(e.absen_url) ? e.absen_url! : isHttpUrl(RUNTIME.myjpccUrl) ? RUNTIME.myjpccUrl : null;

export const KIND_LABEL: Record<string, string> = { date: "DATE offline", date_online: "DATE online", hangout: "Hangout", other: "Acara" };
const kindLabel = (k: string) => KIND_LABEL[k] ?? "Acara";
/** Baris lokasi/link untuk pesan bot. */
export const whereLine = (e: Pick<EventRow, "location" | "online_url" | "kind">) =>
  e.kind === "date_online" ? (e.online_url ? `🔗 Online: ${esc(e.online_url)}` : "🔗 Online") : e.location ? `📍 ${esc(e.location)}` : "";
const linkButton = (e: Pick<EventRow, "online_url" | "kind">) =>
  e.kind === "date_online" && isHttpUrl(e.online_url) ? [{ text: "🔗 Gabung online", url: e.online_url! }] : [];
const short = (s: string, n = 16) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export const rsvpButtons = (e: EventRow) => [
  { text: `✅ Hadir · ${short(e.title)}`, callback_data: `r:${e.id}:h` },
  { text: "❌ Tidak bisa", callback_data: `r:${e.id}:t` },
];
export const dutyButtons = (d: Pick<Duty, "id" | "role">) => [
  { text: `👍 Siap ${short(d.role)}`, callback_data: `d:${d.id}:y` },
  { text: "🙏 Tidak bisa", callback_data: `d:${d.id}:n` },
];

/** Susun pesan reminder; null jika tidak ada yang perlu ditindaklanjuti (=> tidak kirim apa pun). */
/** money=false: bagian hutang/bukti transfer tidak ikut (pengingat uang hanya tanggal 25 & 1, jam 08.00). */
export function buildReminder(m: Member, p: Pending, slot: "pagi" | "siang" | "sore" | "manual", money = true) {
  if (!money) p = { ...p, outstanding: [], outstandingUnpaidTotal: 0, toVerify: [] };
  const unpaid = p.outstanding.filter((i) => i.status === "unpaid");
  const morning = slot === "pagi" || slot === "manual"; // pagi & kirim manual memuat acara hari ini
  const showToday = morning ? p.todayHadir : [];
  const dutyToday = morning ? p.dutiesToday : [];
  if (!unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !p.dutiesPending.length &&
    !showToday.length && !dutyToday.length) return null;

  const L: string[] = [`${slot === "pagi" ? "Selamat pagi" : slot === "siang" ? "Selamat siang" : slot === "sore" ? "Selamat sore" : "Halo"}, ${esc(m.first_name || "teman")} 👋`];
  if (showToday.length || dutyToday.length) {
    L.push("", "🙌 <b>Hari ini kita ketemu</b>");
    for (const e of showToday) L.push(`• ${esc(e.title)} — ${fmtDateTime(e.starts_at)}${whereLine(e) ? ` · ${whereLine(e)}` : ""}`);
    for (const d of dutyToday) {
      L.push(`• Tugasmu: <b>${esc(d.role)}</b>${d.partners.length ? ` bareng ${esc(d.partners.join(", "))}` : ""}`);
    }
  }
  if (p.dutiesPending.length) {
    L.push("", "🧩 <b>Jadwal tugas yang perlu kamu konfirmasi</b>");
    for (const d of p.dutiesPending) {
      L.push(`• ${esc(d.role)} — ${esc(d.event.title)}, ${fmtDateTime(d.event.starts_at)}` +
        (d.partners.length ? ` (bareng ${esc(d.partners.join(", "))})` : ""));
    }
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
    L.push("", "🧾 <b>Bukti transfer menunggu approve-mu</b>");
    for (const i of p.toVerify) L.push(`• ${esc(i.debtor_name)} — ${esc(i.bill.title)} ${rupiah(i.amount)}`);
  }

  const keyboard: unknown[][] = [
    ...p.dutiesPending.slice(0, 3).map(dutyButtons),
    ...p.unconfirmed.slice(0, 3).map(rsvpButtons),
  ];
  for (const e of showToday) {
    const lb = linkButton(e);
    if (lb.length) keyboard.push(lb);
    const link = absenLink(e);
    if (link) keyboard.push([{ text: `📝 Absen myJPCC · ${short(e.title, 20)}`, url: link }]);
  }
  const app = openAppButton();
  if (app.length) keyboard.push(app);
  return { text: L.join("\n"), reply_markup: keyboard.length ? { inline_keyboard: keyboard } : undefined };
}

// ---------- RSVP ----------
export async function setRsvp(eventId: string, member: Member, status: "hadir" | "tidak", reason?: string | null) {
  const ev = must(await db.from("events").select("*").eq("id", eventId).maybeSingle()) as EventRow | null;
  if (!ev || ev.status !== "scheduled") throw new HttpError(404, "Acara tidak ditemukan atau sudah dibatalkan.");
  if (new Date(ev.starts_at).getTime() + 6 * 3600e3 < Date.now()) throw new HttpError(400, "Acara sudah lewat.");
  must(await db.from("rsvps").upsert({
    event_id: eventId, member_id: member.id, status, reason: reason ?? null, responded_at: new Date().toISOString(),
  }, { onConflict: "event_id,member_id" }));
  return ev;
}

export function rsvpFollowUp(ev: EventRow, status: "hadir" | "tidak") {
  if (status === "tidak") return { text: `Oke, tercatat tidak hadir di <b>${esc(ev.title)}</b>. Sampai ketemu di lain waktu 🙏` };
  const link = absenLink(ev);
  const rows = [...(link ? [[{ text: "📝 Absen di myJPCC", url: link }]] : []), ...(linkButton(ev).length ? [linkButton(ev)] : [])];
  return {
    text: `Sip, tercatat <b>hadir</b> di ${esc(ev.title)} (${fmtDateTime(ev.starts_at)}).` +
      (whereLine(ev) ? `\n${whereLine(ev)}` : "") +
      (link ? `\n\nLanjut isi absen di aplikasi myJPCC ya 👇\nKalau malah terbuka halaman depan, salin link ini (ketuk untuk menyalin) lalu buka lewat browser/app: <code>${esc(link)}</code>` : ""),
    reply_markup: rows.length ? { inline_keyboard: rows } : undefined,
  };
}

// ---------- perencanaan acara mingguan (DL/CT) ----------
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const dayName = (d: number) => HARI[((d % 7) + 7) % 7];
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const weekday = (ymd: string) => new Date(ymd + "T00:00:00Z").getUTCDay();

/**
 * Tanggal acara mingguan berikutnya (hari ini termasuk) dan apakah DL/CT perlu diingatkan.
 * Pengingat mulai hari Minggu sebelum tanggal itu, setiap pagi, sampai ada acara di tanggal itu
 * atau minggu itu ditandai libur.
 */
export async function planningStatus(conf: Config, today = todayWIB()) {
  const wd = conf.weeklyDay;
  const daysUntil = (wd - weekday(today) + 7) % 7;
  const target = addDays(today, daysUntil);
  const windowDays = wd === 0 ? 7 : wd; // jarak Minggu → hari acara
  const inWindow = daysUntil <= windowDays;
  const from = new Date(`${target}T00:00:00+07:00`).toISOString();
  const to = new Date(`${target}T23:59:59+07:00`).toISOString();
  const evs = must(await db.from("events").select("id,title,kind").eq("status", "scheduled").gte("starts_at", from).lte("starts_at", to)) as
    { id: string; title: string; kind: string }[];
  const skipped = conf.skipDate === target;
  return { target, targetLabel: `${dayName(wd)}, ${fmtDate(target)}`, inWindow, events: evs, skipped, needed: inWindow && !evs.length && !skipped };
}

export function planningMessage(conf: Config, p: { target: string; targetLabel: string }) {
  return {
    text: `🗓 <b>Acara ${esc(p.targetLabel)} belum ditentukan.</b>\nPilih jenis acaranya. Pengingat ini muncul tiap jam 08.00 sampai ada yang membuat acara atau menandai libur.`,
    reply_markup: {
      inline_keyboard: [
        [{ text: `🏠 DATE offline · ${short(conf.defaultLocation || "lokasi", 18)} ${conf.weeklyTime}`, callback_data: `w:d:${p.target}` }],
        [{ text: `💻 DATE online · Discord ${conf.weeklyTime}`, callback_data: `w:o:${p.target}` }],
        ...[openAppButton("✏️ Hangout / acara lain / atur sendiri")].filter((r) => r.length),
        [{ text: "🚫 Libur minggu ini", callback_data: `w:x:${p.target}` }],
      ],
    },
  };
}

/** Buat acara mingguan cepat dari tombol bot. Menolak bila tanggal itu sudah punya acara. */
export async function quickCreateWeekly(conf: Config, actor: Member, target: string, kind: "date" | "date_online") {
  if (!isLead(actor) || !isActive(actor)) throw new HttpError(403, "Khusus Date Leader dan Core Team.");
  const p = await planningStatus(conf, target);
  if (p.events.length) throw new HttpError(400, `Sudah ada acara di tanggal itu: ${p.events[0].title}`);
  const starts = new Date(`${target}T${conf.weeklyTime}:00+07:00`);
  if (starts.getTime() < Date.now()) throw new HttpError(400, "Waktunya sudah lewat.");
  const ev = must(await db.from("events").insert({
    kind, title: kind === "date_online" ? "DATE Online" : "DATE Mingguan", starts_at: starts.toISOString(),
    location: kind === "date" ? conf.defaultLocation || null : null,
    online_url: kind === "date_online" ? conf.discordUrl || null : null, created_by: actor.id,
  }).select("*").single()) as EventRow;
  const sent = await broadcastEvent(ev);
  return { ev, sent };
}

export async function broadcastEvent(ev: EventRow, intro = "baru dijadwalkan") {
  const members = must(await db.from("members").select("*").eq("notify_enabled", true).eq("status", "active")) as Member[];
  const text = [
    `📅 <b>${kindLabel(ev.kind)}: ${esc(ev.title)}</b> ${intro}`,
    `🗓 ${fmtDateTime(ev.starts_at)}`,
    whereLine(ev),
    ev.description ? `\n${esc(ev.description)}` : "",
    "\nKamu bisa hadir?",
  ].filter(Boolean).join("\n");
  const app = openAppButton("Lihat di app");
  const lb = linkButton(ev);
  const markup = { inline_keyboard: [rsvpButtons(ev), ...(lb.length ? [lb] : []), ...(app.length ? [app] : [])] };
  let sent = 0;
  for (const m of members) if ((await sendTo(m, text, markup)).ok) sent++;
  await db.from("events").update({ broadcast_at: new Date().toISOString() }).eq("id", ev.id);
  return sent;
}

// ---------- jadwal tugas ----------
export async function loadDuty(dutyId: string) {
  const duty = must(await db.from("duties").select("*").eq("id", dutyId).maybeSingle()) as Duty | null;
  if (!duty) throw new HttpError(404, "Jadwal tugas tidak ditemukan.");
  const event = must(await db.from("events").select("*").eq("id", duty.event_id).single()) as EventRow;
  const assignees = must(await db.from("duty_assignees").select("*").eq("duty_id", dutyId)) as DutyAssignee[];
  return { duty, event, assignees };
}

/** Assignee atau DL/CT saja yang boleh melihat/menulis di tugas ini. */
export async function dutyAccess(dutyId: string, me: Member) {
  const d = await loadDuty(dutyId);
  const assigned = d.assignees.some((a) => a.member_id === me.id);
  if (!assigned && !isLead(me)) throw new HttpError(403, "Tugas ini bukan milikmu.");
  return { ...d, assigned };
}

export async function notifyDutyAssigned(duty: Duty, event: EventRow, memberIds: string[]) {
  if (!memberIds.length) return 0;
  const all = must(await db.from("duty_assignees").select("member_id").eq("duty_id", duty.id)) as { member_id: string }[];
  const ms = must(await db.from("members").select("*").in("id", all.map((a) => a.member_id))) as Member[];
  let sent = 0;
  for (const m of ms.filter((x) => memberIds.includes(x.id))) {
    const partners = ms.filter((x) => x.id !== m.id).map(memberName);
    const r = await sendTo(m, [
      `🧩 <b>Kamu dapat jadwal tugas</b>`,
      `${esc(duty.role)} — ${esc(event.title)}`,
      `🗓 ${fmtDateTime(event.starts_at)}`,
      partners.length ? `👥 Bareng ${esc(partners.join(", "))}` : "",
      duty.notes ? `\n${esc(duty.notes)}` : "",
      `\nBisa ambil tugas ini?`,
    ].filter(Boolean).join("\n"), { inline_keyboard: [dutyButtons(duty), openAppButton("Buka chat tugas")].filter((r) => r.length) });
    if (r.ok) sent++;
  }
  return sent;
}

export async function respondDuty(dutyId: string, me: Member, status: "confirmed" | "declined", reason?: string | null) {
  const { duty, event, assignees } = await loadDuty(dutyId);
  if (!assignees.some((a) => a.member_id === me.id)) throw new HttpError(403, "Tugas ini bukan milikmu.");
  if (new Date(event.starts_at).getTime() + 6 * 3600e3 < Date.now()) throw new HttpError(400, "Acara sudah lewat.");
  must(await db.from("duty_assignees").update({ status, reason: reason ?? null, responded_at: new Date().toISOString() })
    .eq("duty_id", dutyId).eq("member_id", me.id));
  if (status === "declined") { // kabari DL/CT supaya cari pengganti
    for (const l of (await activeLeads()).filter((x) => x.id !== me.id)) {
      await sendTo(l, `⚠️ <b>${esc(memberName(me))}</b> tidak bisa tugas <b>${esc(duty.role)}</b> di ${esc(event.title)} (${fmtDateTime(event.starts_at)}).` +
        (reason ? `\nAlasan: ${esc(reason)}` : "") + `\nCari pengganti di tab Jadwal.`);
    }
  }
  return { duty, event };
}

// ---------- pembayaran ----------
/** Tanggal pengingat uang (WIB): tanggal 25 dan tanggal 1. */
export const isMoneyDay = (day = todayWIB()) => day.endsWith("-25") || day.endsWith("-01");

/** Approve / tolak satu pembayaran (bisa mencakup beberapa hutang). Hanya penalang (penerima dana). */
export async function decidePayment(paymentId: string, actor: Member, accept: boolean) {
  const pay = must(await db.from("payments").select("*").eq("id", paymentId).maybeSingle()) as Payment | null;
  if (!pay) throw new HttpError(404, "Pembayaran tidak ditemukan.");
  if (pay.creditor_id !== actor.id) throw new HttpError(403, "Hanya penalang (penerima transfer) yang bisa approve.");
  if (pay.status !== "submitted") return { payment: pay, changed: false };
  const now = new Date().toISOString();
  const items = must(await db.from("bill_items").select("*").eq("payment_id", pay.id)) as BillItem[];
  must(await db.from("payments").update({ status: accept ? "approved" : "rejected", decided_at: now, decided_by: actor.id }).eq("id", pay.id));
  if (accept) {
    must(await db.from("bill_items").update({ status: "paid", paid_at: now, confirmed_by: actor.id }).eq("payment_id", pay.id));
    for (const billId of [...new Set(items.map((i) => i.bill_id))]) {
      const left = must(await db.from("bill_items").select("id").eq("bill_id", billId).neq("status", "paid")) as unknown[];
      if (!left.length) await db.from("bills").update({ closed: true }).eq("id", billId);
    }
  } else {
    must(await db.from("bill_items").update({ status: "unpaid", payment_id: null, submitted_at: null }).eq("payment_id", pay.id));
  }
  const bills = items.length ? must(await db.from("bills").select("id,title").in("id", items.map((i) => i.bill_id))) as { id: string; title: string }[] : [];
  const what = bills.map((b) => esc(b.title)).join(", ");
  const debtor = must(await db.from("members").select("*").eq("id", pay.debtor_id).single()) as Member;
  await sendTo(debtor, accept
    ? `✅ Transfer <b>${rupiah(pay.amount)}</b> (${what}) sudah di-approve ${esc(memberName(actor))}. Hutangnya selesai, terima kasih!`
    : `ℹ️ Transfer <b>${rupiah(pay.amount)}</b> (${what}) belum bisa di-approve ${esc(memberName(actor))}. Hutangnya kembali terbuka; cek lagi lalu upload ulang ya.`,
    { inline_keyboard: [openAppButton()].filter((r) => r.length) });
  return { payment: { ...pay, status: accept ? "approved" : "rejected" }, changed: true };
}
