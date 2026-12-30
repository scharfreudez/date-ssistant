// API untuk Mini App. Setiap request membawa header x-telegram-init-data yang divalidasi.
// Aturan visibilitas: DL & CT melihat semuanya; DM & Probation hanya melihat data miliknya sendiri.
import { BUCKET, config, invalidateConfig, sql, storage } from "./db.ts";
import {
  activeLeads, activeMembers, approveMember, bankLine, broadcastEvent, buildReminder, cancelSwap, canSettle, decidePayment, db, loadRuntime, dutyAccess, HttpError, isActive, isLead,
  memberName, must, myUpcoming, notifyDutyAssigned, planningStatus, rsvpButtons,
  pendingFor, requestSwap, rescheduleEvent, respondDuty, respondSwap, sameDayEvent, sheetPlan, ROLE_LABEL, sendTo, setRsvp, snapshot, swapOptions, THEMES, todayWIB, upsertMember, wibDay,
  type DutySwap,
  type Bill, type BillItem, type Duty, type DutyAssignee, type EventRow, type Member, type Payment, type Role,
} from "./core.ts";
import { BillError, computeBill, type Line } from "./billing.ts";
import { kasHandlers, kasHolder } from "./kas.ts";
import { birthdayHandlers, birthdaysSoon } from "./birthday.ts";
import { avatarHandlers, peopleAvatars } from "./avatar.ts";
import { invalidateSchedule, loadSchedule } from "./schedule.ts";
import { esc, fmtDate, fmtDateTime, isHttpUrl, openAppButton, rupiah, RUNTIME, tgPhoto, validateInitData } from "./telegram.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "content-type": "application/json" } });

// deno-lint-ignore no-explicit-any
type Body = any;
type Handler = (me: Member, body: Body) => Promise<unknown>;

const CATEGORIES = ["karier", "keuangan", "kesehatan", "pengembangan", "relasi", "gaya_hidup"];
const ROLES: Role[] = ["dl", "ct", "dm", "probation"];
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optStr = (v: unknown, max = 2000) => str(v, max) || null;
const requireLead = (me: Member) => { if (!isLead(me)) throw new HttpError(403, "Khusus Date Leader dan Core Team."); };
const fullMember = (m: Member) => ({
  id: m.id, name: memberName(m), username: m.username, role: m.role, role_label: ROLE_LABEL[m.role],
  bot_started: m.bot_started, notify_enabled: m.notify_enabled, telegram_id: m.telegram_id, status: m.status,
});
/** Anggota aktif saja (pendaftar & nonaktif tidak ikut di daftar, hitungan RSVP, atau pilihan tugas). */
const allMembers = activeMembers;
const everyone = async () => must(await db.from("members").select("*").order("first_name")) as Member[];

/** Yang masih terbuka atas nama satu anggota: tugas mendatang, hutang, piutang, klaim. */
async function obligations(id: string) {
  const now = new Date().toISOString();
  const [das, debts, credit, claims] = (await Promise.all([
    db.from("duty_assignees").select("*").eq("member_id", id).neq("status", "declined"),
    db.from("bill_items").select("amount,status").eq("debtor_id", id).neq("status", "paid"),
    db.from("bills").select("id").eq("creditor_id", id).eq("closed", false),
    db.from("claims").select("title,amount,status").eq("claimant_id", id).in("status", ["review", "submitted", "needs_fix", "paid", "not_received"]),
  ])).map(must) as [DutyAssignee[], { amount: number; status: string }[], { id: string }[], { title: string; amount: number; status: string }[]];
  const ds = das.length ? must(await db.from("duties").select("*").in("id", das.map((d) => d.duty_id))) as Duty[] : [];
  const evs = ds.length ? must(await db.from("events").select("*").in("id", ds.map((d) => d.event_id)).eq("status", "scheduled").gte("starts_at", now).order("starts_at")) as EventRow[] : [];
  const owed = credit.length ? must(await db.from("bill_items").select("amount,status").in("bill_id", credit.map((c) => c.id)).neq("status", "paid")) as { amount: number; status: string }[] : [];
  const sum = (l: { amount: number }[]) => l.reduce((a, i) => a + Number(i.amount), 0);
  return {
    duties: evs.flatMap((e) => ds.filter((d) => d.event_id === e.id).map((d) => ({ id: d.id, role: d.role, event: e.title, starts_at: e.starts_at }))),
    owes: { count: debts.length, total: sum(debts) },
    owed: { count: owed.length, total: sum(owed), to_approve: owed.filter((i) => i.status === "submitted").length },
    claims: { count: claims.length, total: sum(claims) },
  };
}

/** Anggota dinonaktifkan: tugas mendatangnya jadi kosong, permintaan pengganti yang melibatkannya ditutup, DL/CT dan peminta dikabari. */
async function releaseDuties(actor: Member, target: Member) {
  const now = new Date().toISOString(), { duties } = await obligations(target.id);
  if (duties.length) {
    must(await db.from("duty_assignees").update({ status: "declined", reason: "sudah nonaktif", responded_at: now }).eq("member_id", target.id).in("duty_id", duties.map((d) => d.id)));
  }
  const asks = (must(await db.from("duty_swaps").select("*").eq("status", "pending")) as DutySwap[]).filter((w) => w.to_member === target.id || w.from_member === target.id);
  if (asks.length) must(await db.from("duty_swaps").update({ status: "cancelled", responded_at: now }).in("id", asks.map((a) => a.id)).eq("status", "pending"));
  const list = duties.map((d) => `• ${esc(d.role)} — ${esc(d.event)}, ${fmtDateTime(d.starts_at)}`).join("\n");
  if (duties.length) {
    for (const l of await activeLeads()) await sendTo(l, `⚠️ ${esc(memberName(target))} dinonaktifkan oleh ${esc(memberName(actor))}. Tugas ini sekarang kosong:\n${list}\nCari pengganti di tab Jadwal.`);
  }
  const others = [...new Set(asks.filter((a) => a.to_member === target.id).map((a) => a.requested_by))].filter((x) => x !== target.id);
  if (others.length) {
    for (const m of must(await db.from("members").select("*").in("id", others)) as Member[]) await sendTo(m, `ℹ️ Permintaan pengganti ke ${esc(memberName(target))} dibatalkan karena dia sudah tidak aktif. Pilih orang lain lewat Cari pengganti.`);
  }
}

const KINDS = ["date", "date_online", "hangout", "other"];

/** Validasi form acara. DATE offline tanpa lokasi → lokasi default; DATE online tanpa link → link Discord default. */
async function parseEventInput(b: Body, before: string | null = null) {
  const conf = await config();
  const kind = KINDS.includes(b.kind) ? b.kind : "date";
  const title = str(b.title, 120);
  const starts = new Date(str(b.starts_at, 40));
  if (!title) throw new HttpError(400, "Judul acara wajib diisi.");
  if (isNaN(starts.getTime())) throw new HttpError(400, "Tanggal atau jam acara belum valid.");
  // Acara lama tetap boleh diperbaiki judul/keterangannya; yang ditolak hanya memindahkan atau membuat acara di waktu lampau.
  const moved = !before || new Date(before).getTime() !== starts.getTime();
  if (moved && starts.getTime() < Date.now()) throw new HttpError(400, "Tanggal dan jamnya sudah lewat. Cek lagi tanggalnya.");
  const absen = optStr(b.absen_url, 500);
  if (absen && !isHttpUrl(absen)) throw new HttpError(400, "Link absen harus diawali https://");
  let location = optStr(b.location, 200);
  let online = optStr(b.online_url, 500);
  if (kind === "date") { location ||= conf.defaultLocation || null; online = null; }
  if (kind === "date_online") { online ||= conf.discordUrl || null; location = null; }
  if (kind === "hangout") { online = null; if (!location) throw new HttpError(400, "Lokasi hangout wajib diisi."); }
  if (online && !isHttpUrl(online)) throw new HttpError(400, "Link online harus diawali https://");
  return {
    kind, title, starts_at: starts.toISOString(), location, online_url: online,
    description: optStr(b.description, 1000), absen_url: absen,
  };
}

export const handlers: Record<string, Handler> = {
  // ---------- beranda / profil ----------
  async home(me) {
    const s = await snapshot();
    const p = pendingFor(s, me.id);
    const pendingMembers = isLead(me)
      ? (must(await db.from("members").select("id").eq("status", "pending")) as unknown[]).length
      : 0;
    const conf = await config();
    const plan = isLead(me) ? await planningStatus(conf, todayWIB(), await loadSchedule(conf, todayWIB())) : null;
    return {
      config: {
        myjpcc_url: RUNTIME.myjpccUrl, weekly_day: conf.weeklyDay, weekly_time: conf.weeklyTime, online_time: conf.onlineTime,
        default_location: conf.defaultLocation, discord_url: conf.discordUrl,
        schedule_sheet_url: isLead(me) ? conf.scheduleSheetUrl : "",
      },
      lead: isLead(me) ? {
        pending_members: pendingMembers,
        // Siapa yang sudah/belum menjawab kehadiran, untuk acara terdekat. Nama hanya untuk DL/CT.
        attendance: s.events.filter((e) => new Date(e.starts_at).getTime() > Date.now() - 4 * 3600e3).map((e) => {
          const rs = s.rsvps.filter((r) => r.event_id === e.id), of = (st: string) => rs.filter((r) => r.status === st).map((r) => ({ name: memberName(s.memberById.get(r.member_id)), reason: r.reason }));
          return { id: e.id, title: e.title, starts_at: e.starts_at, hadir: of("hadir"), tidak: of("tidak"), belum: s.members.filter((m) => !rs.some((r) => r.member_id === m.id)).map((m) => ({ name: memberName(m) })) };
        }),
        plan: plan && plan.needed ? { target: plan.target, label: plan.targetLabel } : null,
        open_duties: p.dutiesOpen.map((d) => ({ role: d.role, event: { id: d.event.id, title: d.event.title, starts_at: d.event.starts_at }, declined: d.declined, pending: d.pending, asked: d.asked })),
      } : null,
      birthdays: await birthdaysSoon(me),
      people: await peopleAvatars(s.members),
      my_duties: await myUpcoming(me),
      me: {
        ...fullMember(me), bank_info: me.bank_info, theme: me.theme, is_lead: isLead(me), bank: bankLine(me),
        full_name: me.full_name, phone: me.phone, bank_name: me.bank_name, bank_account: me.bank_account, bank_holder: me.bank_holder, ewallet: me.ewallet,
        avatar: me.avatar?.startsWith("photo:") ? "photo" : me.avatar ?? null, tg_photo: me.photo_url,
      },
      pending: {
        outstanding: p.outstanding.map((i) => ({
          id: i.id, amount: i.amount, status: i.status, title: i.bill.title, kind: i.bill.kind,
          due_date: i.bill.due_date, creditor_name: i.creditor_name, bank: i.bank,
        })),
        outstandingUnpaidTotal: p.outstandingUnpaidTotal,
        unconfirmed: p.unconfirmed,
        todayHadir: p.todayHadir,
        dutiesPending: p.dutiesPending.map((d) => ({ id: d.id, role: d.role, event: d.event, partners: d.partners })),
        dutiesToday: p.dutiesToday.map((d) => ({ id: d.id, role: d.role, event: d.event, partners: d.partners })),
        toVerify: p.toVerify.map((i) => ({ id: i.id, amount: i.amount, title: i.bill.title, debtor_name: i.debtor_name, for_name: i.for_name })),
        swapAsks: p.swapAsks.map((w) => ({ id: w.id, role: w.role, notes: w.notes, from_name: w.from_name, event: { id: w.event.id, title: w.event.title, starts_at: w.event.starts_at } })),
      },
    };
  },

  /** Daftar nama untuk memilih anggota (patungan). DM hanya dapat nama; DL/CT dapat detail. */
  async "members.list"(me) {
    if (isLead(me)) return (await everyone()).map(fullMember);
    return (await allMembers()).map((m) => ({ id: m.id, name: memberName(m) }));
  },

  async "members.approve"(me, b) {
    const r = await approveMember(me, str(b.id, 64), b.accept !== false);
    return { ok: true, changed: r.changed };
  },

  /** Nonaktifkan / aktifkan lagi. Riwayat (RSVP, tagihan, tugas) tetap tersimpan. */
  async "members.set_status"(me, b) {
    requireLead(me);
    const status = b.status === "active" ? "active" : "inactive";
    const target = must(await db.from("members").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Member | null;
    if (!target) throw new HttpError(404, "Anggota tidak ditemukan.");
    if (target.id === me.id) throw new HttpError(400, "Tidak bisa menonaktifkan diri sendiri.");
    if (me.role === "ct" && isLead(target)) throw new HttpError(403, "Core Team hanya bisa mengatur DM dan Probation.");
    if (status === "inactive" && target.role === "dl") {
      const dls = (await activeLeads()).filter((m) => m.role === "dl");
      if (dls.length <= 1) throw new HttpError(400, "Harus ada minimal satu Date Leader aktif.");
    }
    must(await db.from("members").update({ status }).eq("id", target.id));
    if (status === "inactive") await releaseDuties(me, target);
    return { ok: true };
  },

  /** Tanggungan yang masih terbuka, ditampilkan sebelum menonaktifkan. */
  async "members.obligations"(me, b) {
    requireLead(me);
    return await obligations(str(b.id, 64));
  },

  /** Ringkasan satu anggota untuk DL/CT: outstanding, tugas, kehadiran. */
  async "members.detail"(me, b) {
    requireLead(me);
    const id = str(b.id, 64);
    const m = must(await db.from("members").select("*").eq("id", id).maybeSingle()) as Member | null;
    if (!m) throw new HttpError(404, "Anggota tidak ditemukan.");
    const items = must(await db.from("bill_items").select("*").eq("debtor_id", id).neq("status", "paid")) as BillItem[];
    const bills = items.length ? must(await db.from("bills").select("*").in("id", items.map((i) => i.bill_id))) as Bill[] : [];
    const past = must(await db.from("events").select("*").eq("status", "scheduled").lte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: false }).limit(8)) as EventRow[];
    const rs = past.length ? must(await db.from("rsvps").select("event_id,status").eq("member_id", id).in("event_id", past.map((e) => e.id))) as
      { event_id: string; status: string }[] : [];
    const das = must(await db.from("duty_assignees").select("*").eq("member_id", id)) as DutyAssignee[];
    const duties = das.length ? must(await db.from("duties").select("*").in("id", das.map((d) => d.duty_id))) as Duty[] : [];
    const dEvents = duties.length ? must(await db.from("events").select("*").in("id", duties.map((d) => d.event_id)).gte("starts_at", new Date().toISOString())) as EventRow[] : [];
    return {
      member: { ...fullMember(m), bank_info: m.bank_info, bank: bankLine(m), full_name: m.full_name, phone: m.phone, created_at: (m as unknown as { created_at: string }).created_at },
      outstanding: items.map((i) => ({ id: i.id, amount: i.amount, status: i.status, title: bills.find((x) => x.id === i.bill_id)?.title ?? "-" })),
      attendance: past.map((e) => ({ title: e.title, starts_at: e.starts_at, status: rs.find((r) => r.event_id === e.id)?.status ?? null })),
      duties: dEvents.map((e) => {
        const d = duties.find((x) => x.event_id === e.id)!;
        return { role: d.role, event: e.title, starts_at: e.starts_at, status: das.find((a) => a.duty_id === d.id)?.status };
      }),
    };
  },

  async "members.set_role"(me, b) {
    requireLead(me);
    const role = b.role as Role;
    if (!ROLES.includes(role)) throw new HttpError(400, "Peran tidak dikenal.");
    const target = must(await db.from("members").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Member | null;
    if (!target) throw new HttpError(404, "Anggota tidak ditemukan.");
    if (target.id === me.id) throw new HttpError(400, "Peranmu sendiri diubah oleh Date Leader lain.");
    if (me.role === "ct" && (isLead(target) || isLead({ role }))) {
      throw new HttpError(403, "Core Team hanya bisa mengatur DM dan Probation. Minta Date Leader untuk peran DL/CT.");
    }
    if (target.role === "dl" && role !== "dl") {
      const dls = must(await db.from("members").select("id").eq("role", "dl")) as unknown[];
      if (dls.length <= 1) throw new HttpError(400, "Harus ada minimal satu Date Leader.");
    }
    must(await db.from("members").update({ role }).eq("id", target.id));
    if (target.role === "probation" && role !== "probation") {
      await sendTo(target, `🎉 Selamat! Status kamu sekarang <b>${ROLE_LABEL[role]}</b> di DATE.`);
    }
    return { ok: true };
  },

  async "profile.update"(me, b) {
    const patch: Record<string, unknown> = {};
    if ("bank_info" in b) patch.bank_info = optStr(b.bank_info, 300);
    // data diri & rekening
    for (const [k, max] of [["full_name", 120], ["bank_name", 60], ["bank_holder", 120], ["ewallet", 120]] as const) {
      if (k in b) patch[k] = optStr(b[k], max);
    }
    if ("phone" in b) {
      const v = optStr(b.phone, 30);
      if (v && !/^\+?[0-9 ()-]{8,20}$/.test(v)) throw new HttpError(400, "Nomor HP/WA tidak valid.");
      patch.phone = v;
    }
    if ("bank_account" in b) {
      const v = optStr(b.bank_account, 40);
      if (v && !/^[0-9 .-]{5,30}$/.test(v)) throw new HttpError(400, "Nomor rekening hanya boleh angka (spasi/strip boleh).");
      patch.bank_account = v;
    }
    if ("notify_enabled" in b) patch.notify_enabled = !!b.notify_enabled;
    if ("theme" in b) patch.theme = THEMES.includes(b.theme) ? b.theme : "professional";
    must(await db.from("members").update(patch).eq("id", me.id));
    return { ok: true };
  },

  /** Pengaturan acara mingguan & link (DL/CT). */
  async "settings.update"(me, b) {
    requireLead(me);
    const rows: Record<string, string> = {};
    if ("weekly_day" in b) {
      const d = Number(b.weekly_day);
      if (!Number.isInteger(d) || d < 0 || d > 6) throw new HttpError(400, "Hari tidak valid.");
      rows.weekly_day = String(d);
    }
    if ("weekly_time" in b) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(str(b.weekly_time, 5))) throw new HttpError(400, "Jam tidak valid (format 19:30).");
      rows.weekly_time = str(b.weekly_time, 5);
    }
    if ("online_time" in b) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(str(b.online_time, 5))) throw new HttpError(400, "Jam tidak valid (format 19:30).");
      rows.online_time = str(b.online_time, 5);
    }
    if ("schedule_sheet_url" in b) {
      const v = str(b.schedule_sheet_url, 500);
      if (v && !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+/.test(v)) throw new HttpError(400, "Link harus link Google Sheet (docs.google.com/spreadsheets/d/…).");
      rows.schedule_sheet_url = v;
      invalidateSchedule();
    }
    if ("default_location" in b) rows.default_location = str(b.default_location, 200);
    for (const k of ["discord_url", "myjpcc_url"]) {
      if (k in b) {
        const v = str(b[k], 500);
        if (v && !isHttpUrl(v)) throw new HttpError(400, "Link harus diawali https://");
        rows[k] = v;
      }
    }
    for (const [key, value] of Object.entries(rows)) {
      must(await db.from("settings").upsert({ key, value }, { onConflict: "key" }));
    }
    invalidateConfig();
    await loadRuntime();
    return { ok: true };
  },

  /** Tandai acara mingguan berikutnya libur (pengingat perencanaan berhenti). */
  async "plan.skip"(me, b) {
    requireLead(me);
    const target = str(b.target, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) throw new HttpError(400, "Tanggal tidak valid.");
    must(await db.from("settings").upsert({ key: "skip_date", value: target }, { onConflict: "key" }));
    invalidateConfig();
    return { ok: true };
  },

  /** DL/CT: kirim pengingat sekarang ke semua anggota yang punya hal untuk ditindaklanjuti (di luar jadwal rutin). */
  async "reminders.send"(me, b) {
    requireLead(me);
    const COOLDOWN_MIN = 5; // cegah tekan berulang yang membanjiri anggota
    const last = must(await db.from("settings").select("value").eq("key", "last_manual_reminder").maybeSingle()) as { value: string } | null;
    const wait = last ? COOLDOWN_MIN * 60e3 - (Date.now() - Number(last.value)) : 0;
    if (wait > 0) throw new HttpError(429, `Pengingat baru saja dikirim. Tunggu ${Math.ceil(wait / 60e3)} menit lagi.`);
    must(await db.from("settings").upsert({ key: "last_manual_reminder", value: String(Date.now()) }, { onConflict: "key" }));
    const money = b.money === true;
    const s = await snapshot();
    const out = { sent: 0, nothing_pending: 0, failed: 0, muted: 0 };
    for (const m of s.members) {
      if (!m.notify_enabled) { out.muted++; continue; }
      const msg = buildReminder(m, pendingFor(s, m.id), "manual", money);
      if (!msg) { out.nothing_pending++; continue; }
      if ((await sendTo(m, msg.text, msg.reply_markup)).ok) out.sent++; else out.failed++;
    }
    return { ...out, total: s.members.length, money };
  },

  async "bot.ping"(me) {
    const r = await sendTo(me, "👋 Notifikasi DATE-ssistant aktif. Pengingat masuk jam 08.00, 12.00, dan 18.00 WIB, hanya kalau ada yang perlu ditindaklanjuti.");
    return { ok: r.ok };
  },

  // ---------- acara ----------
  async "events.list"(me) {
    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const events = must(await db.from("events").select("*").gte("starts_at", since).order("starts_at")) as EventRow[];
    const ids = events.map((e) => e.id);
    const rsvps = ids.length
      ? must(await db.from("rsvps").select("event_id,member_id,status,reason").in("event_id", ids)) as
        { event_id: string; member_id: string; status: string; reason: string | null }[]
      : [];
    const notes = ids.length
      ? must(await db.from("event_notes").select("event_id").in("event_id", ids)) as { event_id: string }[]
      : [];
    const members = await allMembers();
    const byId = new Map(members.map((m) => [m.id, m]));
    const lead = isLead(me);
    return {
      ...await sheetPlan(me),
      events: events.map((e) => {
        const rs = rsvps.filter((r) => r.event_id === e.id);
        const hadir = rs.filter((r) => r.status === "hadir");
        const tidak = rs.filter((r) => r.status === "tidak");
        const belum = members.filter((m) => !rs.some((r) => r.member_id === m.id));
        const base = {
          ...e, my_status: rs.find((r) => r.member_id === me.id)?.status ?? null,
          note_count: notes.filter((n) => n.event_id === e.id).length,
          count: { hadir: hadir.length, tidak: tidak.length, belum: belum.length },
        };
        if (!lead) return base; // DM/Probation: hanya angka, tanpa nama orang lain
        return {
          ...base,
          hadir: hadir.map((r) => memberName(byId.get(r.member_id))),
          tidak: tidak.map((r) => ({ name: memberName(byId.get(r.member_id)), reason: r.reason })),
          belum: belum.map((m) => memberName(m)),
        };
      }),
    };
  },

  async "events.create"(me, b) {
    requireLead(me);
    const input = await parseEventInput(b);
    // Cek + simpan dalam satu transaksi berkunci per tanggal: DL dan CT yang menyimpan bersamaan tidak membuat dua acara.
    const ev = await sql.begin(async (tx) => {
      const ex = await sameDayEvent(tx, wibDay(input.starts_at));
      if (ex && b.allow_same_day !== true) throw new HttpError(409, `Sudah ada acara di tanggal itu: ${ex}`);
      const [row] = await tx`insert into date.events ${tx({ ...input, created_by: me.id })} returning *`;
      return row;
    }) as unknown as EventRow;
    const sent = b.broadcast === false ? 0 : await broadcastEvent(ev);
    return { event: ev, sent };
  },

  async "events.update"(me, b) {
    requireLead(me);
    const old = must(await db.from("events").select("*").eq("id", str(b.id, 64)).maybeSingle()) as EventRow | null;
    if (!old) throw new HttpError(404, "Acara tidak ditemukan.");
    const input = await parseEventInput(b, old.starts_at);
    const before = new Date(old.starts_at).toISOString(), moved = before !== input.starts_at;
    const ev = await sql.begin(async (tx) => {
      if (moved && wibDay(before) !== wibDay(input.starts_at)) {
        const ex = await sameDayEvent(tx, wibDay(input.starts_at), old.id);
        if (ex && b.allow_same_day !== true) throw new HttpError(409, `Sudah ada acara di tanggal itu: ${ex}`);
      }
      const [row] = await tx`update date.events set ${tx(input)} where id = ${old.id} returning *`;
      return row;
    }) as unknown as EventRow;
    const moving = moved && old.status === "scheduled";
    const sent = moving ? await rescheduleEvent(ev, before) : b.broadcast ? await broadcastEvent(ev, "ada perubahan") : 0;
    return { event: ev, sent, moved: moving };
  },

  async "events.cancel"(me, b) {
    requireLead(me);
    const ev = must(await db.from("events").update({ status: "cancelled" }).eq("id", str(b.id, 64)).select("*").single()) as EventRow;
    const rs = must(await db.from("rsvps").select("member_id").eq("event_id", ev.id).eq("status", "hadir")) as { member_id: string }[];
    const duties = must(await db.from("duties").select("id").eq("event_id", ev.id)) as { id: string }[];
    const da = duties.length
      ? must(await db.from("duty_assignees").select("member_id").in("duty_id", duties.map((d) => d.id))) as { member_id: string }[]
      : [];
    const ids = [...new Set([...rs, ...da].map((r) => r.member_id))];
    if (ids.length) {
      const ms = must(await db.from("members").select("*").in("id", ids)) as Member[];
      for (const m of ms) await sendTo(m, `⚠️ <b>${esc(ev.title)}</b> (${fmtDateTime(ev.starts_at)}) dibatalkan.` + (b.reason ? `\n${esc(str(b.reason, 300))}` : ""));
    }
    return { ok: true };
  },

  async "events.delete"(me, b) {
    requireLead(me);
    must(await db.from("events").delete().eq("id", str(b.id, 64)));
    return { ok: true };
  },

  /** Kirim pengingat RSVP sekarang ke anggota aktif yang belum konfirmasi. */
  async "events.nudge"(me, b) {
    requireLead(me);
    const ev = must(await db.from("events").select("*").eq("id", str(b.id, 64)).maybeSingle()) as EventRow | null;
    if (!ev || ev.status !== "scheduled") throw new HttpError(404, "Acara tidak ditemukan atau dibatalkan.");
    if (new Date(ev.starts_at).getTime() < Date.now()) throw new HttpError(400, "Acara sudah mulai.");
    const rs = must(await db.from("rsvps").select("member_id").eq("event_id", ev.id)) as { member_id: string }[];
    const targets = (await allMembers()).filter((m) => !rs.some((r) => r.member_id === m.id));
    let sent = 0;
    for (const m of targets) {
      const r = await sendTo(m, `⏰ Pengingat dari ${esc(memberName(me))}: kamu belum konfirmasi <b>${esc(ev.title)}</b> (${fmtDateTime(ev.starts_at)}).`,
        { inline_keyboard: [rsvpButtons(ev)] });
      if (r.ok) sent++;
    }
    return { sent, total: targets.length };
  },

  // Notes acara: semua anggota boleh baca & menulis (dengan nama). Edit hanya penulis; hapus penulis atau DL/CT.
  async "event_notes.list"(me, b) {
    const ev = must(await db.from("events").select("id,title,starts_at,location,status").eq("id", str(b.event_id, 64)).maybeSingle());
    if (!ev) throw new HttpError(404, "Acara tidak ditemukan.");
    const rows = must(await db.from("event_notes").select("*").eq("event_id", str(b.event_id, 64)).order("created_at")) as
      { id: string; member_id: string; body: string; created_at: string; updated_at: string }[];
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    // tandai siapa yang bertugas Firman/Sharing agar notes-nya mudah dikenali
    const duties = must(await db.from("duties").select("id,role").eq("event_id", str(b.event_id, 64))) as { id: string; role: string }[];
    const das = duties.length ? must(await db.from("duty_assignees").select("duty_id,member_id").in("duty_id", duties.map((d) => d.id))) as { duty_id: string; member_id: string }[] : [];
    const roleOf = (mid: string) => das.filter((a) => a.member_id === mid).map((a) => duties.find((d) => d.id === a.duty_id)!.role);
    return {
      event: ev,
      notes: rows.map((n) => ({
        id: n.id, body: n.body, created_at: n.created_at, edited: n.updated_at > n.created_at,
        name: memberName(byId.get(n.member_id)), duty_roles: roleOf(n.member_id),
        mine: n.member_id === me.id, can_delete: n.member_id === me.id || isLead(me),
      })),
    };
  },
  async "event_notes.save"(me, b) {
    const body = str(b.body, 4000);
    if (!body) throw new HttpError(400, "Notes masih kosong.");
    if (b.id) {
      const r = must(await db.from("event_notes").update({ body, updated_at: new Date().toISOString() })
        .eq("id", str(b.id, 64)).eq("member_id", me.id).select("id")) as unknown[];
      if (!r.length) throw new HttpError(403, "Hanya penulis yang bisa mengubah notes ini.");
      return { ok: true };
    }
    const ev = must(await db.from("events").select("id").eq("id", str(b.event_id, 64)).maybeSingle());
    if (!ev) throw new HttpError(404, "Acara tidak ditemukan.");
    must(await db.from("event_notes").insert({ event_id: str(b.event_id, 64), member_id: me.id, body }));
    return { ok: true };
  },
  async "event_notes.delete"(me, b) {
    let q = db.from("event_notes").delete().eq("id", str(b.id, 64));
    if (!isLead(me)) q = q.eq("member_id", me.id);
    const r = must(await q.select("id")) as unknown[];
    if (!r.length) throw new HttpError(403, "Kamu hanya bisa menghapus notes milikmu.");
    return { ok: true };
  },

  async "rsvp.set"(me, b) {
    const status = b.status === "tidak" ? "tidak" : "hadir";
    const r = await setRsvp(str(b.event_id, 64), me, status, optStr(b.reason, 300));
    return { ok: true, absen_url: r.ev.absen_url, dropped: r.dropped.map((d) => ({ id: d.id, role: d.role })), still_declined: r.still_declined.map((d) => ({ id: d.id, role: d.role })) };
  },

  // ---------- jadwal tugas ----------
  async "duties.list"(me) {
    const since = new Date(Date.now() - 14 * 86400e3).toISOString();
    const events = must(await db.from("events").select("*").gte("starts_at", since).order("starts_at")) as EventRow[];
    const plan = await sheetPlan(me);
    if (!events.length) return { events: [], duties: [], ...plan };
    let duties = must(await db.from("duties").select("*").in("event_id", events.map((e) => e.id)).order("created_at")) as Duty[];
    let assignees = duties.length
      ? must(await db.from("duty_assignees").select("*").in("duty_id", duties.map((d) => d.id))) as DutyAssignee[]
      : [];
    if (!isLead(me)) { // DM: hanya tugas yang melibatkan dirinya
      const mine = new Set(assignees.filter((a) => a.member_id === me.id).map((a) => a.duty_id));
      duties = duties.filter((d) => mine.has(d.id));
      assignees = assignees.filter((a) => mine.has(a.duty_id));
    }
    const msgs = duties.length
      ? must(await db.from("duty_messages").select("duty_id,created_at").in("duty_id", duties.map((d) => d.id))) as { duty_id: string }[]
      : [];
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    const swaps = duties.length
      ? must(await db.from("duty_swaps").select("*").in("duty_id", duties.map((d) => d.id)).eq("status", "pending")) as DutySwap[] : [];
    const usedEvents = isLead(me) ? events : events.filter((e) => duties.some((d) => d.event_id === e.id));
    return {
      ...plan,
      events: usedEvents.map((e) => ({ id: e.id, title: e.title, kind: e.kind, starts_at: e.starts_at, status: e.status, location: e.location })),
      duties: duties.map((d) => ({
        ...d,
        message_count: msgs.filter((m) => m.duty_id === d.id).length,
        swaps: swaps.filter((w) => w.duty_id === d.id).map((w) => ({
          id: w.id, from_member: w.from_member, from_name: memberName(byId.get(w.from_member)), to_name: memberName(byId.get(w.to_member)),
        })),
        assignees: assignees.filter((a) => a.duty_id === d.id).map((a) => ({
          member_id: a.member_id, name: memberName(byId.get(a.member_id)), status: a.status, reason: a.reason, me: a.member_id === me.id,
        })),
      })),
    };
  },

  async "duties.save"(me, b) {
    requireLead(me);
    const role = str(b.role, 60);
    if (!role) throw new HttpError(400, "Nama tugas wajib diisi, mis. Konsumsi.");
    const memberIds: string[] = [...new Set((Array.isArray(b.member_ids) ? b.member_ids : []).map((x: unknown) => str(x, 64)).filter(Boolean))] as string[];
    if (!memberIds.length) throw new HttpError(400, "Pilih minimal satu orang yang bertugas.");
    let duty: Duty;
    let fresh: string[];
    if (b.id) {
      duty = must(await db.from("duties").update({ role, notes: optStr(b.notes, 500) }).eq("id", str(b.id, 64)).select("*").single()) as Duty;
      const old = must(await db.from("duty_assignees").select("member_id").eq("duty_id", duty.id)) as { member_id: string }[];
      const oldIds = old.map((o) => o.member_id);
      const removed = oldIds.filter((x) => !memberIds.includes(x));
      fresh = memberIds.filter((x) => !oldIds.includes(x));
      if (removed.length) must(await db.from("duty_assignees").delete().eq("duty_id", duty.id).in("member_id", removed));
    } else {
      const eventId = str(b.event_id, 64);
      const ev = must(await db.from("events").select("id").eq("id", eventId).maybeSingle());
      if (!ev) throw new HttpError(404, "Pilih acara untuk jadwal ini.");
      duty = must(await db.from("duties").insert({ event_id: eventId, role, notes: optStr(b.notes, 500), created_by: me.id }).select("*").single()) as Duty;
      fresh = memberIds;
    }
    if (fresh.length) must(await db.from("duty_assignees").insert(fresh.map((member_id) => ({ duty_id: duty.id, member_id }))));
    const event = must(await db.from("events").select("*").eq("id", duty.event_id).single()) as EventRow;
    const sent = b.notify === false ? 0 : await notifyDutyAssigned(duty, event, fresh);
    return { duty, sent };
  },

  async "duties.delete"(me, b) {
    requireLead(me);
    must(await db.from("duties").delete().eq("id", str(b.id, 64)));
    return { ok: true };
  },

  async "duties.respond"(me, b) {
    await respondDuty(str(b.duty_id, 64), me, b.status === "declined" ? "declined" : "confirmed", optStr(b.reason, 300));
    return { ok: true };
  },

  /** Daftar untuk "Cari pengganti": siapa yang digantikan (untuk DL/CT) + semua anggota aktif yang belum bertugas di jadwal ini. */
  async "duties.swap_options"(me, b) {
    return await swapOptions(me, str(b.duty_id, 64));
  },
  async "duties.swap_request"(me, b) {
    const r = await requestSwap(me, str(b.duty_id, 64), str(b.to_member_id, 64), optStr(b.from_member_id, 64));
    return { ok: true, to: r.to, from: r.from };
  },
  async "duties.swap_answer"(me, b) {
    const r = await respondSwap(str(b.id, 64), me, b.accept === true);
    return { ok: true, changed: r.changed };
  },
  async "duties.swap_cancel"(me, b) {
    return await cancelSwap(me, str(b.id, 64));
  },

  async "duties.messages"(me, b) {
    const { duty, event, assignees } = await dutyAccess(str(b.duty_id, 64), me);
    const msgs = must(await db.from("duty_messages").select("*").eq("duty_id", duty.id).order("created_at")) as
      { id: string; member_id: string; body: string; created_at: string }[];
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    return {
      duty, event: { id: event.id, title: event.title, starts_at: event.starts_at, location: event.location },
      assignees: assignees.map((a) => ({ name: memberName(byId.get(a.member_id)), status: a.status, me: a.member_id === me.id })),
      messages: msgs.map((m) => ({ id: m.id, body: m.body, created_at: m.created_at, name: memberName(byId.get(m.member_id)), mine: m.member_id === me.id })),
    };
  },

  async "duties.post"(me, b) {
    const body = str(b.body, 1000);
    if (!body) throw new HttpError(400, "Pesan masih kosong.");
    const { duty, event, assignees } = await dutyAccess(str(b.duty_id, 64), me);
    const msg = must(await db.from("duty_messages").insert({ duty_id: duty.id, member_id: me.id, body }).select("*").single());
    const others = assignees.filter((a) => a.member_id !== me.id).map((a) => a.member_id);
    if (others.length) {
      const ms = must(await db.from("members").select("*").in("id", others)) as Member[];
      for (const m of ms) {
        await sendTo(m, `💬 <b>${esc(memberName(me))}</b> · ${esc(duty.role)} (${esc(event.title)}, ${fmtDateTime(event.starts_at)})\n${esc(body)}`,
          { inline_keyboard: [openAppButton("Balas di app")].filter((r) => r.length) });
      }
    }
    return msg;
  },

  // ---------- keuangan ----------
  // Bill dibuat DL/CT untuk penalang siapa pun, atau anggota untuk dirinya sendiri sebagai penalang.
  // Hutang selesai hanya setelah penalang approve bukti transfer.
  async "bills.list"(me) {
    const lead = isLead(me);
    const myItems = must(await db.from("bill_items").select("*").eq("debtor_id", me.id)) as BillItem[];
    const managed = lead // DL/CT: semua tagihan; lainnya: tagihan yang dia talangi / buat
      ? must(await db.from("bills").select("*").order("created_at", { ascending: false }).limit(200)) as Bill[]
      : (must(await db.from("bills").select("*").order("created_at", { ascending: false }).limit(300)) as Bill[])
        .filter((b) => b.creditor_id === me.id || b.created_by === me.id);
    const billIds = [...new Set([...myItems.map((i) => i.bill_id), ...managed.map((b) => b.id)])];
    const bills = billIds.length ? must(await db.from("bills").select("*").in("id", billIds)) as Bill[] : [];
    const billById = new Map(bills.map((b) => [b.id, b]));
    const managedItems = managed.length
      ? must(await db.from("bill_items").select("*").in("bill_id", managed.map((b) => b.id))) as BillItem[]
      : [];
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    const waiting = must(await db.from("payments").select("*").eq("status", "submitted").order("created_at")) as Payment[];
    // Date Leader juga memutuskan transfer untuk penerima yang sudah nonaktif (lihat canSettle).
    const toApprove = waiting.filter((p) => p.creditor_id === me.id || (me.role === "dl" && p.debtor_id !== me.id && !isActive(byId.get(p.creditor_id))));
    const apprItems = toApprove.length ? must(await db.from("bill_items").select("*").in("payment_id", toApprove.map((p) => p.id))) as BillItem[] : [];
    const apprBills = apprItems.length ? must(await db.from("bills").select("id,title").in("id", apprItems.map((i) => i.bill_id))) as { id: string; title: string }[] : [];
    const strip = (i: BillItem) => ({ ...i, has_proof: !!i.payment_id || !!i.proof_path, proof_path: undefined });
    const billOut = (b: Bill) => ({ id: b.id, kind: b.kind, title: b.title, place: b.place, bill_date: b.bill_date, due_date: b.due_date, created_at: b.created_at, grand_total: b.grand_total, closed: b.closed });
    return {
      toPay: myItems.map((i) => {
        const bill = billById.get(i.bill_id)!;
        const cr = byId.get(bill.creditor_id);
        return { ...strip(i), bill: billOut(bill), creditor_id: bill.creditor_id, creditor_name: memberName(cr), bank: bill.bank_info || bankLine(cr) };
      }).sort((a, b) => (a.status === "paid" ? 1 : 0) - (b.status === "paid" ? 1 : 0) || (b.bill.created_at.localeCompare(a.bill.created_at))),
      toApprove: toApprove.map((p) => ({
        id: p.id, amount: p.amount, note: p.note, created_at: p.created_at, debtor_name: memberName(byId.get(p.debtor_id)),
        for_name: p.creditor_id === me.id ? null : memberName(byId.get(p.creditor_id)),
        items: apprItems.filter((i) => i.payment_id === p.id).map((i) => ({ title: apprBills.find((b) => b.id === i.bill_id)?.title ?? "-", amount: i.amount })),
      })),
      managed: managed.map((bill) => ({
        ...bill,
        mine: bill.creditor_id === me.id,
        can_settle: bill.creditor_id === me.id || (me.role === "dl" && !isActive(byId.get(bill.creditor_id))),
        creditor_name: memberName(byId.get(bill.creditor_id)),
        items: managedItems.filter((i) => i.bill_id === bill.id)
          .map((i) => ({ ...strip(i), debtor_name: memberName(byId.get(i.debtor_id)) })),
      })),
    };
  },

  /** Tagihan nominal per orang (patungan/kas/piutang). */
  async "bills.create"(me, b) {
    const kind = ["patungan", "kas", "piutang"].includes(b.kind) ? b.kind : "patungan";
    if (kind === "kas") requireLead(me);
    const title = str(b.title, 120);
    if (!title) throw new HttpError(400, "Judul tagihan wajib diisi.");
    // Uang kas selalu masuk ke pemegang kas (sama dengan drafts.save); kalau tidak, saldo kas mencatat uang yang dipegang orang lain.
    const creditorId = kind === "kas" ? (await kasHolder()).id : await pickCreditor(me, b.creditor_id);
    const items = (Array.isArray(b.items) ? b.items : [])
      .map((i: Body) => ({ debtor_id: str(i.debtor_id, 64), amount: Math.round(Number(i.amount)) }))
      .filter((i: { debtor_id: string; amount: number }) => i.debtor_id && (kind === "kas" || i.debtor_id !== creditorId) && i.amount > 0);
    if (!items.length) throw new HttpError(400, "Pilih minimal satu anggota dengan nominal lebih dari 0.");
    await requireActive(items.map((i: { debtor_id: string }) => i.debtor_id));
    const due = str(b.due_date, 10);
    const bill = must(await db.from("bills").insert({
      kind, title, description: optStr(b.description, 1000), creditor_id: creditorId,
      bank_info: kind === "kas" ? null : optStr(b.bank_info, 300), due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, created_by: me.id,
    }).select("*").single()) as Bill;
    const ins = await db.from("bill_items").insert(items.map((i: object) => ({ ...i, bill_id: bill.id })));
    if (ins.error) {
      await db.from("bills").delete().eq("id", bill.id);
      throw new HttpError(400, "Rincian gagal disimpan. Pastikan tidak ada anggota yang dipilih dua kali.");
    }
    await notifyDebtors(bill, items.map((i: { debtor_id: string; amount: number }) => ({ debtor_id: i.debtor_id, total: i.amount })));
    return { bill };
  },

  /** Bill dari struk: item → orang, service/pajak dibagi proporsional, harus sama dengan grand total di struk. */
  async "bills.create_receipt"(me, b) {
    const place = str(b.place, 120);
    if (!place) throw new HttpError(400, "Isi nama tempat (tempat makan / tempat main).");
    const billDate = str(b.bill_date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate)) throw new HttpError(400, "Tanggal bill belum valid.");
    const creditorId = await pickCreditor(me, b.creditor_id);
    const rp = (v: unknown, name: string, allowNeg = false) => {
      const n = Math.round(Number(v ?? 0));
      if (!Number.isFinite(n) || (!allowNeg && n < 0) || Math.abs(n) > 1e10) throw new HttpError(400, `${name} tidak valid.`);
      return n;
    };
    const rawLines = Array.isArray(b.lines) ? b.lines.slice(0, 80) : [];
    const lines: Line[] = rawLines.map((l: Body, i: number) => {
      const name = str(l.name, 120);
      if (!name) throw new HttpError(400, `Nama item baris ${i + 1} masih kosong.`);
      const qty = Math.max(1, Math.min(999, Math.round(Number(l.qty) || 1)));
      const shares = (Array.isArray(l.shares) ? l.shares : []).map((s: Body) => ({ member_id: str(s.member_id, 64), units: Math.max(1, Math.min(999, Math.round(Number(s.units) || 1))) }))
        .filter((s: { member_id: string }) => s.member_id);
      if (new Set(shares.map((s: { member_id: string }) => s.member_id)).size !== shares.length) throw new HttpError(400, `Item "${name}": ada orang yang dipilih dua kali.`);
      return { name, qty, amount: rp(l.amount, `Harga item "${name}"`), shares };
    });
    // Angka dari struk: subtotal, diskon (kalau ada), total. Service + pajak = total − (subtotal − diskon).
    const subtotal = rp(b.subtotal, "Subtotal struk");
    const discount = rp(b.discount, "Diskon");
    const total = rp(b.total ?? b.receipt_total, "Total struk");
    if (subtotal <= 0) throw new HttpError(400, "Isi subtotal sesuai struk.");
    if (total <= 0) throw new HttpError(400, "Isi total sesuai struk.");
    let calc;
    try { calc = computeBill(lines, { subtotal, discount, total }); } catch (e) {
      if (e instanceof BillError) throw new HttpError(400, e.message);
      throw e;
    }
    const charges = { discount, service_amount: Math.max(calc.extra, 0), tax_amount: 0, adjust_amount: Math.min(calc.extra, 0) };
    await requireActive([...new Set(lines.flatMap((l) => l.shares.map((s) => s.member_id)))]);
    const debts = calc.allocations.filter((a) => a.member_id !== creditorId && a.total > 0);
    if (!debts.length) throw new HttpError(400, "Semua item milik penalang sendiri, jadi tidak ada hutang yang perlu dibuat.");
    const due = str(b.due_date, 10);
    const bill = must(await db.from("bills").insert({
      kind: "bill", title: place, place, bill_date: billDate, description: optStr(b.description, 1000), creditor_id: creditorId,
      due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, created_by: me.id,
      subtotal: calc.subtotal, grand_total: calc.grand_total, ...charges,
    }).select("*").single()) as Bill;
    try {
      const lineRows = must(await db.from("bill_lines").insert(lines.map((l, i) => ({ bill_id: bill.id, position: i, name: l.name, qty: l.qty, amount: l.amount }))).select("id,position")) as { id: string; position: number }[];
      const shareRows = lines.flatMap((l, i) => l.shares.map((s) => ({ line_id: lineRows.find((r) => r.position === i)!.id, member_id: s.member_id, units: s.units })));
      must(await db.from("bill_line_shares").insert(shareRows));
      must(await db.from("bill_items").insert(debts.map((d) => ({
        bill_id: bill.id, debtor_id: d.member_id, amount: d.total, items_amount: d.items_amount, charges_amount: d.charges_amount, discount_amount: d.discount_amount,
      }))));
    } catch (e) {
      await db.from("bills").delete().eq("id", bill.id);
      throw e;
    }
    await notifyDebtors(bill, debts);
    const mine = calc.allocations.find((a) => a.member_id === creditorId);
    return { bill, debts: debts.length, creditor_share: mine?.total ?? 0 };
  },

  /** Rincian bill struk: item, siapa ikut, bagian tiap orang. Untuk peserta, penalang, pembuat, DL/CT. */
  async "bills.detail"(me, b) {
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).maybeSingle()) as (Bill & Record<string, unknown>) | null;
    if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
    const items = must(await db.from("bill_items").select("*").eq("bill_id", bill.id)) as BillItem[];
    const lines = must(await db.from("bill_lines").select("*").eq("bill_id", bill.id).order("position")) as { id: string; name: string; qty: number; amount: number }[];
    const shares = lines.length ? must(await db.from("bill_line_shares").select("*").in("line_id", lines.map((l) => l.id))) as { line_id: string; member_id: string; units: number }[] : [];
    const involved = bill.creditor_id === me.id || bill.created_by === me.id || isLead(me) || items.some((i) => i.debtor_id === me.id) || shares.some((s) => s.member_id === me.id);
    if (!involved) throw new HttpError(403, "Kamu tidak ikut dalam tagihan ini.");
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    let people: { detail?: string | null; member_id: string; name: string; items_amount: number; discount_amount: number; extra_amount: number; charges_amount: number; total: number; status: string; is_creditor: boolean }[] = [];
    if (lines.length) { // hitung ulang bagian penalang (tidak disimpan sebagai hutang)
      const calc = computeBill(lines.map((l) => ({ name: l.name, qty: l.qty, amount: Number(l.amount), shares: shares.filter((s) => s.line_id === l.id) })),
        { discount: Number(bill.discount), total: Number(bill.grand_total) });
      people = calc.allocations.map((a) => {
        const it = items.find((i) => i.debtor_id === a.member_id);
        return {
          member_id: a.member_id, name: memberName(byId.get(a.member_id)), is_creditor: a.member_id === bill.creditor_id,
          items_amount: it?.items_amount ?? a.items_amount, discount_amount: it?.discount_amount ?? a.discount_amount,
          extra_amount: it ? (it.amount - (it.items_amount ?? it.amount) + (it.discount_amount ?? 0)) : a.extra_amount,
          charges_amount: it?.charges_amount ?? a.charges_amount, total: it?.amount ?? a.total,
          status: a.member_id === bill.creditor_id ? "penalang" : it?.status ?? "-",
        };
      });
    } else {
      people = items.map((i) => ({ member_id: i.debtor_id, name: memberName(byId.get(i.debtor_id)), items_amount: i.amount, discount_amount: 0, extra_amount: 0, charges_amount: 0, total: i.amount, status: i.status, is_creditor: false, detail: i.detail }));
    }
    // Status bayar iuran kas orang lain hanya untuk DL/CT, penerima, dan pembuat tagihan.
    if (bill.kind === "kas" && !isLead(me) && bill.creditor_id !== me.id && bill.created_by !== me.id) people = people.filter((p) => p.member_id === me.id);
    let receipt_url: string | null = null;
    if (bill.receipt_path) receipt_url = (await storage.from(BUCKET).createSignedUrl(String(bill.receipt_path), 600)).data?.signedUrl ?? null;
    const cr = byId.get(bill.creditor_id);
    return {
      bill: {
        id: bill.id, kind: bill.kind, title: bill.title, place: bill.place, bill_date: bill.bill_date, due_date: bill.due_date, description: bill.description,
        subtotal: bill.subtotal, discount: bill.discount, service_amount: bill.service_amount, tax_amount: bill.tax_amount,
        adjust_amount: bill.adjust_amount, extra: Number(bill.service_amount) + Number(bill.tax_amount) + Number(bill.adjust_amount),
        grand_total: bill.grand_total, closed: bill.closed,
        creditor_id: bill.creditor_id, creditor_name: memberName(cr), bank: bill.bank_info || bankLine(cr),
        can_manage: bill.creditor_id === me.id || bill.created_by === me.id || isLead(me),
      },
      lines: lines.map((l) => ({
        name: l.name, qty: l.qty, amount: l.amount,
        who: shares.filter((s) => s.line_id === l.id).map((s) => ({ name: memberName(byId.get(s.member_id)), units: s.units, me: s.member_id === me.id })),
      })),
      people: people.sort((a, b) => Number(b.is_creditor) - Number(a.is_creditor) || a.name.localeCompare(b.name)),
      receipt_url,
    };
  },

  /** Foto struk (opsional, sebagai lampiran untuk dicek peserta). */
  async "bills.receipt"(me, form: FormData) {
    const bill = must(await db.from("bills").select("*").eq("id", str(form.get("bill_id"), 64)).maybeSingle()) as (Bill & { receipt_path?: string }) | null;
    if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
    if (bill.creditor_id !== me.id && bill.created_by !== me.id && !isLead(me)) throw new HttpError(403, "Hanya pembuat, penalang, atau DL/CT.");
    const file = checkImage(form.get("file"));
    const path = `receipts/${bill.id}-${Date.now()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
    const up = await storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (up.error) throw new HttpError(500, "Upload gagal. Coba lagi.");
    if (bill.receipt_path) await storage.from(BUCKET).remove([bill.receipt_path]);
    must(await db.from("bills").update({ receipt_path: path }).eq("id", bill.id));
    return { ok: true };
  },

  /** Ingatkan yang belum transfer untuk satu tagihan (penalang, pembuat, atau DL/CT). */
  async "bills.nudge"(me, b) {
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Bill | null;
    if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
    if (bill.creditor_id !== me.id && bill.created_by !== me.id && !isLead(me)) throw new HttpError(403, "Kamu tidak bisa mengingatkan tagihan ini.");
    const items = must(await db.from("bill_items").select("*").eq("bill_id", bill.id).eq("status", "unpaid")) as BillItem[];
    const ms = items.length ? must(await db.from("members").select("*").in("id", items.map((i) => i.debtor_id)).eq("status", "active")) as Member[] : [];
    const creditor = must(await db.from("members").select("*").eq("id", bill.creditor_id).single()) as Member;
    const bank = bill.bank_info || bankLine(creditor);
    let sent = 0;
    for (const m of ms) {
      const amt = items.find((i) => i.debtor_id === m.id)!.amount;
      const r = await sendTo(m, [
        `🔔 Pengingat: <b>${esc(bill.title)}</b> — ${rupiah(amt)} ke ${esc(memberName(creditor))}`,
        bill.due_date ? `Sebelum: ${fmtDate(bill.due_date)}` : "",
        bank ? `Rekening: <code>${esc(bank)}</code>` : "",
        `Kalau sudah transfer, upload buktinya di app ya 🙏`,
      ].filter(Boolean).join("\n"), { inline_keyboard: [openAppButton("Upload bukti")].filter((r) => r.length) });
      if (r.ok) sent++;
    }
    return { sent, total: items.length };
  },

  async "bills.delete"(me, b) {
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).single()) as Bill & { receipt_path?: string };
    if (bill.created_by !== me.id && bill.creditor_id !== me.id && !isLead(me)) throw new HttpError(403, "Kamu tidak bisa menghapus tagihan ini.");
    const items = must(await db.from("bill_items").select("status,proof_path,payment_id").eq("bill_id", bill.id)) as { status: string; proof_path: string | null; payment_id: string | null }[];
    if (items.some((i) => i.status !== "unpaid")) {
      throw new HttpError(400, "Sudah ada yang transfer untuk tagihan ini, jadi tidak bisa dihapus (riwayat pembayaran harus tetap ada).");
    }
    const paths = [...items.map((i) => i.proof_path), bill.receipt_path].filter(Boolean) as string[];
    if (paths.length) await storage.from(BUCKET).remove(paths);
    must(await db.from("bills").delete().eq("id", bill.id));
    return { ok: true };
  },

  /** Penalang menandai lunas karena dibayar tunai (tanpa bukti transfer). Hanya penalang. */
  async "items.mark_paid"(me, b) {
    const item = must(await db.from("bill_items").select("*").eq("id", str(b.id, 64)).maybeSingle()) as BillItem | null;
    if (!item) throw new HttpError(404, "Hutang tidak ditemukan.");
    const bill = must(await db.from("bills").select("*").eq("id", item.bill_id).single()) as Bill;
    if (!(await canSettle(me, bill.creditor_id, item.debtor_id))) throw new HttpError(403, "Hanya penalang yang bisa menandai lunas.");
    if (item.status !== "unpaid") throw new HttpError(400, item.status === "paid" ? "Sudah lunas." : "Ada bukti transfer yang menunggu approve-mu; approve dari sana.");
    const done = must(await db.from("bill_items").update({ status: "paid", paid_at: new Date().toISOString(), confirmed_by: me.id, note: "tunai" })
      .eq("id", item.id).eq("status", "unpaid").select("id")) as unknown[];
    if (!done.length) throw new HttpError(409, "Hutang ini baru saja diproses. Muat ulang app.");
    const left = must(await db.from("bill_items").select("id").eq("bill_id", bill.id).neq("status", "paid")) as unknown[];
    if (!left.length) await db.from("bills").update({ closed: true }).eq("id", bill.id);
    const debtor = must(await db.from("members").select("*").eq("id", item.debtor_id).single()) as Member;
    await sendTo(debtor, `✅ ${esc(memberName(me))} mencatat <b>${esc(bill.title)}</b> (${rupiah(item.amount)}) sudah lunas (tunai).`);
    return { ok: true };
  },

  /** Bayar satu atau beberapa hutang ke penalang yang sama dengan satu bukti transfer. */
  async "payments.submit"(me, form: FormData) {
    let ids: string[] = [];
    try { ids = JSON.parse(String(form.get("item_ids") ?? "[]")); } catch { /**/ }
    ids = [...new Set((Array.isArray(ids) ? ids : []).map((x) => str(x, 64)).filter(Boolean))].slice(0, 50);
    if (!ids.length) throw new HttpError(400, "Pilih hutang yang mau dibayar.");
    const file = checkImage(form.get("file"));
    const items = must(await db.from("bill_items").select("*").in("id", ids)) as BillItem[];
    if (items.length !== ids.length || items.some((i) => i.debtor_id !== me.id)) throw new HttpError(404, "Ada hutang yang tidak ditemukan.");
    if (items.some((i) => i.status !== "unpaid")) throw new HttpError(400, "Ada hutang yang sudah dibayar atau sedang menunggu approve. Muat ulang app.");
    const bills = must(await db.from("bills").select("*").in("id", items.map((i) => i.bill_id))) as Bill[];
    const creditors = [...new Set(bills.map((b) => b.creditor_id))];
    if (creditors.length !== 1) throw new HttpError(400, "Satu bukti transfer hanya untuk hutang ke orang yang sama.");
    const amount = items.reduce((a, i) => a + Number(i.amount), 0);
    const path = `payments/${me.id}/${Date.now()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
    const up = await storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (up.error) throw new HttpError(500, "Upload gagal. Coba lagi.");
    const note = optStr(form.get("note"), 300);
    const pay = must(await db.from("payments").insert({ debtor_id: me.id, creditor_id: creditors[0], amount, proof_path: path, note }).select("*").single()) as Payment;
    // kunci: hanya hutang yang masih unpaid yang ikut (mencegah dobel bayar karena dua klik bersamaan)
    const locked = must(await db.from("bill_items").update({ status: "submitted", payment_id: pay.id, submitted_at: new Date().toISOString() })
      .in("id", ids).eq("status", "unpaid").select("id")) as unknown[];
    if (locked.length !== ids.length) {
      await db.from("bill_items").update({ status: "unpaid", payment_id: null, submitted_at: null }).eq("payment_id", pay.id);
      await db.from("payments").delete().eq("id", pay.id);
      await storage.from(BUCKET).remove([path]);
      throw new HttpError(409, "Hutang ini baru saja diproses dari perangkat lain. Muat ulang app.");
    }
    const creditor = must(await db.from("members").select("*").eq("id", creditors[0]).single()) as Member;
    const list = items.map((i) => `• ${esc(bills.find((b) => b.id === i.bill_id)!.title)} — ${rupiah(i.amount)}`).join("\n");
    // Mulai dari sini buktinya sudah tersimpan: gagal mengabari tidak boleh menjadi error, cukup dilaporkan lewat `notified`.
    const active = isActive(creditor), deciders = active ? [creditor] : (await activeLeads()).filter((l) => l.role === "dl" && l.id !== me.id);
    let notified = false;
    for (const to of deciders) {
      try {
        const r = await tgPhoto(to.telegram_id, file,
          `🧾 <b>${esc(memberName(me))}</b> transfer <b>${rupiah(amount)}</b> ke ${active ? "kamu" : `${esc(memberName(creditor))} (sudah nonaktif, jadi kamu yang memutuskan)`}\n${list}` +
            (note ? `\nCatatan: ${esc(note)}` : "") + `\n\nSudah masuk ke rekening${active ? "mu" : "nya"}?`,
          { inline_keyboard: [[
            { text: "✅ Approve", callback_data: `q:${pay.id}:ok` },
            { text: "❌ Belum masuk", callback_data: `q:${pay.id}:no` },
          ]] });
        const ok = r.ok || (await sendTo(to, `🧾 ${esc(memberName(me))} upload bukti transfer ${rupiah(amount)}. Approve di app ya.`, { inline_keyboard: [openAppButton()].filter((x) => x.length) })).ok;
        notified ||= ok;
      } catch (e) { console.error("kabar bukti transfer gagal:", e); }
    }
    return { ok: true, amount, count: items.length, notified, to: memberName(creditor) };
  },

  async "payments.decide"(me, b) {
    const res = await decidePayment(str(b.id, 64), me, b.accept !== false);
    return { ok: true, changed: res.changed, status: res.payment.status };
  },

  /** Bukti transfer: lewat id pembayaran, atau id hutang (untuk daftar tagihan). */
  async "payments.proof_url"(me, b) {
    let pay: Payment | null = null;
    if (b.id) pay = must(await db.from("payments").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Payment | null;
    else if (b.item_id) {
      const it = must(await db.from("bill_items").select("payment_id").eq("id", str(b.item_id, 64)).maybeSingle()) as { payment_id: string | null } | null;
      if (it?.payment_id) pay = must(await db.from("payments").select("*").eq("id", it.payment_id).maybeSingle()) as Payment | null;
    }
    if (!pay) throw new HttpError(404, "Belum ada bukti transfer.");
    if (![pay.debtor_id, pay.creditor_id].includes(me.id) && !isLead(me)) throw new HttpError(403, "Kamu tidak punya akses ke bukti ini.");
    const { data, error } = await storage.from(BUCKET).createSignedUrl(pay.proof_path, 600);
    if (error) throw new HttpError(500, "Gagal membuka bukti. Coba lagi.");
    const canDecide = pay.status === "submitted" && await canSettle(me, pay.creditor_id, pay.debtor_id);
    const other = canDecide && pay.creditor_id !== me.id ? must(await db.from("members").select("*").eq("id", pay.creditor_id).maybeSingle()) as Member | null : null;
    return { url: data.signedUrl, payment: { id: pay.id, amount: pay.amount, status: pay.status, note: pay.note, can_decide: canDecide, for_name: other ? memberName(other) : null } };
  },

  // ---------- personal notes (privat, termasuk dari DL/CT) ----------
  async "notes.list"(me) {
    return must(await db.from("notes").select("*").eq("member_id", me.id)
      .order("pinned", { ascending: false }).order("updated_at", { ascending: false }));
  },
  async "notes.save"(me, b) {
    const row = { title: str(b.title, 200), body: str(b.body, 20000), pinned: !!b.pinned, updated_at: new Date().toISOString() };
    if (!row.title && !row.body) throw new HttpError(400, "Catatan masih kosong.");
    if (b.id) return must(await db.from("notes").update(row).eq("id", str(b.id, 64)).eq("member_id", me.id).select("*").single());
    return must(await db.from("notes").insert({ ...row, member_id: me.id }).select("*").single());
  },
  async "notes.delete"(me, b) {
    must(await db.from("notes").delete().eq("id", str(b.id, 64)).eq("member_id", me.id));
    return { ok: true };
  },

  // ---------- resolusi tahunan ----------
  // Alur per tahun: tulis sendiri (privat) → submit → lihat pool & ambil inspirasi → tetapkan.
  // Isi resolusi pribadi: tidak ada yang bisa melihat isi milik orang lain, termasuk DL/CT.
  // Pool hanya terbuka untuk yang sudah submit, tanpa nama, dan baru tampil kalau minimal 3 orang submit.
  // Tahap (siapa sudah/belum submit) terlihat oleh semua anggota aktif.
  async "resolutions.list"(me, b) {
    const year = resYear(b.year);
    const mine = must(await db.from("resolutions").select("*").eq("member_id", me.id).eq("year", year).order("created_at")) as ResRow[];
    const stage = await resStage(me.id, year);
    const board = await resBoard(year);
    return {
      year, stage, min_submit: RES_MIN_SUBMIT, max_per_cat: RES_MAX_PER_CAT, pool_min: RES_POOL_MIN,
      mine: mine.map((r) => ({ id: r.id, category: r.category, content: r.content, done: r.done, adopted: r.adopted })),
      board: board.rows, counts: board.counts, can_nudge: isLead(me),
    };
  },
  async "resolutions.pool"(me, b) {
    const year = resYear(b.year);
    const stage = await resStage(me.id, year);
    if (stage === "draft") throw new HttpError(403, "Submit resolusimu dulu untuk melihat pool.");
    const st = must(await db.from("resolution_status").select("member_id").eq("year", year)) as { member_id: string }[];
    if (st.length < RES_POOL_MIN) return { locked: true, submitted: st.length, need: RES_POOL_MIN, items: [] };
    const all = must(await db.from("resolutions").select("id,member_id,category,content,adopted,adopted_from").eq("year", year)) as ResRow[];
    const submitted = new Set(st.map((s) => s.member_id));
    const items = all
      .filter((r) => !r.adopted && submitted.has(r.member_id) && r.member_id !== me.id)
      .map((r) => ({
        id: r.id, category: r.category, content: r.content,
        adopt_count: all.filter((x) => x.adopted_from === r.id).length,
        adopted_by_me: all.some((x) => x.adopted_from === r.id && x.member_id === me.id),
      }))
      // urut isi (bukan waktu tulis) supaya urutan tidak membocorkan siapa penulisnya
      .sort((a, b) => a.category.localeCompare(b.category) || a.content.localeCompare(b.content, "id"));
    return { locked: false, submitted: st.length, items, can_adopt: stage === "submitted" };
  },
  async "resolutions.save"(me, b) {
    const content = str(b.content, 500);
    if (!content) throw new HttpError(400, "Resolusi masih kosong.");
    if (b.id) {
      const row = await ownRes(me, str(b.id, 64));
      await requireEditable(me, row.year);
      return must(await db.from("resolutions").update({ content, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("member_id", me.id).select("*").single());
    }
    const year = resYear(b.year);
    if (!CATEGORIES.includes(b.category)) throw new HttpError(400, "Kategori tidak dikenal.");
    await requireEditable(me, year);
    const n = must(await db.from("resolutions").select("id").eq("member_id", me.id).eq("year", year).eq("category", b.category)) as unknown[];
    if (n.length >= RES_MAX_PER_CAT) throw new HttpError(400, `Maksimal ${RES_MAX_PER_CAT} resolusi per bidang.`);
    return must(await db.from("resolutions").insert({ member_id: me.id, year, category: b.category, content }).select("*").single());
  },
  async "resolutions.toggle"(me, b) {
    const row = await ownRes(me, str(b.id, 64));
    if (await resStage(me.id, row.year) !== "final") throw new HttpError(400, "Tetapkan resolusimu dulu, baru bisa ditandai tercapai.");
    return must(await db.from("resolutions").update({ done: !!b.done, updated_at: new Date().toISOString() })
      .eq("id", row.id).eq("member_id", me.id).select("*").single());
  },
  async "resolutions.delete"(me, b) {
    const row = await ownRes(me, str(b.id, 64));
    await requireEditable(me, row.year);
    must(await db.from("resolutions").delete().eq("id", row.id).eq("member_id", me.id));
    return { ok: true };
  },
  async "resolutions.adopt"(me, b) {
    const src = must(await db.from("resolutions").select("*").eq("id", str(b.id, 64)).maybeSingle()) as ResRow | null;
    if (!src) throw new HttpError(404, "Resolusi tidak ditemukan.");
    const stage = await resStage(me.id, src.year);
    if (stage === "draft") throw new HttpError(403, "Submit resolusimu dulu untuk melihat pool.");
    if (stage === "final") throw new HttpError(400, "Resolusimu sudah ditetapkan. Tekan 'Ubah lagi' dulu.");
    if (src.member_id === me.id) throw new HttpError(400, "Ini sudah resolusimu.");
    const srcStage = await resStage(src.member_id, src.year);
    if (src.adopted || srcStage === "draft") throw new HttpError(404, "Resolusi tidak ditemukan.");
    const n = must(await db.from("resolutions").select("id").eq("member_id", me.id).eq("year", src.year).eq("category", src.category)) as unknown[];
    if (n.length >= RES_MAX_PER_CAT) throw new HttpError(400, `Maksimal ${RES_MAX_PER_CAT} resolusi per bidang.`);
    const { error } = await db.from("resolutions").insert({
      member_id: me.id, year: src.year, category: src.category, content: src.content, adopted_from: src.id, adopted: true,
    });
    if (error) throw new HttpError(400, "Resolusi ini sudah kamu ambil.");
    return { ok: true };
  },
  async "resolutions.submit"(me, b) {
    const year = resYear(b.year);
    if (await resStage(me.id, year) !== "draft") throw new HttpError(400, "Kamu sudah submit.");
    const rows = must(await db.from("resolutions").select("id").eq("member_id", me.id).eq("year", year)) as unknown[];
    if (rows.length < RES_MIN_SUBMIT) throw new HttpError(400, `Tulis minimal ${RES_MIN_SUBMIT} resolusi dulu sebelum submit.`);
    const { error } = await db.from("resolution_status").insert({ member_id: me.id, year, stage: "submitted" });
    if (error) throw new HttpError(400, "Kamu sudah submit.");
    return { ok: true };
  },
  async "resolutions.finalize"(me, b) {
    const year = resYear(b.year);
    const stage = await resStage(me.id, year);
    if (stage === "draft") throw new HttpError(400, "Submit dulu, lalu lihat pool sebelum menetapkan.");
    if (stage === "final") return { ok: true };
    must(await db.from("resolution_status").update({ stage: "final", finalized_at: new Date().toISOString() }).eq("member_id", me.id).eq("year", year));
    await saveResolutionNote(me, year); // salinan permanen ke Notes pribadi
    return { ok: true };
  },
  /** Buka lagi resolusi yang sudah ditetapkan (kembali ke tahap pool). Status ini terlihat semua. */
  async "resolutions.reopen"(me, b) {
    const year = resYear(b.year);
    if (await resStage(me.id, year) !== "final") throw new HttpError(400, "Resolusimu belum ditetapkan.");
    must(await db.from("resolution_status").update({ stage: "submitted", finalized_at: null }).eq("member_id", me.id).eq("year", year));
    return { ok: true };
  },
  /** DL/CT: ingatkan anggota aktif yang belum submit. */
  async "resolutions.nudge"(me, b) {
    requireLead(me);
    const year = resYear(b.year);
    const board = await resBoard(year);
    const targets = board.rows.filter((r) => r.stage === "none" || r.stage === "draft").map((r) => r.id);
    const ms = targets.length ? must(await db.from("members").select("*").in("id", targets)) as Member[] : [];
    let sent = 0;
    for (const m of ms) {
      const r = await sendTo(m, `✍️ Pengingat dari ${esc(memberName(me))}: resolusi ${year}-mu belum di-submit.\n` +
        `Tulis dulu versimu sendiri, submit, lalu lihat pool resolusi teman-teman untuk inspirasi.\n` +
        `Sudah submit: ${board.counts.submitted + board.counts.final} dari ${board.rows.length} orang.`,
        { inline_keyboard: [openAppButton("Tulis resolusi")].filter((x) => x.length) });
      if (r.ok) sent++;
    }
    return { sent, total: ms.length };
  },
};

// ---------- helper resolusi ----------
type ResRow = { id: string; member_id: string; year: number; category: string; content: string; done: boolean; adopted: boolean; adopted_from: string | null };
const RES_MIN_SUBMIT = 3;   // cegah submit asal-asalan hanya untuk mengintip pool
const RES_MAX_PER_CAT = 10; // cegah pool dibanjiri
const RES_POOL_MIN = 3;     // pool baru tampil kalau minimal 3 orang submit (anonimitas)
const resYear = (v: unknown) => {
  const y = Number(v) || new Date().getFullYear();
  if (!Number.isInteger(y) || y < 2024 || y > 2100) throw new HttpError(400, "Tahun tidak valid.");
  return y;
};
async function resStage(memberId: string, year: number): Promise<"draft" | "submitted" | "final"> {
  const s = must(await db.from("resolution_status").select("stage").eq("member_id", memberId).eq("year", year).maybeSingle()) as { stage: string } | null;
  return (s?.stage as "submitted" | "final") ?? "draft";
}
async function requireEditable(me: Member, year: number) {
  if (await resStage(me.id, year) === "final") throw new HttpError(400, "Resolusimu sudah ditetapkan. Tekan 'Ubah lagi' dulu.");
}
async function ownRes(me: Member, id: string) {
  const row = must(await db.from("resolutions").select("*").eq("id", id).eq("member_id", me.id).maybeSingle()) as ResRow | null;
  if (!row) throw new HttpError(404, "Resolusi tidak ditemukan.");
  return row;
}
const CAT_LABEL: Record<string, string> = {
  karier: "Karier & Profesional", keuangan: "Keuangan & Investasi", kesehatan: "Kesehatan",
  pengembangan: "Pengembangan Diri & Hobi", relasi: "Relasi & Keluarga", gaya_hidup: "Gaya Hidup & Pengalaman",
};
/** Saat resolusi ditetapkan, salin ke Notes pribadi (judul "Resolusi <tahun>"). Tetap ada walau resolusi dibuka lagi;
 *  ditetapkan ulang = isi catatan yang sama diperbarui, bukan catatan ganda. */
async function saveResolutionNote(me: Member, year: number) {
  const rows = must(await db.from("resolutions").select("category,content").eq("member_id", me.id).eq("year", year).order("created_at")) as { category: string; content: string }[];
  if (!rows.length) return;
  const sections = Object.keys(CAT_LABEL).map((k) => {
    const items = rows.filter((r) => r.category === k);
    return items.length ? `${CAT_LABEL[k]}\n${items.map((r) => `• ${r.content}`).join("\n")}` : "";
  }).filter(Boolean);
  const body = `Ditetapkan ${fmtDate(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10))} ${year === new Date().getFullYear() ? "" : `(untuk ${year})`}\n\n${sections.join("\n\n")}`;
  const title = `Resolusi ${year}`;
  const old = must(await db.from("notes").select("id").eq("member_id", me.id).eq("title", title).limit(1)) as { id: string }[];
  const now = new Date().toISOString();
  if (old.length) must(await db.from("notes").update({ body, updated_at: now }).eq("id", old[0].id));
  else must(await db.from("notes").insert({ member_id: me.id, title, body, pinned: true }));
}
/** Papan status: semua anggota aktif + tahapnya. Tidak ada isi atau jumlah resolusi. */
async function resBoard(year: number) {
  const members = await allMembers();
  const st = must(await db.from("resolution_status").select("member_id,stage").eq("year", year)) as { member_id: string; stage: string }[];
  const writers = new Set((must(await db.from("resolutions").select("member_id").eq("year", year)) as { member_id: string }[]).map((r) => r.member_id));
  const rows = members.map((m) => ({
    id: m.id, name: memberName(m),
    stage: st.find((s) => s.member_id === m.id)?.stage ?? (writers.has(m.id) ? "draft" : "none"),
  }));
  const counts = { none: 0, draft: 0, submitted: 0, final: 0 } as Record<string, number>;
  for (const r of rows) counts[r.stage]++;
  return { rows, counts };
}

// ---------- helper keuangan ----------
/** DL/CT boleh menunjuk penalang siapa pun (anggota aktif); anggota lain hanya dirinya sendiri. */
async function pickCreditor(me: Member, wanted: unknown) {
  const id = str(wanted, 64);
  if (!id || id === me.id) return me.id;
  if (!isLead(me)) throw new HttpError(403, "Kamu hanya bisa membuat tagihan dengan dirimu sendiri sebagai penalang.");
  const m = must(await db.from("members").select("id,status").eq("id", id).maybeSingle()) as { status: string } | null;
  if (!m || m.status !== "active") throw new HttpError(400, "Penalang harus anggota aktif.");
  return id;
}
async function requireActive(ids: string[]) {
  if (!ids.length) return;
  const rows = must(await db.from("members").select("id").in("id", ids).eq("status", "active")) as unknown[];
  if (rows.length !== new Set(ids).size) throw new HttpError(400, "Ada orang yang dipilih yang bukan anggota aktif.");
}
function checkImage(file: unknown): File {
  if (!(file instanceof File) || !file.size) throw new HttpError(400, "Pilih gambar dulu.");
  if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "Ukuran gambar maksimal 5 MB.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new HttpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  return file;
}
async function notifyDebtors(bill: Bill, debts: { member_id?: string; debtor_id?: string; total: number; items_amount?: number; discount_amount?: number; extra_amount?: number; charges_amount?: number; detail?: string }[]) {
  const creditor = must(await db.from("members").select("*").eq("id", bill.creditor_id).single()) as Member;
  const bank = bill.bank_info || bankLine(creditor);
  const ids = debts.map((d) => (d.member_id ?? d.debtor_id)!);
  const ms = must(await db.from("members").select("*").in("id", ids).eq("status", "active")) as Member[];
  for (const m of ms) {
    const d = debts.find((x) => (x.member_id ?? x.debtor_id) === m.id)!;
    await sendTo(m, [
      `💸 <b>Outstanding baru yang perlu ditransfer</b>`,
      `${esc(bill.title)}${bill.bill_date ? ` (${fmtDate(bill.bill_date)})` : ""} — <b>${rupiah(d.total)}</b> ke ${esc(memberName(creditor))}`,
      d.items_amount !== undefined ? `Rincian: item ${rupiah(d.items_amount)}${d.discount_amount ? ` − diskon ${rupiah(d.discount_amount)}` : ""}${d.extra_amount ? ` ${d.extra_amount < 0 ? "−" : "+"} service/pajak ${rupiah(Math.abs(d.extra_amount))}` : ""}` : "",
      d.detail ? `Pesanan: ${esc(d.detail)}` : "",
      bill.due_date ? `Sebelum: ${fmtDate(bill.due_date)}` : "",
      bank ? `Rekening: <code>${esc(bank)}</code>` : `Rekening ${esc(memberName(creditor))} belum diisi; tanyakan langsung ya.`,
      bill.description ? `\n${esc(bill.description)}` : "",
      `\nSetelah transfer, upload buktinya di app ya 🙏`,
    ].filter(Boolean).join("\n"), { inline_keyboard: [openAppButton("Lihat rincian & bayar")].filter((r) => r.length) });
  }
}

Object.assign(handlers, kasHandlers({ notifyDebtors }), birthdayHandlers, avatarHandlers);

export async function handleApi(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    await loadRuntime();
    const user = await validateInitData(req.headers.get("x-telegram-init-data") ?? "");
    if (!user) return json({ error: "Sesi Telegram tidak valid. Tutup lalu buka ulang app dari bot." }, 401);
    const me = await upsertMember(user);
    if (!isActive(me)) {
      const body = await req.json().catch(() => ({}));
      if (body.action === "home") return json({ me: { ...fullMember(me), is_lead: false, theme: me.theme }, gate: me.status });
      return json({ error: me.status === "pending" ? "Akunmu masih menunggu persetujuan Date Leader / Core Team." : "Akunmu sudah tidak aktif." }, 403);
    }

    let action: string;
    let body: Body;
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      body = await req.formData();
      action = String(body.get("action") ?? "");
    } else {
      body = await req.json().catch(() => ({}));
      action = String(body.action ?? "");
    }
    const handler = handlers[action];
    if (!handler) return json({ error: "Fitur ini belum tersedia. Muat ulang app." }, 400);
    return json(await handler(me, body));
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Terjadi kesalahan di server. Coba lagi sebentar." }, 500);
  }
}
