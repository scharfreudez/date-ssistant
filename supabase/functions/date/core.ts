// Logika bersama: DB, anggota & peran, pending items, reminder, RSVP, jadwal tugas, konfirmasi bayar
import { type Config, config, db, sql } from "./db.ts";
import { loadSchedule, type NameMember, normName, resolveNames, type ScheduleLoad, type SheetRow } from "./schedule.ts";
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
export const THEMES = ["professional", "clean", "dark", "cute", "classic", "motion", "apple"];

export type Member = {
  id: string; telegram_id: number; username: string | null; first_name: string; last_name: string | null;
  photo_url: string | null; avatar?: string | null; role: Role; theme: string; bot_started: boolean; notify_enabled: boolean; bank_info: string | null;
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
  detail?: string | null;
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
  rsvps: { event_id: string; member_id: string; status: string; reason: string | null }[];
  duties: Duty[]; assignees: DutyAssignee[]; swaps: DutySwap[];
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
    eventIds.length ? db.from("rsvps").select("event_id,member_id,status,reason").in("event_id", eventIds) : empty,
    eventIds.length ? db.from("duties").select("*").in("event_id", eventIds) : empty,
  ]).then((rs) => rs.map(must));
  const dutyIds = (duties as Duty[]).map((d) => d.id);
  const [assignees, swaps] = dutyIds.length
    ? (await Promise.all([
      db.from("duty_assignees").select("*").in("duty_id", dutyIds),
      db.from("duty_swaps").select("*").in("duty_id", dutyIds).eq("status", "pending"),
    ])).map(must)
    : [[], []];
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
    swaps: swaps as DutySwap[],
  };
}

export type MyDuty = Duty & { event: EventRow; status: DutyAssignee["status"]; partners: string[] };

/** Permintaan menggantikan tugas yang menunggu jawabanku. */
export type SwapAsk = { id: string; role: string; notes: string | null; event: EventRow; from_name: string };
/** Tugas acara dekat yang belum ada orangnya (untuk DL/CT). declined/pending = nama; keduanya kosong = belum ditugaskan. */
export type OpenDuty = { role: string; event: EventRow; declined: string[]; pending: string[]; asked: string[] };

const OPEN_DUTY_DAYS = 2; // H-2 s.d. hari H
function openDuties(s: Snapshot, now = Date.now()): OpenDuty[] {
  const limit = addDays(todayWIB(), OPEN_DUTY_DAYS), name = (id: string) => memberName(s.memberById.get(id));
  const out: OpenDuty[] = [];
  for (const event of s.events) {
    if (new Date(event.starts_at).getTime() <= now || wibDay(event.starts_at) > limit) continue;
    const ds = s.duties.filter((d) => d.event_id === event.id);
    // DATE offline/online selalu punya petugas; hangout & acara lain boleh tanpa tugas.
    if (!ds.length && (event.kind === "date" || event.kind === "date_online")) out.push({ role: "", event, declined: [], pending: [], asked: [] });
    for (const d of ds) {
      const as = s.assignees.filter((a) => a.duty_id === d.id), of = (st: string) => as.filter((a) => a.status === st).map((a) => name(a.member_id));
      if (as.length && as.every((a) => a.status === "confirmed")) continue;
      out.push({ role: d.role, event, declined: of("declined"), pending: of("pending"), asked: s.swaps.filter((w) => w.duty_id === d.id).map((w) => name(w.to_member)) });
    }
  }
  return out;
}

export type Pending = {
  outstanding: (BillItem & { bill: Bill; creditor_name: string; bank: string | null })[];
  outstandingUnpaidTotal: number;
  unconfirmed: EventRow[];
  todayHadir: EventRow[];
  dutiesPending: MyDuty[];
  dutiesToday: MyDuty[];
  toVerify: (BillItem & { bill: Bill; debtor_name: string; for_name: string | null })[];
  swapAsks: SwapAsk[];
  dutiesOpen: OpenDuty[];
};

export function pendingFor(s: Snapshot, memberId: string): Pending {
  const now = Date.now(), meRow = s.memberById.get(memberId);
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
      .filter((i) => {
        if (i.status !== "submitted") return false;
        const cr = s.bills.get(i.bill_id)?.creditor_id;
        // Penerima yang sudah nonaktif tidak bisa membuka app: Date Leader yang memutuskan (kecuali transfernya sendiri).
        return cr === memberId || (meRow?.role === "dl" && !!cr && !isActive(s.memberById.get(cr)) && i.debtor_id !== memberId);
      })
      .map((i) => {
        const bill = s.bills.get(i.bill_id)!;
        return { ...i, bill, debtor_name: memberName(s.memberById.get(i.debtor_id)), for_name: bill.creditor_id === memberId ? null : memberName(s.memberById.get(bill.creditor_id)) };
      }),
    swapAsks: s.swaps.filter((w) => w.to_member === memberId).flatMap((w) => {
      const d = s.duties.find((x) => x.id === w.duty_id), event = d && s.eventById.get(d.event_id);
      return d && event && future(event) ? [{ id: w.id, role: d.role, notes: d.notes, event, from_name: memberName(s.memberById.get(w.from_member)) }] : [];
    }),
    dutiesOpen: isLead(meRow) ? openDuties(s, now) : [],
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
export const swapButtons = (id: string) => [
  { text: "✅ Saya ambil", callback_data: `s:${id}:y` }, { text: "🙏 Tidak bisa", callback_data: `s:${id}:n` },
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
  const open = slot === "siang" ? [] : p.dutiesOpen; // DL/CT: 08.00 dan 18.00 saja
  if (!unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !p.dutiesPending.length && !p.swapAsks.length && !open.length &&
    !showToday.length && !dutyToday.length) return null;

  const L: string[] = [`${slot === "pagi" ? "Selamat pagi" : slot === "siang" ? "Selamat siang" : slot === "sore" ? "Selamat sore" : "Halo"}, ${esc(m.first_name || "teman")} 👋`];
  if (showToday.length || dutyToday.length) {
    L.push("", "🙌 <b>Hari ini kita ketemu</b>");
    for (const e of showToday) L.push(`• ${esc(e.title)} — ${fmtDateTime(e.starts_at)}${whereLine(e) ? ` · ${whereLine(e)}` : ""}`);
    for (const d of dutyToday) {
      L.push(`• Tugasmu: <b>${esc(d.role)}</b>${d.partners.length ? ` bareng ${esc(d.partners.join(", "))}` : ""}`);
    }
  }
  if (open.length) {
    L.push("", "🚨 <b>Tugas yang belum ada orangnya</b>");
    for (const d of open) {
      const why = [
        d.declined.length ? `${d.declined.join(", ")} tidak bisa` : "", d.pending.length ? `${d.pending.join(", ")} belum menjawab` : "",
        d.asked.length ? `menunggu jawaban ${d.asked.join(", ")}` : "",
      ].filter(Boolean).join("; ");
      L.push(`• ${esc(d.role || "Belum ada tugas sama sekali")} — ${esc(d.event.title)}, ${fmtDateTime(d.event.starts_at)}${why ? `: ${esc(why)}` : ""}`);
    }
  }
  if (p.swapAsks.length) {
    L.push("", "🔄 <b>Kamu diminta menggantikan</b>");
    for (const w of p.swapAsks) L.push(`• ${esc(w.role)} (${esc(w.from_name)}) — ${esc(w.event.title)}, ${fmtDateTime(w.event.starts_at)}`);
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
    for (const i of p.toVerify) L.push(`• ${esc(i.debtor_name)} — ${esc(i.bill.title)} ${rupiah(i.amount)}${i.for_name ? ` (untuk ${esc(i.for_name)}, sudah nonaktif)` : ""}`);
  }

  const keyboard: unknown[][] = [
    ...p.swapAsks.slice(0, 2).map((w) => swapButtons(w.id)),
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
  // Tugas mengikuti kehadiran: tidak hadir = tugasnya kosong dan DL/CT dikabari. Hadir lagi tidak otomatis mengambil tugasnya kembali.
  const mine = await myDutiesAt(ev.id, member.id);
  const dropped = status === "tidak" ? mine.filter((d) => d.status !== "declined") : [];
  for (const d of dropped) await respondDuty(d.id, member, "declined", reason ? `tidak bisa hadir: ${reason}` : "tidak bisa hadir");
  return { ev, dropped, still_declined: status === "hadir" ? mine.filter((d) => d.status === "declined") : [] };
}
async function myDutiesAt(eventId: string, memberId: string) {
  const ds = must(await db.from("duties").select("id,role").eq("event_id", eventId)) as { id: string; role: string }[];
  const as = ds.length ? must(await db.from("duty_assignees").select("*").eq("member_id", memberId).in("duty_id", ds.map((d) => d.id))) as DutyAssignee[] : [];
  return as.map((a) => ({ id: a.duty_id, role: ds.find((d) => d.id === a.duty_id)!.role, status: a.status }));
}

export function rsvpFollowUp(r: Awaited<ReturnType<typeof setRsvp>>, status: "hadir" | "tidak") {
  const { ev, dropped, still_declined } = r, names = (l: { role: string }[]) => l.map((d) => `<b>${esc(d.role)}</b>`).join(" dan ");
  if (status === "tidak") {
    if (!dropped.length) return { text: `Oke, tercatat tidak hadir di <b>${esc(ev.title)}</b>. Sampai ketemu di lain waktu 🙏` };
    const app = openAppButton("Cari pengganti di app");
    return {
      text: `Oke, tercatat tidak hadir di <b>${esc(ev.title)}</b>. Tugasmu ${names(dropped)} ikut ditandai tidak bisa dan DL/CT sudah dikabari.\nKalau sudah tahu siapa yang bisa menggantikan, minta lewat Cari pengganti di app 🙏`,
      reply_markup: app.length ? { inline_keyboard: [app] } : undefined,
    };
  }
  const link = absenLink(ev);
  const rows = [...still_declined.map(dutyButtons), ...(link ? [[{ text: "📝 Absen di myJPCC", url: link }]] : []), ...(linkButton(ev).length ? [linkButton(ev)] : [])];
  return {
    text: `Sip, tercatat <b>hadir</b> di ${esc(ev.title)} (${fmtDateTime(ev.starts_at)}).` +
      (whereLine(ev) ? `\n${whereLine(ev)}` : "") +
      (still_declined.length ? `\n\nTugasmu ${names(still_declined)} masih tercatat tidak bisa. Kalau ternyata bisa, tekan Siap di bawah.` : "") +
      (link ? `\n\nLanjut isi absen di aplikasi myJPCC ya 👇\nKalau malah terbuka halaman depan: nyalakan In-App Browser di pengaturan Telegram, atau salin link ini (ketuk untuk menyalin) lalu buka lewat browser/app: <code>${esc(link)}</code>` : ""),
    reply_markup: rows.length ? { inline_keyboard: rows } : undefined,
  };
}

// ---------- perencanaan acara mingguan (DL/CT) ----------
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const dayName = (d: number) => HARI[((d % 7) + 7) % 7];
export const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const weekday = (ymd: string) => new Date(ymd + "T00:00:00Z").getUTCDay();
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400e3);
export const dayLabel = (ymd: string) => `${dayName(weekday(ymd))}, ${fmtDate(ymd)}`;

type WeeklyKind = "date" | "date_online" | "hangout";
const SHEET_KIND: Record<string, WeeklyKind> = { offline: "date", online: "date_online", hangout: "hangout" };
const WEEKLY_TITLE: Record<WeeklyKind, string> = { date: "DATE Mingguan", date_online: "DATE Online", hangout: "Hangout" };
const hhmm = (t: string) => t.replace(":", ".");

export async function eventsOnDay(target: string) {
  const from = new Date(`${target}T00:00:00+07:00`).toISOString();
  const to = new Date(`${target}T23:59:59+07:00`).toISOString();
  return must(await db.from("events").select("id,title,kind").eq("status", "scheduled").gte("starts_at", from).lte("starts_at", to)) as
    { id: string; title: string; kind: string }[];
}

/**
 * Tanggal acara berikutnya dan apakah DL/CT perlu diingatkan. Default: hari mingguan (Kamis). Kalau ada tanggal di sheet
 * dalam jendela pengingat (mulai Minggu sebelum Kamis), tanggal sheet itu yang dipakai. Pengingat berhenti setelah ada acara
 * di tanggal itu, minggu itu ditandai libur, atau sheet menulis Libur (tanpa pengingat apa pun).
 */
export async function planningStatus(conf: Config, today = todayWIB(), sheet: ScheduleLoad = { state: "off" }) {
  const wd = conf.weeklyDay;
  const windowDays = wd === 0 ? 7 : wd; // jarak Minggu → hari acara
  let target = addDays(today, (wd - weekday(today) + 7) % 7);
  if (sheet.state === "ok") {
    const next = sheet.rows.filter((r) => r.date >= today && dayDiff(today, r.date) <= windowDays).sort((x, y) => x.date.localeCompare(y.date))[0];
    if (next) target = next.date;
  }
  const inWindow = dayDiff(today, target) <= windowDays;
  const evs = await eventsOnDay(target);
  const skipped = conf.skipDate === target;
  const row = sheet.state === "ok" ? sheet.rows.find((r) => r.date === target) ?? null : null;
  const libur = row?.kind === "libur";
  return { target, targetLabel: dayLabel(target), inWindow, events: evs, skipped, libur, row, sheet, needed: inWindow && !evs.length && !skipped && !libur };
}

export type PlanRow = { date: string; kind: SheetRow["kind"]; raw: string; firman: string[]; makan: string[]; mine: string[] };
/**
 * Rencana ke depan langsung dari Google Sheet, untuk tanggal yang acaranya belum dibuat (tab Acara & Jadwal; hanya tampilan).
 * DL/CT melihat semua nama; anggota lain hanya jenis acara dan tugasnya sendiri.
 */
export async function sheetPlan(me: Member): Promise<{ plan: PlanRow[]; plan_error: boolean }> {
  const conf = await config(), today = todayWIB(), sheet = await loadSchedule(conf, today);
  if (sheet.state !== "ok") return { plan: [], plan_error: sheet.state === "error" && isLead(me) };
  const evs = must(await db.from("events").select("starts_at").eq("status", "scheduled").gte("starts_at", new Date(`${today}T00:00:00+07:00`).toISOString())) as { starts_at: string }[];
  const made = new Set(evs.map((e) => new Date(new Date(e.starts_at).getTime() + 7 * 3600e3).toISOString().slice(0, 10)));
  const rows = sheet.rows.filter((r) => r.date >= today && !made.has(r.date)).sort((a, b) => a.date.localeCompare(b.date));
  const members = must(await db.from("members").select("id,first_name,last_name,username,status")) as NameMember[];
  const aliases = must(await db.from("member_aliases").select("alias,member_id")) as { alias: string; member_id: string }[];
  const res = resolveNames([...new Set(rows.flatMap((r) => [...r.firman, ...r.makan]))], members, aliases);
  const has = (names: string[]) => names.some((n) => res.get(n)?.id === me.id);
  return { plan_error: false, plan: rows.map((r) => {
    const duty = r.kind === "offline" || r.kind === "online", firman = duty ? r.firman : [], makan = r.kind === "offline" ? r.makan : [];
    return { date: r.date, kind: r.kind, raw: r.kindRaw, firman: isLead(me) ? firman : [], makan: isLead(me) ? makan : [],
      mine: [has(firman) ? "Firman / Sharing" : "", has(makan) ? "Konsumsi" : ""].filter(Boolean) };
  }) };
}

export type MyUpcoming = { date: string; kind: string; roles: string[]; status: "pending" | "confirmed" | null };
/** Semua tugasku ke depan untuk beranda: acara yang sudah dibuat (dengan status) + rencana dari Google Sheet (status null). Terdekat dulu. */
export async function myUpcoming(me: Member): Promise<MyUpcoming[]> {
  const rows = await sql<{ starts_at: string; kind: string; role: string; status: "pending" | "confirmed" }[]>`
    select e.starts_at, e.kind, d.role, a.status from date.duty_assignees a join date.duties d on d.id = a.duty_id join date.events e on e.id = d.event_id
    where a.member_id = ${me.id} and a.status <> 'declined' and e.status = 'scheduled' and e.starts_at > now() order by e.starts_at`;
  const made = rows.map((r) => ({ date: new Date(new Date(r.starts_at).getTime() + 7 * 3600e3).toISOString().slice(0, 10), kind: r.kind, roles: [r.role], status: r.status }));
  const plan = (await sheetPlan(me)).plan.filter((r) => r.mine.length).map((r) => ({ date: r.date, kind: SHEET_KIND[r.kind!] as string, roles: r.mine, status: null }));
  return [...made, ...plan].sort((a, b) => a.date.localeCompare(b.date));
}

export type Suggestion = {
  kind: WeeklyKind; time: string;
  duties: { role: string; people: { raw: string; member: Member | null }[] }[];
  unknown: string[]; inactive: string[]; notes: string[];
};
/** Saran acara + tugas dari satu baris sheet; nama dicocokkan lewat alias. Kalau jenis tidak terbaca → null. */
export async function suggestionFor(conf: Config, row: SheetRow, override?: WeeklyKind): Promise<Suggestion | null> {
  const kind = override ?? (row.kind ? SHEET_KIND[row.kind] : undefined);
  if (!kind) return null;
  // Online hanya Firman (aturan DATE); kolom MAKAN diabaikan dan diberi catatan.
  const makan = kind === "date" ? row.makan : [];
  const names = kind === "hangout" ? [] : [...row.firman, ...makan];
  const members = names.length ? must(await db.from("members").select("id,first_name,last_name,username,status")) as NameMember[] : [];
  const aliases = names.length ? must(await db.from("member_aliases").select("alias,member_id")) as { alias: string; member_id: string }[] : [];
  const res = resolveNames(names, members, aliases);
  const asMember = (n: string) => (res.get(n) as Member | null) ?? null;
  const duties = kind === "hangout" ? [] : [
    { role: "Firman / Sharing", people: row.firman.map((raw) => ({ raw, member: asMember(raw) })) },
    { role: "Konsumsi", people: makan.map((raw) => ({ raw, member: asMember(raw) })) },
  ].filter((d) => d.people.length);
  const notes: string[] = [];
  if (kind === "date_online" && row.makan.length) notes.push(`Kolom MAKAN berisi ${row.makan.join(", ")}, diabaikan karena acara online hanya Firman`);
  if (kind !== "hangout") {
    if (row.firman.length !== 1) notes.push(`Firman/Sharing ${row.firman.length} orang (biasanya 1)`);
    if (kind === "date" && row.makan.length !== 1) notes.push(`Konsumsi ${row.makan.length} orang (biasanya 1)`);
  }
  // Nama yang cocok dengan anggota pending/nonaktif: bukan soal alias, tapi status keanggotaannya.
  const unresolved = [...new Set(duties.flatMap((d) => d.people.filter((x) => !x.member).map((x) => x.raw)))];
  const inactive: string[] = [], unknown: string[] = [];
  for (const raw of unresolved) {
    const key = normName(raw);
    const m = members.find((x) => x.status !== "active" && (normName(x.first_name) === key || normName(`${x.first_name}${x.last_name ?? ""}`) === key));
    if (m) inactive.push(`${raw} (${m.status === "pending" ? "belum disetujui" : "nonaktif"})`); else unknown.push(raw);
  }
  return { kind, time: kind === "date_online" ? conf.onlineTime : conf.weeklyTime, duties, notes, unknown, inactive };
}

const KIND_ICON: Record<WeeklyKind, string> = { date: "🏠", date_online: "💻", hangout: "🍽" };
const KIND_TEXT: Record<WeeklyKind, string> = { date: "DATE offline", date_online: "DATE online", hangout: "Hangout" };
const KIND_CB: Record<WeeklyKind, string> = { date: "d", date_online: "o", hangout: "h" };

export function planningMessage(conf: Config, p: Awaited<ReturnType<typeof planningStatus>>, sug: Suggestion | null = null) {
  const lines = [`🗓 <b>Acara ${esc(p.targetLabel)} belum dikonfirmasi.</b>`];
  if (p.sheet.state === "error") lines.push(`⚠️ Jadwal Google Sheet tidak bisa dibaca: ${esc(p.sheet.error)}. Pilih manual di bawah.`);
  else if (sug) {
    lines.push("Menurut jadwal di Google Sheet:",
      `${KIND_ICON[sug.kind]} <b>${KIND_TEXT[sug.kind]}</b> · ${hhmm(sug.time)}${sug.kind === "date" && conf.defaultLocation ? ` · ${esc(conf.defaultLocation)}` : ""}`);
    for (const d of sug.duties) lines.push(`• ${esc(d.role)}: ${d.people.map((x) => x.member ? esc(memberName(x.member)) : `⚠️ ${esc(x.raw)}`).join(", ")}`);
    if (sug.unknown.length) lines.push(`\n⚠️ <b>Nama tidak dikenali:</b> ${sug.unknown.map(esc).join(", ")}. Tugas untuk nama itu belum dibuat. Minta Claude menambahkan alias namanya.`);
    if (sug.inactive.length) lines.push(`⚠️ <b>Belum aktif di bot:</b> ${sug.inactive.map(esc).join(", ")}. Tugasnya belum dibuat; setujui/aktifkan dulu di tab Tim.`);
    for (const n of sug.notes) lines.push(`ℹ️ ${esc(n)}`);
  } else if (p.sheet.state === "ok") {
    lines.push(p.row ? `Jenis acara di sheet belum terbaca (${esc(p.row.kindRaw || "kosong")}). Pilih manual di bawah.` : "Tanggal ini belum ada di Google Sheet. Pilih manual di bawah.");
  } else lines.push("Pilih jenis acaranya.");
  lines.push("\nPengingat ini muncul jam 08.00 & 18.00 sampai ada DL/CT yang konfirmasi atau menandai libur.");
  const all: WeeklyKind[] = ["date", "date_online", "hangout"];
  const label = (k: WeeklyKind) => k === "date" ? `🏠 DATE offline · ${short(conf.defaultLocation || "lokasi", 18)} ${hhmm(conf.weeklyTime)}`
    : k === "date_online" ? `💻 DATE online · Discord ${hhmm(conf.onlineTime)}` : `🍽 Hangout · ${hhmm(conf.weeklyTime)}`;
  const rows = sug
    ? [[{ text: "✅ Sesuai jadwal", callback_data: `w:c:${p.target}` }],
      ...all.filter((k) => k !== sug.kind).map((k) => [{ text: `Ganti jadi ${KIND_TEXT[k]}`, callback_data: `w:${KIND_CB[k]}:${p.target}` }])]
    : all.map((k) => [{ text: label(k), callback_data: `w:${KIND_CB[k]}:${p.target}` }]);
  return {
    text: lines.join("\n"),
    reply_markup: {
      inline_keyboard: [...rows, ...[openAppButton("✏️ Atur sendiri di app")].filter((r) => r.length), [{ text: "🚫 Libur minggu ini", callback_data: `w:x:${p.target}` }]],
    },
  };
}

/**
 * Buat acara mingguan dari tombol bot. mode "sheet" = jenis dari Google Sheet; selain itu jenis dipilih DL/CT.
 * Tugas (Firman/Sharing, Konsumsi) dibuat dari sheet bila terbaca; nama tak dikenal dilewati dan dilaporkan.
 */
export async function quickCreateWeekly(conf: Config, actor: Member, target: string, mode: "sheet" | WeeklyKind) {
  if (!isLead(actor) || !isActive(actor)) throw new HttpError(403, "Khusus Date Leader dan Core Team.");
  const sheet = await loadSchedule(conf, todayWIB());
  const row = sheet.state === "ok" ? sheet.rows.find((r) => r.date === target) ?? null : null;
  let kind: WeeklyKind;
  if (mode === "sheet") {
    if (!row?.kind || row.kind === "libur") throw new HttpError(400, "Jenis acara di sheet untuk tanggal ini tidak terbaca. Pilih jenis acara manual.");
    kind = SHEET_KIND[row.kind];
  } else kind = mode;
  const starts = new Date(`${target}T${kind === "date_online" ? conf.onlineTime : conf.weeklyTime}:00+07:00`);
  if (starts.getTime() < Date.now()) throw new HttpError(400, "Waktunya sudah lewat.");
  // Cek + insert dalam satu transaksi dengan kunci per tanggal: DL & CT yang menekan bersamaan
  // tidak bisa membuat dua acara (yang kalah mendapat "Sudah ada acara").
  const ev = await sql.begin(async (tx) => {
    const ex = await sameDayEvent(tx, target);
    if (ex) throw new HttpError(400, `Sudah ada acara di tanggal itu: ${ex}`);
    const [row] = await tx`insert into date.events ${tx({
      kind, title: WEEKLY_TITLE[kind], starts_at: starts.toISOString(),
      location: kind === "date" ? conf.defaultLocation || null : null,
      online_url: kind === "date_online" ? conf.discordUrl || null : null,
      description: kind === "hangout" ? "Lokasi menyusul." : null, created_by: actor.id,
    })} returning *`;
    return row;
  }) as unknown as EventRow;
  const sent = await broadcastEvent(ev);
  const created: { role: string; names: string[]; notified: number }[] = [];
  let unknown: string[] = [];
  const sug = row ? await suggestionFor(conf, row, kind) : null;
  if (sug) {
    unknown = [...sug.unknown, ...sug.inactive];
    for (const d of sug.duties) {
      const people = d.people.filter((x) => x.member);
      if (!people.length) continue;
      const duty = must(await db.from("duties").insert({ event_id: ev.id, role: d.role, created_by: actor.id }).select("*").single()) as Duty;
      must(await db.from("duty_assignees").insert(people.map((x) => ({ duty_id: duty.id, member_id: x.member!.id }))));
      const notified = await notifyDutyAssigned(duty, ev, people.map((x) => x.member!.id));
      created.push({ role: d.role, names: people.map((x) => memberName(x.member)), notified });
    }
  }
  return { ev, sent, duties: created, unknown, sheetError: sheet.state === "error" ? sheet.error : null };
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

/** Ada acara lain di hari yang sama? Dipanggil di dalam transaksi dengan kunci per tanggal (sama dengan tombol bot). */
// deno-lint-ignore no-explicit-any
export async function sameDayEvent(tx: any, day: string, exceptId: string | null = null): Promise<string | null> {
  await tx`select pg_advisory_xact_lock(hashtext(${"date-weekly:" + day}))`;
  const from = new Date(`${day}T00:00:00+07:00`).toISOString(), to = new Date(`${day}T23:59:59+07:00`).toISOString();
  const ex = await tx`select title from date.events where status = 'scheduled' and starts_at between ${from} and ${to}
    and (${exceptId}::uuid is null or id <> ${exceptId}::uuid) limit 1`;
  return ex.length ? ex[0].title : null;
}

/**
 * Tanggal/jam acara berubah: jawaban lama tidak berlaku lagi. Kehadiran dikosongkan, tugas yang sudah "Siap" diminta konfirmasi
 * ulang, dan semua anggota dikabari (yang mematikan pengingat tetap dikabari kalau sudah menjawab Hadir atau bertugas).
 */
export async function rescheduleEvent(ev: EventRow, before: string) {
  const rs = must(await db.from("rsvps").select("member_id,status").eq("event_id", ev.id)) as { member_id: string; status: string }[];
  const duties = must(await db.from("duties").select("*").eq("event_id", ev.id)) as Duty[];
  const as = duties.length ? must(await db.from("duty_assignees").select("*").in("duty_id", duties.map((d) => d.id)).neq("status", "declined")) as DutyAssignee[] : [];
  must(await db.from("rsvps").delete().eq("event_id", ev.id));
  if (as.length) must(await db.from("duty_assignees").update({ status: "pending", responded_at: null }).in("duty_id", duties.map((d) => d.id)).eq("status", "confirmed"));
  const involved = new Set([...rs.filter((r) => r.status === "hadir").map((r) => r.member_id), ...as.map((a) => a.member_id)]);
  const app = openAppButton("Lihat di app"), lb = linkButton(ev);
  let sent = 0;
  for (const m of await activeMembers()) {
    if (!m.notify_enabled && !involved.has(m.id)) continue;
    const mine = duties.filter((d) => as.some((a) => a.duty_id === d.id && a.member_id === m.id));
    const r = await sendTo(m, [
      `🔁 <b>Jadwal berubah: ${esc(ev.title)}</b>`,
      `Dari: ${fmtDateTime(before)}`,
      `Jadi: <b>${fmtDateTime(ev.starts_at)}</b>`,
      whereLine(ev),
      mine.length ? `🧩 Tugasmu ikut pindah: ${mine.map((d) => `<b>${esc(d.role)}</b>`).join(", ")}` : "",
      `\n${rs.some((x) => x.member_id === m.id) ? "Jawabanmu yang lama dikosongkan. " : ""}${mine.length ? "Masih bisa hadir dan bertugas?" : "Kamu bisa hadir?"}`,
    ].filter(Boolean).join("\n"), { inline_keyboard: [rsvpButtons(ev), ...mine.map(dutyButtons), ...(lb.length ? [lb] : []), ...(app.length ? [app] : [])] });
    if (r.ok) sent++;
  }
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

// ---------- pengganti tugas ----------
export type DutySwap = { id: string; duty_id: string; from_member: string; to_member: string; requested_by: string; status: "pending" | "accepted" | "declined" | "cancelled"; created_at: string };
const eventOver = (e: EventRow) => new Date(e.starts_at).getTime() + 6 * 3600e3 < Date.now();

/** Siapa saja yang boleh dipilih sebagai pengganti: anggota aktif yang belum bertugas di tugas ini. */
export async function swapOptions(me: Member, dutyId: string) {
  const { assignees } = await dutyAccess(dutyId, me);
  const members = must(await db.from("members").select("*").eq("status", "active").order("first_name")) as Member[];
  const taken = new Set(assignees.map((a) => a.member_id));
  return {
    assignees: members.filter((m) => taken.has(m.id)).map((m) => ({ id: m.id, name: memberName(m), me: m.id === me.id })),
    candidates: members.filter((m) => !taken.has(m.id)).map((m) => ({ id: m.id, name: memberName(m) })),
  };
}

/**
 * Minta satu orang menggantikan tugas. Pemilik tugas memintanya untuk dirinya sendiri; DL/CT bisa untuk siapa pun yang bertugas.
 * Tugas baru pindah setelah si pengganti menekan "Saya ambil"; hanya si pengganti yang dikirimi pesan.
 */
export async function requestSwap(me: Member, dutyId: string, toId: string, fromId?: string | null) {
  const { duty, event, assignees } = await dutyAccess(dutyId, me);
  const lead = isLead(me);
  let from = fromId || (assignees.some((a) => a.member_id === me.id) ? me.id : assignees.length === 1 ? assignees[0].member_id : "");
  if (!from) throw new HttpError(400, "Pilih dulu siapa yang digantikan.");
  if (!assignees.some((a) => a.member_id === from)) throw new HttpError(400, "Orang itu tidak bertugas di jadwal ini.");
  if (from !== me.id && !lead) throw new HttpError(403, "Kamu hanya bisa mencari pengganti untuk tugasmu sendiri.");
  if (event.status === "cancelled") throw new HttpError(400, "Acara ini dibatalkan.");
  if (eventOver(event)) throw new HttpError(400, "Acara sudah lewat.");
  if (toId === from) throw new HttpError(400, "Pilih orang lain sebagai pengganti.");
  if (assignees.some((a) => a.member_id === toId)) throw new HttpError(400, "Orang itu sudah bertugas di jadwal ini.");
  const people = must(await db.from("members").select("*").in("id", [from, toId, me.id])) as Member[];
  const to = people.find((m) => m.id === toId);
  const fromM = people.find((m) => m.id === from)!;
  if (!to || !isActive(to)) throw new HttpError(400, "Pengganti harus anggota aktif.");
  await db.from("duty_swaps").update({ status: "cancelled", responded_at: new Date().toISOString() }).eq("duty_id", dutyId).eq("from_member", from).eq("status", "pending");
  const sw = must(await db.from("duty_swaps").insert({ duty_id: dutyId, from_member: from, to_member: toId, requested_by: me.id }).select("*").single()) as DutySwap;
  const partners = (must(await db.from("members").select("*").in("id", assignees.map((a) => a.member_id))) as Member[]).filter((m) => m.id !== from).map(memberName);
  const r = await sendTo(to, [
    `🔄 <b>Permintaan menggantikan tugas</b>`,
    me.id === from ? `${esc(memberName(me))} minta tolong kamu menggantikan tugasnya.` : `${esc(memberName(me))} (DL/CT) meminta kamu menggantikan <b>${esc(memberName(fromM))}</b>.`,
    `\n📌 Tugas: <b>${esc(duty.role)}</b>`,
    `📅 Acara: ${esc(event.title)} — ${fmtDateTime(event.starts_at)}`,
    whereLine(event),
    `🔁 Menggantikan: ${esc(memberName(fromM))}`,
    partners.length ? `👥 Bareng: ${esc(partners.join(", "))}` : "",
    duty.notes ? `\n${esc(duty.notes)}` : "",
    `\nBisa menggantikan? Tugasnya baru pindah ke kamu setelah kamu menekan "Saya ambil".`,
  ].filter(Boolean).join("\n"), { inline_keyboard: [swapButtons(sw.id), openAppButton("Buka app")].filter((x) => x.length) });
  if (!r.ok) {
    await db.from("duty_swaps").update({ status: "cancelled", responded_at: new Date().toISOString() }).eq("id", sw.id);
    throw new HttpError(400, `${memberName(to)} belum mengaktifkan bot, jadi permintaan tidak terkirim. Minta dia membuka bot DATE-ssistant dulu.`);
  }
  return { swap: sw, to: memberName(to), from: memberName(fromM) };
}

/** Jawaban si pengganti. Tombol yang ditekan dua kali tidak memindahkan tugas dua kali. */
export async function respondSwap(swapId: string, me: Member, accept: boolean) {
  const sw = must(await db.from("duty_swaps").select("*").eq("id", swapId).maybeSingle()) as DutySwap | null;
  if (!sw) throw new HttpError(404, "Permintaan tidak ditemukan.");
  if (sw.to_member !== me.id) throw new HttpError(403, "Permintaan ini bukan untukmu.");
  if (sw.status !== "pending") return { swap: sw, changed: false as const };
  const { duty, event, assignees } = await loadDuty(sw.duty_id);
  const close = (status: "cancelled" | "accepted" | "declined") =>
    db.from("duty_swaps").update({ status, responded_at: new Date().toISOString() }).eq("id", sw.id).eq("status", "pending").select("id");
  if (eventOver(event) || event.status === "cancelled") { await close("cancelled"); throw new HttpError(400, "Acara sudah lewat atau dibatalkan, permintaan ini tidak berlaku lagi."); }
  if (!assignees.some((a) => a.member_id === sw.from_member) || assignees.some((a) => a.member_id === me.id)) {
    await close("cancelled");
    throw new HttpError(400, "Permintaan ini sudah tidak berlaku (tugasnya sudah berubah).");
  }
  const upd = await close(accept ? "accepted" : "declined");
  if (!(upd.data as unknown[] | null)?.length) return { swap: sw, changed: false as const };
  const people = must(await db.from("members").select("*").in("id", [sw.from_member, sw.requested_by])) as Member[];
  const fromM = people.find((m) => m.id === sw.from_member)!;
  const reqM = people.find((m) => m.id === sw.requested_by)!;
  const what = `<b>${esc(duty.role)}</b> di ${esc(event.title)} (${fmtDateTime(event.starts_at)})`;
  if (accept) {
    must(await db.from("duty_assignees").delete().eq("duty_id", duty.id).eq("member_id", sw.from_member));
    must(await db.from("duty_assignees").insert({ duty_id: duty.id, member_id: me.id, status: "confirmed", responded_at: new Date().toISOString() }));
    const told = new Set<string>([me.id]);
    const tell = async (m: Member, text: string) => { if (told.has(m.id)) return; told.add(m.id); await sendTo(m, text); };
    await tell(fromM, `✅ ${esc(memberName(me))} menggantikan tugasmu: ${what}. Terima kasih sudah mencarikan pengganti!`);
    await tell(reqM, `✅ ${esc(memberName(me))} menerima menggantikan ${esc(memberName(fromM))}: ${what}.`);
    for (const l of await activeLeads()) await tell(l, `ℹ️ ${esc(memberName(me))} menggantikan ${esc(memberName(fromM))}: ${what}.`);
  } else {
    await sendTo(reqM, `ℹ️ ${esc(memberName(me))} tidak bisa menggantikan ${esc(memberName(fromM))}: ${what}.\nPilih orang lain lewat tab Jadwal → Cari pengganti.`,
      { inline_keyboard: [openAppButton("Buka app")].filter((x) => x.length) });
  }
  return { swap: { ...sw, status: accept ? "accepted" : "declined" } as DutySwap, changed: true as const, duty, event, fromName: memberName(fromM), toName: memberName(me) };
}

/** Batalkan permintaan yang masih menunggu (peminta atau DL/CT). */
export async function cancelSwap(me: Member, swapId: string) {
  const sw = must(await db.from("duty_swaps").select("*").eq("id", swapId).maybeSingle()) as DutySwap | null;
  if (!sw) throw new HttpError(404, "Permintaan tidak ditemukan.");
  if (sw.requested_by !== me.id && sw.from_member !== me.id && !isLead(me)) throw new HttpError(403, "Bukan permintaanmu.");
  if (sw.status !== "pending") return { changed: false };
  const upd = await db.from("duty_swaps").update({ status: "cancelled", responded_at: new Date().toISOString() }).eq("id", sw.id).eq("status", "pending").select("id");
  if (!(upd.data as unknown[] | null)?.length) return { changed: false };
  const { duty, event } = await loadDuty(sw.duty_id);
  const to = must(await db.from("members").select("*").eq("id", sw.to_member).single()) as Member;
  await sendTo(to, `ℹ️ Permintaan menggantikan <b>${esc(duty.role)}</b> di ${esc(event.title)} dibatalkan. Tidak perlu ditanggapi.`);
  return { changed: true };
}

// ---------- pembayaran ----------
/** Tanggal pengingat uang (WIB): tanggal 25 dan tanggal 1. */
export const isMoneyDay = (day = todayWIB()) => day.endsWith("-25") || day.endsWith("-01");

/** Penerima dana yang memutuskan. Kalau dia sudah nonaktif, Date Leader yang memutuskan, kecuali untuk transfernya sendiri. */
export async function canSettle(actor: Member, creditorId: string, debtorId: string) {
  if (creditorId === actor.id) return true;
  if (actor.role !== "dl" || debtorId === actor.id) return false;
  const cr = must(await db.from("members").select("status").eq("id", creditorId).maybeSingle()) as Pick<Member, "status"> | null;
  return !isActive(cr);
}

/** Approve / tolak satu pembayaran (bisa mencakup beberapa hutang). Hanya penalang (penerima dana), lihat canSettle. */
export async function decidePayment(paymentId: string, actor: Member, accept: boolean) {
  const pay = must(await db.from("payments").select("*").eq("id", paymentId).maybeSingle()) as Payment | null;
  if (!pay) throw new HttpError(404, "Pembayaran tidak ditemukan.");
  if (!(await canSettle(actor, pay.creditor_id, pay.debtor_id))) throw new HttpError(403, "Hanya penalang (penerima transfer) yang bisa approve.");
  const items = must(await db.from("bill_items").select("*").eq("payment_id", pay.id)) as BillItem[];
  // Satu transaksi dan hanya keputusan pertama yang berlaku: approve dan tolak yang ditekan bersamaan tidak bisa tercampur.
  const billIds = [...new Set(items.map((i) => i.bill_id))], now = new Date().toISOString();
  const won = await sql.begin(async (tx) => {
    const u = await tx`update date.payments set status = ${accept ? "approved" : "rejected"}, decided_at = ${now}, decided_by = ${actor.id}
      where id = ${pay.id} and status = 'submitted' returning id`;
    if (!u.length) return false;
    if (accept) {
      // Kunci tagihannya dulu, supaya dua pembayaran terakhir yang di-approve bersamaan tetap menutup tagihan.
      await tx`select id from date.bills where id = any(${billIds}) order by id for update`;
      await tx`update date.bill_items set status = 'paid', paid_at = ${now}, confirmed_by = ${actor.id} where payment_id = ${pay.id}`;
      await tx`update date.bills b set closed = true where b.id = any(${billIds})
        and not exists (select 1 from date.bill_items i where i.bill_id = b.id and i.status <> 'paid')`;
    } else {
      await tx`update date.bill_items set status = 'unpaid', payment_id = null, submitted_at = null where payment_id = ${pay.id}`;
    }
    return true;
  });
  if (!won) return { payment: must(await db.from("payments").select("*").eq("id", pay.id).single()) as Payment, changed: false };
  const bills = items.length ? must(await db.from("bills").select("id,title").in("id", items.map((i) => i.bill_id))) as { id: string; title: string }[] : [];
  const what = bills.map((b) => esc(b.title)).join(", ");
  const debtor = must(await db.from("members").select("*").eq("id", pay.debtor_id).single()) as Member;
  await sendTo(debtor, accept
    ? `✅ Transfer <b>${rupiah(pay.amount)}</b> (${what}) sudah di-approve ${esc(memberName(actor))}. Hutangnya selesai, terima kasih!`
    : `ℹ️ Transfer <b>${rupiah(pay.amount)}</b> (${what}) belum bisa di-approve ${esc(memberName(actor))}. Hutangnya kembali terbuka; cek lagi lalu upload ulang ya.`,
    { inline_keyboard: [openAppButton()].filter((r) => r.length) });
  return { payment: { ...pay, status: accept ? "approved" : "rejected" }, changed: true };
}
