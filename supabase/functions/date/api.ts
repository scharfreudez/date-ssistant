// API untuk Mini App. Setiap request membawa header x-telegram-init-data yang divalidasi.
// Aturan visibilitas: DL & CT melihat semuanya; DM & Probation hanya melihat data miliknya sendiri.
import { BUCKET, config, invalidateConfig, storage } from "./db.ts";
import {
  activeLeads, activeMembers, approveMember, broadcastEvent, confirmPayment, db, loadRuntime, dutyAccess, HttpError, isActive, isLead,
  memberName, must, notifyDutyAssigned, planningStatus, rsvpButtons,
  pendingFor, respondDuty, ROLE_LABEL, sendTo, setRsvp, snapshot, THEMES, upsertMember,
  type Bill, type BillItem, type Duty, type DutyAssignee, type EventRow, type Member, type Role,
} from "./core.ts";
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

const KINDS = ["date", "date_online", "hangout", "other"];

/** Validasi form acara. DATE offline tanpa lokasi → lokasi default; DATE online tanpa link → link Discord default. */
async function parseEventInput(b: Body) {
  const conf = await config();
  const kind = KINDS.includes(b.kind) ? b.kind : "date";
  const title = str(b.title, 120);
  const starts = new Date(str(b.starts_at, 40));
  if (!title) throw new HttpError(400, "Judul acara wajib diisi.");
  if (isNaN(starts.getTime())) throw new HttpError(400, "Tanggal atau jam acara belum valid.");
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

const handlers: Record<string, Handler> = {
  // ---------- beranda / profil ----------
  async home(me) {
    const s = await snapshot();
    const p = pendingFor(s, me.id);
    const pendingMembers = isLead(me)
      ? (must(await db.from("members").select("id").eq("status", "pending")) as unknown[]).length
      : 0;
    const conf = await config();
    const plan = isLead(me) ? await planningStatus(conf) : null;
    return {
      config: {
        myjpcc_url: RUNTIME.myjpccUrl, weekly_day: conf.weeklyDay, weekly_time: conf.weeklyTime,
        default_location: conf.defaultLocation, discord_url: conf.discordUrl,
      },
      lead: isLead(me) ? {
        pending_members: pendingMembers,
        plan: plan && plan.needed ? { target: plan.target, label: plan.targetLabel } : null,
      } : null,
      me: { ...fullMember(me), bank_info: me.bank_info, theme: me.theme, is_lead: isLead(me) },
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
        toVerify: p.toVerify.map((i) => ({ id: i.id, amount: i.amount, title: i.bill.title, debtor_name: i.debtor_name })),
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
    return { ok: true };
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
      member: { ...fullMember(m), bank_info: m.bank_info, created_at: (m as unknown as { created_at: string }).created_at },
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

  async "bot.ping"(me) {
    const r = await sendTo(me, "👋 Notifikasi DATE-ssistant aktif. Pengingat masuk jam 08.00 dan 18.00 WIB, hanya kalau ada yang perlu ditindaklanjuti.");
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
    const ev = must(await db.from("events").insert({ ...(await parseEventInput(b)), created_by: me.id }).select("*").single()) as EventRow;
    const sent = b.broadcast === false ? 0 : await broadcastEvent(ev);
    return { event: ev, sent };
  },

  async "events.update"(me, b) {
    requireLead(me);
    const ev = must(await db.from("events").update(await parseEventInput(b)).eq("id", str(b.id, 64)).select("*").single()) as EventRow;
    const sent = b.broadcast ? await broadcastEvent(ev, "ada perubahan") : 0;
    return { event: ev, sent };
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

  async "events.repeat"(me, b) {
    requireLead(me);
    const src = must(await db.from("events").select("*").eq("id", str(b.id, 64)).single()) as EventRow;
    const next = new Date(new Date(src.starts_at).getTime() + 7 * 86400e3).toISOString();
    const ev = must(await db.from("events").insert({
      kind: src.kind, title: src.title, starts_at: next, location: src.location, online_url: src.online_url,
      description: src.description, absen_url: src.absen_url, created_by: me.id,
    }).select("*").single()) as EventRow;
    const sent = await broadcastEvent(ev);
    return { event: ev, sent };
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
    const ev = await setRsvp(str(b.event_id, 64), me, status, optStr(b.reason, 300));
    return { ok: true, absen_url: ev.absen_url };
  },

  // ---------- jadwal tugas ----------
  async "duties.list"(me) {
    const since = new Date(Date.now() - 14 * 86400e3).toISOString();
    const events = must(await db.from("events").select("*").gte("starts_at", since).order("starts_at")) as EventRow[];
    if (!events.length) return { events: [], duties: [] };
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
    const usedEvents = isLead(me) ? events : events.filter((e) => duties.some((d) => d.event_id === e.id));
    return {
      events: usedEvents.map((e) => ({ id: e.id, title: e.title, kind: e.kind, starts_at: e.starts_at, status: e.status, location: e.location })),
      duties: duties.map((d) => ({
        ...d,
        message_count: msgs.filter((m) => m.duty_id === d.id).length,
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
  async "bills.list"(me) {
    const lead = isLead(me);
    const myItems = must(await db.from("bill_items").select("*").eq("debtor_id", me.id)) as BillItem[];
    const managed = lead // DL/CT: semua tagihan; lainnya: tagihan yang dia terima
      ? must(await db.from("bills").select("*").order("created_at", { ascending: false }).limit(200)) as Bill[]
      : must(await db.from("bills").select("*").eq("creditor_id", me.id).order("created_at", { ascending: false }).limit(100)) as Bill[];
    const billIds = [...new Set([...myItems.map((i) => i.bill_id), ...managed.map((b) => b.id)])];
    const bills = billIds.length ? must(await db.from("bills").select("*").in("id", billIds)) as Bill[] : [];
    const billById = new Map(bills.map((b) => [b.id, b]));
    const managedItems = managed.length
      ? must(await db.from("bill_items").select("*").in("bill_id", managed.map((b) => b.id))) as BillItem[]
      : [];
    const byId = new Map((await everyone()).map((m) => [m.id, m]));
    const strip = (i: BillItem) => ({ ...i, has_proof: !!i.proof_path, proof_path: undefined });
    return {
      toPay: myItems.map((i) => {
        const bill = billById.get(i.bill_id)!;
        const cr = byId.get(bill.creditor_id);
        return { ...strip(i), bill, creditor_name: memberName(cr), bank: bill.bank_info || cr?.bank_info || null };
      }).sort((a, b) => (a.status === "paid" ? 1 : 0) - (b.status === "paid" ? 1 : 0) || (b.bill.created_at.localeCompare(a.bill.created_at))),
      managed: managed.map((bill) => ({
        ...bill,
        mine: bill.creditor_id === me.id,
        creditor_name: memberName(byId.get(bill.creditor_id)),
        items: managedItems.filter((i) => i.bill_id === bill.id)
          .map((i) => ({ ...strip(i), debtor_name: memberName(byId.get(i.debtor_id)) })),
      })),
    };
  },

  async "bills.create"(me, b) {
    const kind = ["patungan", "kas", "piutang"].includes(b.kind) ? b.kind : "patungan";
    if (kind === "kas") requireLead(me);
    const title = str(b.title, 120);
    if (!title) throw new HttpError(400, "Judul tagihan wajib diisi.");
    const creditorId = isLead(me) && b.creditor_id ? str(b.creditor_id, 64) : me.id;
    const items = (Array.isArray(b.items) ? b.items : [])
      .map((i: Body) => ({ debtor_id: str(i.debtor_id, 64), amount: Math.round(Number(i.amount)) }))
      .filter((i: { debtor_id: string; amount: number }) => i.debtor_id && i.debtor_id !== creditorId && i.amount > 0);
    if (!items.length) throw new HttpError(400, "Pilih minimal satu anggota dengan nominal lebih dari 0.");
    const due = str(b.due_date, 10);
    const bill = must(await db.from("bills").insert({
      kind, title, description: optStr(b.description, 1000), creditor_id: creditorId,
      bank_info: optStr(b.bank_info, 300), due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, created_by: me.id,
    }).select("*").single()) as Bill;
    const ins = await db.from("bill_items").insert(items.map((i: object) => ({ ...i, bill_id: bill.id })));
    if (ins.error) {
      await db.from("bills").delete().eq("id", bill.id);
      throw new HttpError(400, "Rincian gagal disimpan. Pastikan tidak ada anggota yang dipilih dua kali.");
    }
    const creditor = creditorId === me.id ? me : must(await db.from("members").select("*").eq("id", creditorId).single()) as Member;
    const bank = bill.bank_info || creditor.bank_info;
    const debtors = must(await db.from("members").select("*").in("id", items.map((i: { debtor_id: string }) => i.debtor_id)).eq("status", "active")) as Member[];
    for (const d of debtors) {
      const amt = items.find((i: { debtor_id: string; amount: number }) => i.debtor_id === d.id)!.amount;
      await sendTo(d, [
        `💸 <b>Outstanding baru yang perlu ditransfer</b>`,
        `${esc(title)} — <b>${rupiah(amt)}</b> ke ${esc(memberName(creditor))}`,
        bill.due_date ? `Sebelum: ${fmtDate(bill.due_date)}` : "",
        bank ? `Rekening: <code>${esc(bank)}</code>` : "",
        bill.description ? `\n${esc(bill.description)}` : "",
        `\nSetelah transfer, upload buktinya di app ya 🙏`,
      ].filter(Boolean).join("\n"), { inline_keyboard: [openAppButton("Upload bukti")].filter((r) => r.length) });
    }
    return { bill };
  },

  /** Ingatkan yang belum transfer untuk satu tagihan (penerima dana atau DL/CT). */
  async "bills.nudge"(me, b) {
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Bill | null;
    if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
    if (bill.creditor_id !== me.id && !isLead(me)) throw new HttpError(403, "Kamu tidak bisa mengingatkan tagihan ini.");
    const items = must(await db.from("bill_items").select("*").eq("bill_id", bill.id).eq("status", "unpaid")) as BillItem[];
    const ms = items.length ? must(await db.from("members").select("*").in("id", items.map((i) => i.debtor_id)).eq("status", "active")) as Member[] : [];
    const creditor = must(await db.from("members").select("*").eq("id", bill.creditor_id).single()) as Member;
    const bank = bill.bank_info || creditor.bank_info;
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
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).single()) as Bill;
    if (bill.created_by !== me.id && bill.creditor_id !== me.id && !isLead(me)) throw new HttpError(403, "Kamu tidak bisa menghapus tagihan ini.");
    const items = must(await db.from("bill_items").select("proof_path").eq("bill_id", bill.id)) as { proof_path: string | null }[];
    const paths = items.map((i) => i.proof_path).filter(Boolean) as string[];
    if (paths.length) await storage.from(BUCKET).remove(paths);
    must(await db.from("bills").delete().eq("id", bill.id));
    return { ok: true };
  },

  async "items.submit_proof"(me, form: FormData) {
    const itemId = str(form.get("item_id"), 64);
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "Pilih gambar bukti transfer dulu.");
    if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "Ukuran gambar maksimal 5 MB.");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new HttpError(400, "Format gambar harus JPG, PNG, atau WebP.");
    const item = must(await db.from("bill_items").select("*").eq("id", itemId).maybeSingle()) as BillItem | null;
    if (!item || item.debtor_id !== me.id) throw new HttpError(404, "Data tidak ditemukan.");
    if (item.status === "paid") throw new HttpError(400, "Sudah lunas, tidak perlu upload lagi.");
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${item.bill_id}/${item.id}-${Date.now()}.${ext}`;
    const up = await storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (up.error) throw new HttpError(500, "Upload gagal. Coba lagi.");
    if (item.proof_path) await storage.from(BUCKET).remove([item.proof_path]);
    must(await db.from("bill_items").update({
      status: "submitted", proof_path: path, submitted_at: new Date().toISOString(), note: optStr(form.get("note"), 300),
    }).eq("id", item.id));

    const bill = must(await db.from("bills").select("*").eq("id", item.bill_id).single()) as Bill;
    const creditor = must(await db.from("members").select("*").eq("id", bill.creditor_id).single()) as Member;
    const r = await tgPhoto(creditor.telegram_id, file,
      `🧾 <b>${esc(memberName(me))}</b> upload bukti transfer\n${esc(bill.title)} — <b>${rupiah(item.amount)}</b>` +
        (form.get("note") ? `\nCatatan: ${esc(str(form.get("note"), 300))}` : "") + `\n\nSudah masuk ke rekeningmu?`,
      { inline_keyboard: [[
        { text: "✅ Sudah diterima", callback_data: `p:${item.id}:ok` },
        { text: "❌ Belum masuk", callback_data: `p:${item.id}:no` },
      ]] });
    if (!r.ok) await sendTo(creditor, `🧾 ${esc(memberName(me))} upload bukti transfer untuk ${esc(bill.title)}. Cek di app ya.`);
    return { ok: true };
  },

  async "items.confirm"(me, b) {
    const res = await confirmPayment(str(b.item_id, 64), me, b.accept !== false);
    return { ok: true, status: res.item.status };
  },

  async "items.proof_url"(me, b) {
    const item = must(await db.from("bill_items").select("*").eq("id", str(b.item_id, 64)).maybeSingle()) as BillItem | null;
    if (!item?.proof_path) throw new HttpError(404, "Belum ada bukti transfer.");
    const bill = must(await db.from("bills").select("creditor_id").eq("id", item.bill_id).single()) as { creditor_id: string };
    if (![item.debtor_id, bill.creditor_id].includes(me.id) && !isLead(me)) throw new HttpError(403, "Kamu tidak punya akses ke bukti ini.");
    const { data, error } = await storage.from(BUCKET).createSignedUrl(item.proof_path, 600);
    if (error) throw new HttpError(500, "Gagal membuka bukti. Coba lagi.");
    return { url: data.signedUrl };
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
