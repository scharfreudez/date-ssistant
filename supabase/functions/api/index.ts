// API untuk Mini App. Setiap request membawa header x-telegram-init-data yang divalidasi.
import {
  broadcastEvent, confirmPayment, db, HttpError, type Bill, type BillItem, type EventRow, type Member,
  memberName, must, pendingFor, sendTo, setRsvp, snapshot, upsertMember,
} from "../_shared/core.ts";
import { esc, fmtDate, isHttpUrl, openAppButton, rupiah, tgPhoto, validateInitData } from "../_shared/telegram.ts";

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
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optStr = (v: unknown, max = 2000) => str(v, max) || null;
const requireAdmin = (me: Member) => { if (!me.is_admin) throw new HttpError(403, "Khusus admin"); };
const publicMember = (m: Member) => ({
  id: m.id, name: memberName(m), username: m.username, photo_url: m.photo_url, is_admin: m.is_admin, bot_started: m.bot_started,
});

function parseEventInput(b: Body) {
  const title = str(b.title, 120);
  const starts = new Date(str(b.starts_at, 40));
  if (!title) throw new HttpError(400, "Judul acara wajib diisi");
  if (isNaN(starts.getTime())) throw new HttpError(400, "Tanggal/jam acara tidak valid");
  const absen = optStr(b.absen_url, 500);
  if (absen && !isHttpUrl(absen)) throw new HttpError(400, "Link absen harus diawali https://");
  return {
    kind: b.kind === "hangout" ? "hangout" : "date",
    title, starts_at: starts.toISOString(),
    location: optStr(b.location, 200), description: optStr(b.description, 1000), absen_url: absen,
  };
}

const handlers: Record<string, Handler> = {
  // ---------- beranda / profil ----------
  async home(me) {
    const s = await snapshot();
    const p = pendingFor(s, me.id);
    return {
      me: { ...publicMember(me), telegram_id: me.telegram_id, bank_info: me.bank_info, notify_enabled: me.notify_enabled },
      pending: {
        outstanding: p.outstanding.map((i) => ({
          id: i.id, amount: i.amount, status: i.status, title: i.bill.title, kind: i.bill.kind,
          due_date: i.bill.due_date, creditor_name: i.creditor_name, bank: i.bank,
        })),
        outstandingUnpaidTotal: p.outstandingUnpaidTotal,
        unconfirmed: p.unconfirmed,
        todayHadir: p.todayHadir,
        toVerify: p.toVerify.map((i) => ({ id: i.id, amount: i.amount, title: i.bill.title, debtor_name: i.debtor_name })),
      },
    };
  },

  async "members.list"() {
    const ms = must(await db.from("members").select("*").order("first_name")) as Member[];
    return ms.map(publicMember);
  },

  async "profile.update"(me, b) {
    const patch: Record<string, unknown> = {};
    if ("bank_info" in b) patch.bank_info = optStr(b.bank_info, 300);
    if ("notify_enabled" in b) patch.notify_enabled = !!b.notify_enabled;
    must(await db.from("members").update(patch).eq("id", me.id));
    return { ok: true };
  },

  async "bot.ping"(me) {
    const r = await sendTo(me, "👋 Notifikasi DATE-ssistant aktif. Kamu akan dapat pengingat jam 08.00 dan 18.00 WIB kalau ada yang perlu ditindaklanjuti.");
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
    const members = must(await db.from("members").select("*")) as Member[];
    const byId = new Map(members.map((m) => [m.id, m]));
    return {
      totalMembers: members.length,
      events: events.map((e) => {
        const rs = rsvps.filter((r) => r.event_id === e.id);
        return {
          ...e,
          my_status: rs.find((r) => r.member_id === me.id)?.status ?? null,
          hadir: rs.filter((r) => r.status === "hadir").map((r) => memberName(byId.get(r.member_id))),
          tidak: rs.filter((r) => r.status === "tidak").map((r) => ({ name: memberName(byId.get(r.member_id)), reason: r.reason })),
          belum: members.filter((m) => !rs.some((r) => r.member_id === m.id)).map((m) => memberName(m)),
        };
      }),
    };
  },

  async "events.create"(me, b) {
    requireAdmin(me);
    const ev = must(await db.from("events").insert({ ...parseEventInput(b), created_by: me.id }).select("*").single()) as EventRow;
    const sent = b.broadcast === false ? 0 : await broadcastEvent(ev);
    return { event: ev, sent };
  },

  async "events.update"(me, b) {
    requireAdmin(me);
    const ev = must(await db.from("events").update(parseEventInput(b)).eq("id", str(b.id, 64)).select("*").single()) as EventRow;
    const sent = b.broadcast ? await broadcastEvent(ev, "ada perubahan") : 0;
    return { event: ev, sent };
  },

  async "events.cancel"(me, b) {
    requireAdmin(me);
    const ev = must(await db.from("events").update({ status: "cancelled" }).eq("id", str(b.id, 64)).select("*").single()) as EventRow;
    const rs = must(await db.from("rsvps").select("member_id").eq("event_id", ev.id).eq("status", "hadir")) as { member_id: string }[];
    if (rs.length) {
      const ms = must(await db.from("members").select("*").in("id", rs.map((r) => r.member_id))) as Member[];
      for (const m of ms) await sendTo(m, `⚠️ <b>${esc(ev.title)}</b> dibatalkan.` + (b.reason ? `\n${esc(str(b.reason, 300))}` : ""));
    }
    return { ok: true };
  },

  async "events.delete"(me, b) {
    requireAdmin(me);
    must(await db.from("events").delete().eq("id", str(b.id, 64)));
    return { ok: true };
  },

  async "events.repeat"(me, b) {
    requireAdmin(me);
    const src = must(await db.from("events").select("*").eq("id", str(b.id, 64)).single()) as EventRow;
    const next = new Date(new Date(src.starts_at).getTime() + 7 * 86400e3).toISOString();
    const ev = must(await db.from("events").insert({
      kind: src.kind, title: src.title, starts_at: next, location: src.location,
      description: src.description, absen_url: src.absen_url, created_by: me.id,
    }).select("*").single()) as EventRow;
    const sent = await broadcastEvent(ev);
    return { event: ev, sent };
  },

  async "rsvp.set"(me, b) {
    const status = b.status === "tidak" ? "tidak" : "hadir";
    const ev = await setRsvp(str(b.event_id, 64), me, status, optStr(b.reason, 300));
    return { ok: true, absen_url: ev.absen_url };
  },

  // ---------- keuangan ----------
  async "bills.list"(me) {
    const myItems = must(await db.from("bill_items").select("*").eq("debtor_id", me.id)) as BillItem[];
    const myBills = must(await db.from("bills").select("*").eq("creditor_id", me.id).order("created_at", { ascending: false }).limit(100)) as Bill[];
    const kasBills = me.is_admin
      ? must(await db.from("bills").select("*").eq("kind", "kas").neq("creditor_id", me.id).order("created_at", { ascending: false }).limit(50)) as Bill[]
      : [];
    const managed = [...myBills, ...kasBills];
    const billIds = [...new Set([...myItems.map((i) => i.bill_id), ...managed.map((b) => b.id)])];
    const bills = billIds.length ? must(await db.from("bills").select("*").in("id", billIds)) as Bill[] : [];
    const billById = new Map(bills.map((b) => [b.id, b]));
    const managedItems = managed.length
      ? must(await db.from("bill_items").select("*").in("bill_id", managed.map((b) => b.id))) as BillItem[]
      : [];
    const members = must(await db.from("members").select("*")) as Member[];
    const byId = new Map(members.map((m) => [m.id, m]));
    const strip = (i: BillItem) => ({ ...i, has_proof: !!i.proof_path, proof_path: undefined });
    return {
      toPay: myItems.map((i) => {
        const bill = billById.get(i.bill_id)!;
        const cr = byId.get(bill.creditor_id);
        return { ...strip(i), bill, creditor_name: memberName(cr), bank: bill.bank_info || cr?.bank_info || null };
      }).sort((a, b) => (a.status === "paid" ? 1 : 0) - (b.status === "paid" ? 1 : 0) || (b.bill.created_at.localeCompare(a.bill.created_at))),
      managed: managed.map((bill) => ({
        ...bill,
        creditor_name: memberName(byId.get(bill.creditor_id)),
        items: managedItems.filter((i) => i.bill_id === bill.id)
          .map((i) => ({ ...strip(i), debtor_name: memberName(byId.get(i.debtor_id)) })),
      })),
    };
  },

  async "bills.create"(me, b) {
    const kind = ["patungan", "kas", "piutang"].includes(b.kind) ? b.kind : "patungan";
    if (kind === "kas") requireAdmin(me);
    const title = str(b.title, 120);
    if (!title) throw new HttpError(400, "Judul wajib diisi");
    const creditorId = me.is_admin && b.creditor_id ? str(b.creditor_id, 64) : me.id;
    const items = (Array.isArray(b.items) ? b.items : [])
      .map((i: Body) => ({ debtor_id: str(i.debtor_id, 64), amount: Math.round(Number(i.amount)) }))
      .filter((i: { debtor_id: string; amount: number }) => i.debtor_id && i.debtor_id !== creditorId && i.amount > 0);
    if (!items.length) throw new HttpError(400, "Pilih minimal satu anggota dengan nominal > 0");
    const due = str(b.due_date, 10);
    const bill = must(await db.from("bills").insert({
      kind, title, description: optStr(b.description, 1000), creditor_id: creditorId,
      bank_info: optStr(b.bank_info, 300), due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, created_by: me.id,
    }).select("*").single()) as Bill;
    const ins = await db.from("bill_items").insert(items.map((i: object) => ({ ...i, bill_id: bill.id })));
    if (ins.error) {
      await db.from("bills").delete().eq("id", bill.id);
      throw new HttpError(400, "Gagal menyimpan rincian (anggota dobel?)");
    }
    // kabari tiap anggota
    const creditor = creditorId === me.id ? me : must(await db.from("members").select("*").eq("id", creditorId).single()) as Member;
    const bank = bill.bank_info || creditor.bank_info;
    const debtors = must(await db.from("members").select("*").in("id", items.map((i: { debtor_id: string }) => i.debtor_id))) as Member[];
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

  async "bills.delete"(me, b) {
    const bill = must(await db.from("bills").select("*").eq("id", str(b.id, 64)).single()) as Bill;
    if (bill.created_by !== me.id && bill.creditor_id !== me.id && !me.is_admin) throw new HttpError(403, "Tidak diizinkan");
    const items = must(await db.from("bill_items").select("proof_path").eq("bill_id", bill.id)) as { proof_path: string | null }[];
    const paths = items.map((i) => i.proof_path).filter(Boolean) as string[];
    if (paths.length) await db.storage.from("proofs").remove(paths);
    must(await db.from("bills").delete().eq("id", bill.id));
    return { ok: true };
  },

  async "items.submit_proof"(me, form: FormData) {
    const itemId = str(form.get("item_id"), 64);
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new HttpError(400, "Gambar bukti transfer wajib diupload");
    if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "Ukuran gambar maksimal 5 MB");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new HttpError(400, "Format harus JPG/PNG/WebP");
    const item = must(await db.from("bill_items").select("*").eq("id", itemId).maybeSingle()) as BillItem | null;
    if (!item || item.debtor_id !== me.id) throw new HttpError(404, "Data tidak ditemukan");
    if (item.status === "paid") throw new HttpError(400, "Sudah lunas");
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${item.bill_id}/${item.id}-${Date.now()}.${ext}`;
    const up = await db.storage.from("proofs").upload(path, file, { contentType: file.type });
    if (up.error) throw new HttpError(500, "Upload gagal, coba lagi");
    if (item.proof_path) await db.storage.from("proofs").remove([item.proof_path]);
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
    if (!item?.proof_path) throw new HttpError(404, "Belum ada bukti");
    const bill = must(await db.from("bills").select("creditor_id").eq("id", item.bill_id).single()) as { creditor_id: string };
    if (![item.debtor_id, bill.creditor_id].includes(me.id) && !me.is_admin) throw new HttpError(403, "Tidak diizinkan");
    const { data, error } = await db.storage.from("proofs").createSignedUrl(item.proof_path, 600);
    if (error) throw new HttpError(500, "Gagal membuka bukti");
    return { url: data.signedUrl };
  },

  // ---------- personal notes (hanya milik sendiri) ----------
  async "notes.list"(me) {
    return must(await db.from("notes").select("*").eq("member_id", me.id)
      .order("pinned", { ascending: false }).order("updated_at", { ascending: false }));
  },
  async "notes.save"(me, b) {
    const row = { title: str(b.title, 200), body: str(b.body, 20000), pinned: !!b.pinned, updated_at: new Date().toISOString() };
    if (!row.title && !row.body) throw new HttpError(400, "Catatan masih kosong");
    if (b.id) return must(await db.from("notes").update(row).eq("id", str(b.id, 64)).eq("member_id", me.id).select("*").single());
    return must(await db.from("notes").insert({ ...row, member_id: me.id }).select("*").single());
  },
  async "notes.delete"(me, b) {
    must(await db.from("notes").delete().eq("id", str(b.id, 64)).eq("member_id", me.id));
    return { ok: true };
  },

  // ---------- resolusi tahunan (semua bisa lihat, hanya pemilik yang ubah) ----------
  async "resolutions.list"(_me, b) {
    const year = Number(b.year) || new Date().getFullYear();
    const rows = must(await db.from("resolutions").select("*").eq("year", year).order("created_at")) as
      { member_id: string; [k: string]: unknown }[];
    const members = must(await db.from("members").select("*")) as Member[];
    const byId = new Map(members.map((m) => [m.id, m]));
    return rows.map((r) => ({ ...r, author: memberName(byId.get(r.member_id)) }));
  },
  async "resolutions.save"(me, b) {
    const content = str(b.content, 500);
    if (!content) throw new HttpError(400, "Resolusi masih kosong");
    if (b.id) {
      return must(await db.from("resolutions").update({ content, updated_at: new Date().toISOString() })
        .eq("id", str(b.id, 64)).eq("member_id", me.id).select("*").single());
    }
    if (!CATEGORIES.includes(b.category)) throw new HttpError(400, "Kategori tidak valid");
    return must(await db.from("resolutions").insert({
      member_id: me.id, year: Number(b.year), category: b.category, content,
    }).select("*").single());
  },
  async "resolutions.toggle"(me, b) {
    return must(await db.from("resolutions").update({ done: !!b.done, updated_at: new Date().toISOString() })
      .eq("id", str(b.id, 64)).eq("member_id", me.id).select("*").single());
  },
  async "resolutions.delete"(me, b) {
    must(await db.from("resolutions").delete().eq("id", str(b.id, 64)).eq("member_id", me.id));
    return { ok: true };
  },
  async "resolutions.adopt"(me, b) {
    const src = must(await db.from("resolutions").select("*").eq("id", str(b.id, 64)).single()) as
      { id: string; member_id: string; year: number; category: string; content: string };
    if (src.member_id === me.id) throw new HttpError(400, "Ini sudah resolusimu");
    const { data, error } = await db.from("resolutions").insert({
      member_id: me.id, year: src.year, category: src.category, content: src.content, adopted_from: src.id,
    }).select("*").single();
    if (error) throw new HttpError(400, "Resolusi ini sudah kamu ambil");
    return data;
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await validateInitData(req.headers.get("x-telegram-init-data") ?? "");
    if (!user) return json({ error: "Sesi Telegram tidak valid. Tutup lalu buka ulang app dari bot." }, 401);
    const me = await upsertMember(user);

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
    if (!handler) return json({ error: `Aksi tidak dikenal: ${action}` }, 400);
    return json(await handler(me, body));
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Terjadi kesalahan di server" }, 500);
  }
});
