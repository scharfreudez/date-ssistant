// Uang kas: klaim, tagihan dari teks (ditahan sampai pengunggah menjalankan), dan laporan.
import { BUCKET, sql, storage } from "./db.ts";
import {
  bankLine, type Bill, db, type EventRow, HttpError, isActive, isLead, type Member, memberName, must, sendTo, todayWIB, wibDay,
} from "./core.ts";
import { esc, fmtDate, openAppButton, rupiah, tgPhoto } from "./telegram.ts";
import { type PastBill, type PastClaim, type RawRow, reviewBill, reviewClaim, splitKey } from "./review.ts";

export type Claim = {
  id: string; claimant_id: string; category: "snack" | "kue" | "lain"; title: string; event_id: string | null; amount: number; budget: number | null;
  note: string | null; receipt_path: string; receipt_hash: string | null; payee_id: string | null; payee_name: string | null; payee_bank: string | null; payee_account: string | null; reason: string | null; payout_path: string | null; paid_by: string | null;
  status: "review" | "submitted" | "needs_fix" | "paid" | "not_received" | "done" | "cancelled";
  created_at: string; submitted_at: string | null; paid_at: string | null; closed_at: string | null;
};
type Draft = {
  id: string; created_by: string; kind: string; title: string; creditor_id: string; due_date: string | null; total: number; rows: string;
  shot_path: string | null; shot_hash: string | null; status: "review" | "waiting" | "sent" | "cancelled"; reason: string | null; bill_id: string | null; created_at: string;
};
const LIVE = ["submitted", "paid", "not_received", "done"]; // sudah dijalankan pengaju
const OUT = ["paid", "not_received", "done"];               // uang sudah keluar dari kas

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const money = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d-]/g, ""));
  return Number.isSafeInteger(n) && n >= 0 && n <= 1e10 ? n : 0;
};
const hashOf = (v: unknown) => (/^[0-9a-f]{64}$/.test(str(v, 64)) ? str(v, 64) : null);
/** Form (dengan gambar) dan JSON dibaca dengan cara yang sama. */
// deno-lint-ignore no-explicit-any
const reader = (b: any) => (k: string) => (b instanceof FormData ? b.get(k) ?? undefined : b[k]);
const everyone = async () => must(await db.from("members").select("*").order("first_name")) as Member[];
const btn = (t: string) => ({ inline_keyboard: [openAppButton(t)].filter((r) => r.length) });

async function kasConf() {
  const s = Object.fromEntries((must(await db.from("settings").select("key,value")) as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  return { holderId: s.kas_holder_id ?? "", opening: Number(s.kas_opening) || 0, perPerson: Number(s.kas_snack_per_person) || 20000, cake: Number(s.kas_cake_budget) || 200000 };
}
export async function kasHolder(): Promise<Member> {
  const { holderId } = await kasConf();
  const act = (must(await db.from("members").select("*").eq("status", "active").order("created_at")) as Member[]);
  const h = act.find((m) => m.id === holderId) ?? act.find((m) => m.role === "dl");
  if (!h) throw new HttpError(400, "Pemegang kas belum ada.");
  return h;
}

async function upload(file: unknown, folder: string): Promise<{ path: string; file: File }> {
  if (!(file instanceof File) || !file.size) throw new HttpError(400, "Pilih gambar dulu.");
  if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "Ukuran gambar maksimal 5 MB.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new HttpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  const path = `${folder}/${crypto.randomUUID()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
  const up = await storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (up.error) throw new HttpError(500, "Upload gagal. Coba lagi.");
  return { path, file };
}
const drop = (path: string | null) => path ? storage.from(BUCKET).remove([path]).catch(() => {}) : null;

// ---------- klaim ----------
/** Yang menjawab "Sudah masuk": anggota penerima; untuk rekening lain, pengajunya. */
const confirmerId = (c: Claim) => c.payee_id ?? c.claimant_id;
const payeeText = (c: Claim, byId: Map<string, Member>) => c.payee_id ? bankLine(byId.get(c.payee_id)) : `${c.payee_bank} ${c.payee_account} a.n. ${c.payee_name}`;
const payeeName = (c: Claim, byId: Map<string, Member>) => c.payee_id ? memberName(byId.get(c.payee_id)) : c.payee_name!;
async function budgetFor(category: string, event: EventRow | null) {
  const c = await kasConf();
  if (category === "kue") return c.cake;
  if (category !== "snack" || !event) return null;
  const hadir = (must(await db.from("rsvps").select("member_id").eq("event_id", event.id).eq("status", "hadir")) as unknown[]).length;
  const n = hadir || (must(await db.from("members").select("id").eq("status", "active")) as unknown[]).length;
  return n * c.perPerson;
}
async function claimReview(c: Claim) {
  const all = await everyone(), byId = new Map(all.map((m) => [m.id, m]));
  const live = (must(await db.from("claims").select("*").in("status", LIVE)) as Claim[]).filter((x) => x.id !== c.id);
  const others: PastClaim[] = live.map((x) => ({
    title: x.title, category: x.category, amount: x.amount, event_id: x.event_id, hash: x.receipt_hash, who: memberName(byId.get(x.claimant_id)),
    day: fmtDate(wibDay(x.created_at)), days_ago: (Date.now() - new Date(x.created_at).getTime()) / 864e5,
  }));
  return reviewClaim({ category: c.category, amount: c.amount, event_id: c.event_id, hash: c.receipt_hash, budget: c.budget, others,
    payee: { mode: !c.payee_id ? "other" : c.payee_id === c.claimant_id ? "self" : "member", name: payeeName(c, byId), text: payeeText(c, byId) ?? "", hasBank: !!payeeText(c, byId) } });
}
async function ownClaim(me: Member, id: unknown, status: string[]) {
  const c = must(await db.from("claims").select("*").eq("id", str(id, 64)).eq("claimant_id", me.id).maybeSingle()) as Claim | null;
  if (!c) throw new HttpError(404, "Klaim tidak ditemukan.");
  if (!status.includes(c.status)) throw new HttpError(409, "Klaim ini sudah diproses. Muat ulang app.");
  return c;
}
/** Pindah status hanya bila status di database masih seperti yang dibaca (dua klik / dua HP bersamaan aman). */
async function move(id: string, from: string[], patch: Record<string, unknown>): Promise<Claim> {
  const r = must(await db.from("claims").update(patch).eq("id", id).in("status", from).select("*")) as Claim[];
  if (!r.length) throw new HttpError(409, "Klaim ini baru saja diproses. Muat ulang app.");
  return r[0];
}
export async function confirmClaim(id: string, me: Member, accept: boolean) {
  const c = must(await db.from("claims").select("*").eq("id", id).maybeSingle()) as Claim | null;
  if (!c) throw new HttpError(404, "Klaim tidak ditemukan.");
  if (confirmerId(c) !== me.id) throw new HttpError(403, "Hanya penerima uang yang bisa menjawab.");
  if (c.status !== "paid") return { claim: c, changed: false };
  const claim = await move(c.id, ["paid"], accept ? { status: "done", closed_at: new Date().toISOString() } : { status: "not_received" });
  const holder = await kasHolder();
  if (holder.id !== me.id) {
    await sendTo(holder, accept
      ? `✅ ${esc(memberName(me))} sudah menerima <b>${rupiah(c.amount)}</b> untuk ${esc(c.title)}. Klaim selesai.`
      : `⚠️ ${esc(memberName(me))} belum menerima <b>${rupiah(c.amount)}</b> untuk ${esc(c.title)}. Cek lagi transfernya, lalu kirim ulang buktinya di app.`, accept ? undefined : btn("Cek klaim"));
  }
  if (c.claimant_id !== me.id && c.claimant_id !== holder.id) {
    const who = must(await db.from("members").select("*").eq("id", c.claimant_id).single()) as Member;
    await sendTo(who, `${accept ? "✅" : "⚠️"} ${esc(memberName(me))} ${accept ? "sudah" : "belum"} menerima <b>${rupiah(c.amount)}</b> untuk ${esc(c.title)}.`);
  }
  return { claim, changed: true };
}

// ---------- draft tagihan ----------
const parseRows = (text: string): RawRow[] => {
  let x: unknown; try { x = JSON.parse(text); } catch { x = null; }
  return (Array.isArray(x) ? x : []).slice(0, 100).map((r) => ({ name: str(r?.name, 60), amount: money(r?.amount), detail: str(r?.detail, 300) })).filter((r) => r.name);
};
async function draftReview(d: Draft) {
  const members = await everyone();
  const aliases = must(await db.from("member_aliases").select("alias,member_id")) as { alias: string; member_id: string }[];
  const since = new Date(Date.now() - 400 * 864e5).toISOString();
  const bills = must(await db.from("bills").select("*").gte("created_at", since)) as (Bill & { created_at: string })[];
  const items = bills.length ? must(await db.from("bill_items").select("bill_id,debtor_id,amount").in("bill_id", bills.map((b) => b.id))) as { bill_id: string; debtor_id: string; amount: number }[] : [];
  const sent = must(await db.from("bill_drafts").select("*").eq("status", "sent")) as Draft[];
  const past: PastBill[] = bills.map((b) => {
    const src = sent.find((s) => s.bill_id === b.id);
    const its = items.filter((i) => i.bill_id === b.id);
    // Draft menyimpan bagian penalang juga; tagihan biasa tidak.
    const rows = src ? reviewBill({ kind: b.kind, title: "", total: 1, rows: parseRows(src.rows), members, aliases, creditorId: b.creditor_id, creditorHasBank: true, past: [], shotUsed: null }).rows
      : its.map((i) => ({ member_id: i.debtor_id, amount: i.amount }));
    return { title: b.title, kind: b.kind, total: rows.reduce((a, r) => a + r.amount, 0), day: fmtDate(wibDay(b.created_at)), key: splitKey(rows) };
  });
  const shot = d.shot_hash ? sent.find((s) => s.shot_hash === d.shot_hash && s.id !== d.id) : undefined;
  return reviewBill({
    kind: d.kind, title: d.title, total: d.total, rows: parseRows(d.rows), members, aliases, creditorId: d.creditor_id,
    creditorHasBank: !!bankLine(members.find((m) => m.id === d.creditor_id)), past, shotUsed: shot?.title ?? null,
  });
}
async function ownDraft(me: Member, id: unknown) {
  const d = must(await db.from("bill_drafts").select("*").eq("id", str(id, 64)).eq("created_by", me.id).maybeSingle()) as Draft | null;
  if (!d) throw new HttpError(404, "Tagihan yang ditahan tidak ditemukan.");
  if (d.status !== "review") throw new HttpError(409, d.status === "sent" ? "Tagihan ini sudah dijalankan." : d.status === "waiting" ? "Tagihan ini sedang menunggu persetujuan penerima." : "Tagihan ini sudah dibatalkan.");
  return d;
}
const draftOut = async (d: Draft) => ({ ...d, rows: parseRows(d.rows), has_shot: !!d.shot_path, shot_path: undefined, creditor_name: memberName((await everyone()).find((m) => m.id === d.creditor_id)), review: await draftReview(d) });

/** Uang masuk = iuran kas yang sudah di-approve; uang keluar = klaim yang sudah ditransfer. */
async function ledger() {
  const bills = must(await db.from("bills").select("*").eq("kind", "kas").order("created_at", { ascending: false })) as (Bill & { created_at: string })[];
  const items = bills.length ? must(await db.from("bill_items").select("bill_id,debtor_id,amount,status,paid_at").in("bill_id", bills.map((b) => b.id))) as
    { bill_id: string; debtor_id: string; amount: number; status: string; paid_at: string | null }[] : [];
  const out = must(await db.from("claims").select("*").in("status", OUT).order("paid_at")) as Claim[];
  return { bills, items, out };
}

type Deps = {
  notifyDebtors: (bill: Bill, debts: { debtor_id: string; total: number; detail?: string }[]) => Promise<void>;
};
// deno-lint-ignore no-explicit-any
export function kasHandlers(deps: Deps): Record<string, (me: Member, b: any) => Promise<unknown>> {
  const claimOut = (byId: Map<string, Member>, me: Member, holder: Member) => (c: Claim) => ({
    ...c, receipt_path: undefined, payout_path: undefined, receipt_hash: undefined, has_payout: !!c.payout_path, mine: c.claimant_id === me.id, to_confirm: c.status === "paid" && confirmerId(c) === me.id,
    payee_other: !c.payee_id, payee_self: c.payee_id === c.claimant_id, payee_label: payeeName(c, byId),
    ...(c.claimant_id === me.id || holder.id === me.id ? {} : { payee_bank: null, payee_account: null }),
    claimant_name: memberName(byId.get(c.claimant_id)),
    // Nomor rekening anggota lain hanya untuk pemegang kas.
    bank: holder.id === me.id || !c.payee_id || c.payee_id === me.id ? (c.payee_id || c.claimant_id === me.id || holder.id === me.id ? payeeText(c, byId) : null) : null,
  });
  async function runDraft(d: Draft, from: "review" | "waiting", by: Member, checked: boolean, quiet = by.id) {
    const { bill, debts } = await sql.begin(async (tx) => {
      // Satu kunci untuk semua "Jalankan": pemeriksaan dobel dan pembuatan tagihan tidak bisa disela.
      await tx`select pg_advisory_xact_lock(hashtext('date-draft-run'))`;
      const [cur] = await tx`select status from date.bill_drafts where id = ${d.id}`;
      if (cur?.status !== from) throw new HttpError(409, "Tagihan ini sudah dijalankan.");
      const r = await draftReview(d);
      if (!r.can_run) throw new HttpError(400, r.issues.find((i) => i.level === "error")!.text);
      if (r.issues.length && !checked) throw new HttpError(400, "Centang dulu bahwa peringatannya sudah kamu cek.");
      const lock = await tx`update date.bill_drafts set status = 'sent', decided_at = now() where id = ${d.id} and status = ${from} returning id`;
      if (!lock.length) throw new HttpError(409, "Tagihan ini sudah dijalankan.");
      const [bill] = await tx`insert into date.bills ${tx({ kind: d.kind, title: d.title, creditor_id: d.creditor_id, due_date: d.due_date, created_by: by.id, receipt_path: d.shot_path })} returning *`;
      const debts = r.rows.filter((x) => !x.own).map((x) => ({ debtor_id: x.member_id!, total: x.amount, detail: x.detail }));
      await tx`insert into date.bill_items ${tx(debts.map((x) => ({ bill_id: bill.id, debtor_id: x.debtor_id, amount: x.total, detail: x.detail || null })))}`;
      await tx`update date.bill_drafts set bill_id = ${bill.id} where id = ${d.id}`;
      return { bill: bill as unknown as Bill, debts };
    });
    await deps.notifyDebtors(bill, debts.filter((x) => x.debtor_id !== quiet));
    return { ok: true, count: debts.length };
  }
  const view = async (c: Claim, me: Member) => claimOut(new Map((await everyone()).map((m) => [m.id, m])), me, await kasHolder())(c);
  return {
    async "kas.home"(me) {
      const holder = await kasHolder(), byId = new Map((await everyone()).map((m) => [m.id, m]));
      const mineOrTodo = (must(await db.from("claims").select("*").neq("status", "cancelled").order("created_at", { ascending: false }).limit(200)) as Claim[])
        .filter((c) => c.claimant_id === me.id || (OUT.includes(c.status) && c.payee_id === me.id) || (LIVE.includes(c.status) && (holder.id === me.id || isLead(me))));
      const drafts = must(await db.from("bill_drafts").select("*").eq("created_by", me.id).in("status", ["review", "waiting"]).order("created_at", { ascending: false })) as Draft[];
      const approvals = must(await db.from("bill_drafts").select("*").eq("creditor_id", me.id).eq("status", "waiting").order("created_at")) as Draft[];
      const from = new Date(Date.now() - 45 * 864e5).toISOString(), to = new Date(Date.now() + 8 * 864e5).toISOString();
      const events = must(await db.from("events").select("*").eq("status", "scheduled").gte("starts_at", from).lte("starts_at", to).order("starts_at", { ascending: false })) as EventRow[];
      const c = await kasConf(), l = await ledger();
      return {
        holder: { id: holder.id, name: memberName(holder), me: holder.id === me.id }, my_bank: bankLine(me),
        saldo: c.opening + l.items.filter((i) => i.status === "paid").reduce((a, i) => a + i.amount, 0) - l.out.reduce((a, x) => a + x.amount, 0),
        claims: mineOrTodo.map(claimOut(byId, me, holder)),
        drafts: drafts.map((d) => ({ id: d.id, kind: d.kind, title: d.title, total: d.total, created_at: d.created_at, status: d.status, reason: d.reason, creditor_name: memberName(byId.get(d.creditor_id)) })),
        approvals: approvals.map((d) => ({ id: d.id, kind: d.kind, title: d.title, total: d.total, by: memberName(byId.get(d.created_by)) })),
        payees: [...byId.values()].filter(isActive).map((m) => ({ id: m.id, name: memberName(m), has_bank: !!bankLine(m) })),
        events: events.filter((e) => e.kind === "date" || e.kind === "hangout").map((e) => ({ id: e.id, title: e.title, starts_at: e.starts_at })),
      };
    },

    /** Simpan klaim dalam keadaan ditahan, lalu kembalikan hasil pemeriksaan. Belum ada yang dikabari. */
    async "claims.save"(me, b) {
      const g = reader(b);
      const old = str(g("id"), 64) ? await ownClaim(me, g("id"), ["review", "needs_fix"]) : null;
      const category = ["snack", "kue", "lain"].includes(String(g("category"))) ? String(g("category")) as Claim["category"] : "lain";
      const amount = money(g("amount"));
      if (!amount) throw new HttpError(400, "Isi total sesuai struk.");
      if (amount > 1e8) throw new HttpError(400, "Nominal terlalu besar. Cek jumlah nolnya.");
      let event: EventRow | null = null, title = str(g("title"), 100);
      if (category === "snack") {
        event = must(await db.from("events").select("*").eq("id", str(g("event_id"), 64)).maybeSingle()) as EventRow | null;
        if (!event) throw new HttpError(400, "Pilih acaranya.");
        title = `Snack ${event.title}, ${fmtDate(wibDay(event.starts_at))}`.slice(0, 120);
      } else if (!title) throw new HttpError(400, category === "kue" ? "Isi siapa yang ulang tahun." : "Isi untuk keperluan apa.");
      else if (category === "kue" && !/^kue/i.test(title)) title = `Kue ulang tahun ${title}`;
      const file = g("file");
      const up = file instanceof File && file.size ? await upload(file, `claims/${me.id}`) : null;
      if (!up && !old) throw new HttpError(400, "Lampirkan foto atau screenshot struk.");
      const mode = String(g("payee") ?? "self");
      let payee: Record<string, string | null> = { payee_id: me.id, payee_name: null, payee_bank: null, payee_account: null };
      if (mode === "other") {
        payee = { payee_id: null, payee_name: str(g("payee_name"), 120), payee_bank: str(g("payee_bank"), 60), payee_account: str(g("payee_account"), 40) };
        if (!payee.payee_name || !payee.payee_bank || !/\d{5,}/.test(String(payee.payee_account).replace(/[\s.-]/g, ""))) throw new HttpError(400, "Lengkapi bank, nomor rekening, dan nama penerima.");
      } else if (mode !== "self" && mode !== me.id) {
        const m = must(await db.from("members").select("*").eq("id", mode).maybeSingle()) as Member | null;
        if (!m || !isActive(m)) throw new HttpError(400, "Penerima harus anggota aktif.");
        payee.payee_id = m.id;
      }
      const row = {
        ...payee, category, title, event_id: event?.id ?? null, amount, budget: await budgetFor(category, event), note: str(g("note"), 300) || null, status: "review",
        ...(up ? { receipt_path: up.path, receipt_hash: hashOf(g("hash")) } : {}),
      };
      let c: Claim;
      try {
        c = old ? await move(old.id, ["review", "needs_fix"], row) : must(await db.from("claims").insert({ ...row, claimant_id: me.id }).select("*").single()) as Claim;
      } catch (e) { if (up) await drop(up.path); throw e; }
      if (up && old) await drop(old.receipt_path);
      return { claim: await view(c, me), review: await claimReview(c) };
    },
    async "claims.review"(me, b) {
      const c = await ownClaim(me, b.id, ["review", "needs_fix"]);
      return { claim: await view(c, me), review: await claimReview(c) };
    },
    async "claims.run"(me, b) {
      const c = await ownClaim(me, b.id, ["review"]);
      const r = await claimReview(c);
      if (!r.can_run) throw new HttpError(400, r.issues.find((i) => i.level === "error")!.text);
      if (r.issues.length && b.checked !== true) throw new HttpError(400, "Centang dulu bahwa peringatannya sudah kamu cek.");
      const holder = await kasHolder();
      const claim = await move(c.id, ["review"], { status: "submitted", submitted_at: new Date().toISOString(), reason: null });
      if (holder.id !== me.id) {
        const byId = new Map((await everyone()).map((m) => [m.id, m]));
        await sendTo(holder, [`🧾 <b>Klaim baru, perlu dibayar</b>`, `${esc(memberName(me))}: ${esc(c.title)}, <b>${rupiah(c.amount)}</b>`,
          c.payee_id === me.id ? "" : `Dibayarkan ke: <b>${esc(payeeName(c, byId))}</b>`, `Rekening: <code>${esc(payeeText(c, byId))}</code>`, ...r.issues.map((i) => `⚠️ ${esc(i.text)}`), c.note ? `Catatan: ${esc(c.note)}` : ""].filter(Boolean).join("\n"), btn("Cek struk dan bayar"));
      }
      return { claim };
    },
    async "claims.cancel"(me, b) {
      const c = await ownClaim(me, b.id, ["review", "needs_fix", "submitted"]);
      await move(c.id, ["review", "needs_fix", "submitted"], { status: "cancelled", closed_at: new Date().toISOString() });
      return { ok: true };
    },
    /** Pemegang kas: setujui dan kirim bukti transfer dalam satu langkah. */
    async "claims.pay"(me, b) {
      const g = reader(b), holder = await kasHolder();
      if (holder.id !== me.id) throw new HttpError(403, "Hanya pemegang kas yang bisa membayar klaim.");
      const c = must(await db.from("claims").select("*").eq("id", str(g("id"), 64)).maybeSingle()) as Claim | null;
      if (!c) throw new HttpError(404, "Klaim tidak ditemukan.");
      if (!["submitted", "not_received"].includes(c.status)) throw new HttpError(409, "Klaim ini sudah diproses. Muat ulang app.");
      const up = await upload(g("file"), `payouts/${confirmerId(c)}`), now = new Date().toISOString(), self = confirmerId(c) === me.id;
      let claim: Claim;
      try {
        claim = await move(c.id, ["submitted", "not_received"], { status: self ? "done" : "paid", payout_path: up.path, paid_by: me.id, paid_at: c.paid_at ?? now, closed_at: self ? now : null });
      } catch (e) { await drop(up.path); throw e; }
      if (c.payout_path) await drop(c.payout_path);
      if (!self) {
        const to = must(await db.from("members").select("*").eq("id", confirmerId(c)).single()) as Member;
        const kb = { inline_keyboard: [[{ text: "✅ Sudah masuk", callback_data: `k:${c.id}:ok` }, { text: "❌ Belum masuk", callback_data: `k:${c.id}:no` }]] };
        const what = `<b>${esc(c.title)}</b> sudah ditransfer <b>${rupiah(c.amount)}</b> oleh ${esc(memberName(me))}`;
        const text = c.payee_id ? `💸 Klaim ${what}.\nCek rekeningmu ya, sudah masuk?` : `💸 Klaimmu ${what} ke ${esc(c.payee_name)}.\nTanyakan ke penerimanya ya, sudah masuk?`;
        const r = await tgPhoto(to.telegram_id, up.file, text, kb);
        if (!r.ok) await sendTo(to, text, kb);
      }
      if (c.claimant_id !== confirmerId(c) && c.claimant_id !== me.id) { // pengaju ikut dapat buktinya
        const by = must(await db.from("members").select("*").eq("id", c.claimant_id).single()) as Member;
        const text = `💸 Klaim yang kamu ajukan, <b>${esc(c.title)}</b> <b>${rupiah(c.amount)}</b>, sudah ditransfer ke penerimanya.`;
        if (!(await tgPhoto(by.telegram_id, up.file, text)).ok) await sendTo(by, text);
      }
      return { claim };
    },
    async "claims.return"(me, b) {
      if ((await kasHolder()).id !== me.id) throw new HttpError(403, "Hanya pemegang kas yang bisa mengembalikan klaim.");
      const reason = str(b.reason, 300);
      if (!reason) throw new HttpError(400, "Tulis apa yang perlu diperbaiki.");
      const c = await move(str(b.id, 64), ["submitted"], { status: "needs_fix", reason });
      if (c.claimant_id !== me.id) {
        const to = must(await db.from("members").select("*").eq("id", c.claimant_id).single()) as Member;
        await sendTo(to, `✏️ Klaim <b>${esc(c.title)}</b> (${rupiah(c.amount)}) perlu diperbaiki.\n${esc(memberName(me))}: “${esc(reason)}”`, btn("Perbaiki klaim"));
      }
      return { ok: true };
    },
    async "claims.confirm"(me, b) {
      const r = await confirmClaim(str(b.id, 64), me, b.accept !== false);
      return { ok: true, changed: r.changed, status: r.claim.status };
    },
    /** Struk klaim yang sudah dibayar terbuka untuk semua (pertanggungjawaban); bukti transfer hanya untuk yang terlibat. */
    async "claims.image"(me, b) {
      const c = must(await db.from("claims").select("*").eq("id", str(b.id, 64)).maybeSingle()) as Claim | null;
      if (!c) throw new HttpError(404, "Klaim tidak ditemukan.");
      const part = c.claimant_id === me.id || (c.payee_id === me.id && OUT.includes(c.status)) || (LIVE.includes(c.status) && (isLead(me) || (await kasHolder()).id === me.id));
      const payout = b.which === "payout";
      if (!part && (payout || !OUT.includes(c.status))) throw new HttpError(403, "Kamu tidak punya akses ke gambar ini.");
      const path = payout ? c.payout_path : c.receipt_path;
      if (!path) throw new HttpError(404, "Gambar belum ada.");
      const { data, error } = await storage.from(BUCKET).createSignedUrl(path, 600);
      if (error) throw new HttpError(500, "Gagal membuka gambar. Coba lagi.");
      return { url: data.signedUrl };
    },

    // ---------- tagihan dari teks ----------
    async "drafts.save"(me, b) {
      const g = reader(b);
      const old = str(g("id"), 64) ? await ownDraft(me, g("id")) : null, wanted = str(g("creditor_id"), 64) || me.id;
      if (wanted !== me.id && !(await everyone()).some((m) => m.id === wanted && isActive(m))) throw new HttpError(400, "Penerima harus anggota aktif.");
      const kind = ["patungan", "kas", "piutang"].includes(String(g("kind"))) ? String(g("kind")) : "patungan";
      if (kind === "kas" && !isLead(me)) throw new HttpError(403, "Tagihan uang kas hanya bisa dibuat Date Leader dan Core Team.");
      const title = str(g("title"), 120);
      if (!title) throw new HttpError(400, "Isi judul tagihan.");
      const rows = parseRows(String(g("rows") ?? "[]"));
      if (!rows.length) throw new HttpError(400, "Belum ada nama dan nominal yang terbaca.");
      const due = str(g("due_date"), 10);
      const file = g("file"), up = file instanceof File && file.size ? await upload(file, `drafts/${me.id}`) : null;
      const row = {
        kind, title, creditor_id: kind === "kas" ? (await kasHolder()).id : wanted, reason: null,
        due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, total: money(g("total")), rows: JSON.stringify(rows),
        ...(up ? { shot_path: up.path, shot_hash: hashOf(g("hash")) } : {}),
      };
      const d = must(old ? await db.from("bill_drafts").update(row).eq("id", old.id).select("*").single()
        : await db.from("bill_drafts").insert({ ...row, created_by: me.id }).select("*").single()) as Draft;
      if (up && old) await drop(old.shot_path);
      return { draft: await draftOut(d) };
    },
    async "drafts.get"(me, b) { return { draft: await draftOut(await ownDraft(me, b.id)) }; },
    async "drafts.cancel"(me, b) {
      const d = must(await db.from("bill_drafts").select("*").eq("id", str(b.id, 64)).eq("created_by", me.id).in("status", ["review", "waiting"]).maybeSingle()) as Draft | null;
      if (!d) throw new HttpError(409, "Tagihan ini sudah diproses.");
      must(await db.from("bill_drafts").update({ status: "cancelled", decided_at: new Date().toISOString(), shot_path: null }).eq("id", d.id).in("status", ["review", "waiting"]));
      await drop(d.shot_path);
      return { ok: true };
    },
    async "drafts.run"(me, b) {
      const d = await ownDraft(me, b.id);
      if (d.creditor_id === me.id || isLead(me)) return await runDraft(d, "review", me, b.checked === true);
      // Membantu menghitung untuk orang lain: penerima menyetujui dulu, baru yang lain ditagih.
      const r = await draftReview(d);
      if (!r.can_run) throw new HttpError(400, r.issues.find((i) => i.level === "error")!.text);
      if (r.issues.length && b.checked !== true) throw new HttpError(400, "Centang dulu bahwa peringatannya sudah kamu cek.");
      const up = must(await db.from("bill_drafts").update({ status: "waiting" }).eq("id", d.id).eq("status", "review").select("id")) as unknown[];
      if (!up.length) throw new HttpError(409, "Tagihan ini sudah diproses.");
      const cr = must(await db.from("members").select("*").eq("id", d.creditor_id).single()) as Member;
      await sendTo(cr, [`🧮 <b>${esc(memberName(me))} menghitungkan tagihan untukmu</b>`, `${esc(d.title)}, total ${rupiah(d.total)}. Yang lain akan diminta transfer ke rekeningmu.`, "",
        ...r.rows.map((x) => `• ${esc(x.member)}: ${rupiah(x.amount)}${x.detail ? ` (${esc(x.detail)})` : ""}${x.own ? " · bagianmu" : ""}`), ...r.issues.map((i) => `⚠️ ${esc(i.text)}`), "", "Kirim tagihannya?"].join("\n").slice(0, 4000),
        { inline_keyboard: [[{ text: "✅ Setuju, kirim", callback_data: `p:${d.id}:ok` }, { text: "❌ Belum benar", callback_data: `p:${d.id}:no` }]] });
      return { ok: true, waiting: true, creditor_name: memberName(cr) };
    },
    /** Penerima melihat tagihan yang menunggu persetujuannya. */
    async "drafts.peek"(me, b) {
      const d = must(await db.from("bill_drafts").select("*").eq("id", str(b.id, 64)).eq("creditor_id", me.id).eq("status", "waiting").maybeSingle()) as Draft | null;
      if (!d) throw new HttpError(409, "Tagihan ini sudah diproses.");
      return { draft: { ...await draftOut(d), by: memberName((await everyone()).find((m) => m.id === d.created_by)) } };
    },
    async "drafts.answer"(me, b) {
      const d = must(await db.from("bill_drafts").select("*").eq("id", str(b.id, 64)).eq("creditor_id", me.id).maybeSingle()) as Draft | null;
      if (!d) throw new HttpError(404, "Tagihan tidak ditemukan.");
      if (d.status !== "waiting") throw new HttpError(409, "Tagihan ini sudah diproses.");
      const by = must(await db.from("members").select("*").eq("id", d.created_by).single()) as Member;
      if (b.accept !== false) {
        const r = await runDraft(d, "waiting", by, true, me.id);
        await sendTo(by, `✅ ${esc(memberName(me))} menyetujui <b>${esc(d.title)}</b>. Tagihan terkirim ke ${r.count} orang.`);
        return r;
      }
      const reason = str(b.reason, 300) || null;
      const up = must(await db.from("bill_drafts").update({ status: "review", reason: reason ?? "Belum disetujui penerima" }).eq("id", d.id).eq("status", "waiting").select("id")) as unknown[];
      if (!up.length) throw new HttpError(409, "Tagihan ini sudah diproses.");
      await sendTo(by, `✏️ ${esc(memberName(me))} belum menyetujui <b>${esc(d.title)}</b>.${reason ? `\n“${esc(reason)}”` : ""}\nPerbaiki, lalu jalankan lagi.`, btn("Perbaiki"));
      return { ok: true, count: 0 };
    },

    /** Laporan kas per bulan, terbuka untuk semua anggota aktif. Nama yang belum bayar hanya untuk DL/CT dan pemegang kas. */
    async "kas.report"(me, b) {
      const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(str(b.month, 7)) ? str(b.month, 7) : todayWIB().slice(0, 7);
      const { bills, items, out } = await ledger(), conf = await kasConf(), holder = await kasHolder();
      const byId = new Map((await everyone()).map((m) => [m.id, m]));
      const mOf = (iso: string | null) => (iso ? wibDay(iso).slice(0, 7) : "");
      const paid = items.filter((i) => i.status === "paid");
      const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);
      const inNow = paid.filter((i) => mOf(i.paid_at) === month), outNow = out.filter((c) => mOf(c.paid_at) === month);
      const opening = conf.opening + sum(paid.filter((i) => mOf(i.paid_at) < month)) - sum(out.filter((c) => mOf(c.paid_at) < month));
      const see = isLead(me) || holder.id === me.id;
      const seen: Record<string, number> = {}; // budget per acara dipakai bersama
      return {
        month, holder: memberName(holder), opening, in: sum(inNow), out: sum(outNow), closing: opening + sum(inNow) - sum(outNow),
        income: bills.map((x) => ({ title: x.title, count: inNow.filter((i) => i.bill_id === x.id).length, amount: sum(inNow.filter((i) => i.bill_id === x.id)) })).filter((x) => x.count),
        dues: bills.filter((x) => mOf(x.created_at) <= month).slice(0, 4).map((x) => {
          const its = items.filter((i) => i.bill_id === x.id);
          return { title: x.title, paid: its.filter((i) => i.status === "paid").length, total: its.length, ...(see ? { unpaid: its.filter((i) => i.status !== "paid").map((i) => memberName(byId.get(i.debtor_id))) } : {}) };
        }),
        expenses: outNow.map((c) => {
          const k = c.event_id ? `${c.category}:${c.event_id}` : c.id, before = seen[k] ?? 0;
          seen[k] = before + c.amount;
          return { id: c.id, title: c.title, amount: c.amount, day: wibDay(c.paid_at!), who: memberName(byId.get(c.claimant_id)), payee: c.payee_id === c.claimant_id ? null : payeeName(c, byId), over: c.budget ? Math.max(0, seen[k] - Math.max(c.budget, before)) : 0 };
        }),
      };
    },
  };
}

/** Sekali sehari jam 08.00: klaim yang belum dibayar, transfer yang belum dijawab, dan yang masih ditahan. */
export async function kasReminders(dryRun: boolean, day: string) {
  const act = (await everyone()).filter(isActive), byId = new Map(act.map((m) => [m.id, m]));
  const claims = must(await db.from("claims").select("*").in("status", ["review", "submitted", "needs_fix", "paid", "not_received"]).order("created_at")) as Claim[];
  const drafts = must(await db.from("bill_drafts").select("*").in("status", ["review", "waiting"])) as Draft[];
  const holder = claims.length || drafts.length ? await kasHolder() : null;
  const lines = new Map<string, string[]>();
  const add = (id: string, l: string) => lines.set(id, [...(lines.get(id) ?? []), l]);
  for (const c of claims) {
    const what = `${esc(c.title)}, ${rupiah(c.amount)}`;
    if (c.status === "submitted") add(holder!.id, `💸 Bayar klaim ${esc(memberName(byId.get(c.claimant_id)))}: ${what}`);
    if (c.status === "not_received") add(holder!.id, `⚠️ ${esc(payeeName(c, byId))} belum menerima: ${what}`);
    if (c.status === "paid") add(confirmerId(c), `💰 Sudah masuk belum? ${what}`);
    if (c.status === "needs_fix") add(c.claimant_id, `✏️ Klaim perlu diperbaiki: ${what}`);
    if (c.status === "review") add(c.claimant_id, `⏸ Klaim masih ditahan, belum dijalankan: ${what}`);
  }
  for (const d of drafts) if (d.status === "waiting") add(d.creditor_id, `🧮 Setujui tagihan yang dihitungkan ${esc(memberName(byId.get(d.created_by)))}: ${esc(d.title)}`);
  else add(d.created_by, `⏸ Tagihan masih ditahan, belum dijalankan: ${esc(d.title)}`);
  const res = { sent: 0, preview: [] as { to: string; text: string }[] };
  for (const [id, ls] of lines) {
    const m = byId.get(id);
    if (!m || !m.notify_enabled) continue;
    const text = `<b>Uang kas dan tagihan</b>\n${ls.join("\n")}`;
    if (dryRun) { res.preview.push({ to: m.first_name, text }); continue; }
    if ((await db.from("notification_log").insert({ member_id: id, slot: "klaim", day })).error) continue; // sudah dikirim hari ini
    if ((await sendTo(m, text, btn("Buka app"))).ok) res.sent++;
    else await db.from("notification_log").delete().match({ member_id: id, slot: "klaim", day });
  }
  return res;
}
