/* Server tiruan untuk halaman uji coba: data di memori, aturan pemeriksaan memakai review.ts yang asli. */
(() => {
  const R = window.DATE_REVIEW, day = 864e5, iso = (d) => new Date(Date.now() + d * day).toISOString(), uid = () => "x" + Math.random().toString(36).slice(2, 10);
  const mk = (id, first_name, role, bank = true) => ({ id, first_name, last_name: null, username: null, role, status: "active", bot_started: true, bank: bank ? `BCA 123 456 78${id.slice(1).padStart(2, "0")} a.n. ${first_name}` : "" });
  const M = [mk("m1", "Ferdinand", "dl"), mk("m2", "Sari", "ct"), mk("m3", "Dewi", "dm"), mk("m4", "Andi", "dm"), mk("m5", "Budi", "dm"), mk("m6", "Citra", "dm")];
  const aliases = [{ alias: "fer", member_id: "m1" }];
  const who = () => M.find((m) => m.id === (window.DEMO_ME || "m3")), nm = (id) => M.find((m) => m.id === id).first_name;
  const lead = (m) => m.role === "dl" || m.role === "ct", HOLD = "m1";
  const svg = (t) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420"><rect width="320" height="420" fill="#fff"/><text x="24" y="60" font-family="sans-serif" font-size="20">${t}</text><text x="24" y="96" font-family="sans-serif" font-size="15" fill="#555">Gambar contoh</text></svg>`);
  const ev = [{ id: "e1", title: "DATE Mingguan", starts_at: iso(2), kind: "date" }, { id: "e2", title: "DATE Mingguan", starts_at: iso(-5), kind: "date" }];
  let bills = [], items = [], pays = [], claims = [], drafts = [];
  const bill = (kind, title, cr, rows, st = {}) => { const b = { id: uid(), kind, title, creditor_id: cr, created_by: cr, created_at: iso(-3), due_date: null, closed: false }; bills.push(b); rows.forEach(([d, a, detail]) => items.push({ id: uid(), bill_id: b.id, debtor_id: d, amount: a, detail, status: st[d] || "unpaid", paid_at: st[d] === "paid" ? iso(-1) : null, img: svg("Bukti transfer") })); return b; };
  bill("kas", "Iuran kas Jan–Mar 2027", HOLD, M.map((m) => [m.id, 150000]), { m1: "paid", m2: "paid", m4: "paid", m5: "paid" });
  bill("patungan", "Makan malam Bakmi", "m1", [["m3", 85000, "Bakmi ayam, es teh"], ["m4", 92500, "Bakmi bakso, jus jeruk"]]);
  claims.push({ id: uid(), claimant_id: "m4", payee_id: "m4", category: "snack", title: "Snack DATE Mingguan", event_id: "e2", amount: 95000, budget: 120000, note: null, status: "submitted", hash: "z", img: svg("Struk snack Rp95.000"), created_at: iso(-1) });
  const F = (d) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
  const LIVE = ["submitted", "paid", "not_received", "done"], OUT = ["paid", "not_received", "done"];
  const fail = (s, e) => { throw { s, e }; };
  const pName = (c) => c.payee_id ? nm(c.payee_id) : c.payee_name, pText = (c) => c.payee_id ? M.find((m) => m.id === c.payee_id).bank : `${c.payee_bank} ${c.payee_account} a.n. ${c.payee_name}`, conf = (c) => c.payee_id || c.claimant_id;
  const reviewClaim = (c) => R.reviewClaim({ category: c.category, amount: c.amount, event_id: c.event_id, hash: c.hash, budget: c.budget, payee: { mode: !c.payee_id ? "other" : c.payee_id === c.claimant_id ? "self" : "member", name: pName(c), text: pText(c), hasBank: true },
    others: claims.filter((x) => x.id !== c.id && LIVE.includes(x.status)).map((x) => ({ title: x.title, category: x.category, amount: x.amount, event_id: x.event_id, hash: x.hash, who: nm(x.claimant_id), day: F(x.created_at), days_ago: (Date.now() - new Date(x.created_at)) / day })) });
  const reviewDraft = (d) => R.reviewBill({ kind: d.kind, title: d.title, total: d.total, rows: d.rows, members: M, aliases, creditorId: d.creditor_id, creditorHasBank: true,
    past: bills.map((b) => { const its = b.src || items.filter((i) => i.bill_id === b.id).map((i) => ({ member_id: i.debtor_id, amount: i.amount })); return { title: b.title, kind: b.kind, total: its.reduce((a, x) => a + x.amount, 0), day: F(b.created_at), key: R.splitKey(its) }; }),
    shotUsed: (d.hash && (drafts.find((x) => x.id !== d.id && x.status === "sent" && x.hash === d.hash) || {}).title) || null });
  const claimOut = (c) => ({ ...c, img: undefined, payout: undefined, has_payout: !!c.payout, mine: c.claimant_id === who().id, to_confirm: c.status === "paid" && conf(c) === who().id, payee_self: c.payee_id === c.claimant_id, payee_other: !c.payee_id, payee_label: pName(c), claimant_name: nm(c.claimant_id), bank: who().id === HOLD || !c.payee_id || c.payee_id === who().id ? pText(c) : null });
  const saldo = () => items.filter((i) => i.status === "paid" && bills.find((b) => b.id === i.bill_id).kind === "kas").reduce((a, i) => a + i.amount, 0) - claims.filter((c) => OUT.includes(c.status)).reduce((a, c) => a + c.amount, 0);
  const own = (id, st) => { const c = claims.find((x) => x.id === id && x.claimant_id === who().id); if (!c || !st.includes(c.status)) fail(409, "Klaim ini sudah diproses."); return c; };
  const draft = (id) => drafts.find((d) => d.id === id && d.status === "review") || fail(409, "Tagihan ini sudah dijalankan.");
  const dOut = (d) => ({ ...d, hash: undefined, creditor_name: nm(d.creditor_id), review: reviewDraft(d) });
  const say = (id, t) => window.DEMO_NOTIF && window.DEMO_NOTIF(nm(id), t), rp = (n) => "Rp" + n.toLocaleString("id-ID");
  const send = (d) => { const r = reviewDraft(d); d.status = "sent"; const rows = r.rows.filter((x) => !x.own).map((x) => [x.member_id, x.amount, x.detail]), x = bill(d.kind, d.title, d.creditor_id, rows); x.created_at = iso(0); x.created_by = d.created_by; x.due_date = d.due_date; x.src = r.rows; rows.forEach(([m, a, k]) => m !== who().id && say(m, `Outstanding baru: ${d.title}, ${rp(a)}.${k ? ` Pesanan: ${k}.` : ""}`)); return { ok: true, count: rows.length }; };
  const url = (f) => f ? URL.createObjectURL(f) : null;
  const A = {
    home() {
      const me = who(), mine = items.filter((i) => i.debtor_id === me.id && i.status !== "paid"), B = (i) => bills.find((b) => b.id === i.bill_id);
      return { config: { weekly_day: 4 }, lead: lead(me) ? { pending_members: 0, plan: null } : null, me: { id: me.id, name: me.first_name, role: me.role, is_lead: lead(me), bot_started: true, notify_enabled: true, theme: "professional", bank: me.bank },
        pending: { outstanding: mine.map((i) => ({ id: i.id, amount: i.amount, status: i.status, title: B(i).title, kind: B(i).kind, due_date: null, creditor_name: nm(B(i).creditor_id) })), outstandingUnpaidTotal: mine.filter((i) => i.status === "unpaid").reduce((a, i) => a + i.amount, 0),
          unconfirmed: [], todayHadir: [], dutiesPending: [], dutiesToday: [], toVerify: items.filter((i) => i.status === "submitted" && B(i).creditor_id === me.id).map((i) => ({ id: i.id, amount: i.amount, title: B(i).title, debtor_name: nm(i.debtor_id) })) } };
    },
    "members.list": () => M.map((m) => ({ id: m.id, name: m.first_name, role: m.role, status: "active" })),
    "bills.list"() {
      const me = who(), B = (i) => bills.find((b) => b.id === i.bill_id);
      return { toPay: items.filter((i) => i.debtor_id === me.id).map((i) => ({ ...i, has_proof: i.status !== "unpaid", bill: B(i), creditor_id: B(i).creditor_id, creditor_name: nm(B(i).creditor_id), bank: M.find((m) => m.id === B(i).creditor_id).bank })),
        toApprove: pays.filter((p) => p.creditor_id === me.id && p.status === "submitted").map((p) => ({ ...p, debtor_name: nm(p.debtor_id), items: items.filter((i) => i.payment_id === p.id).map((i) => ({ title: B(i).title, amount: i.amount })) })),
        managed: bills.filter((b) => lead(me) || b.creditor_id === me.id || b.created_by === me.id).slice().reverse().map((b) => ({ ...b, src: undefined, mine: b.creditor_id === me.id, creditor_name: nm(b.creditor_id), items: items.filter((i) => i.bill_id === b.id).map((i) => ({ ...i, has_proof: i.status !== "unpaid", debtor_name: nm(i.debtor_id) })) })) };
    },
    "bills.detail"(b) { const x = bills.find((y) => y.id === b.id), all = items.filter((i) => i.bill_id === x.id), me = who(); return { bill: { ...x, src: undefined, creditor_name: nm(x.creditor_id), bank: M.find((m) => m.id === x.creditor_id).bank }, lines: [], people: all.filter((i) => x.kind !== "kas" || lead(me) || i.debtor_id === me.id).map((i) => ({ member_id: i.debtor_id, name: nm(i.debtor_id), items_amount: i.amount, total: i.amount, status: i.status, detail: i.detail })), receipt_url: null }; },
    "payments.submit"(b) { const ids = JSON.parse(b.item_ids), its = items.filter((i) => ids.includes(i.id)), cr = bills.find((x) => x.id === its[0].bill_id).creditor_id, p = { id: uid(), debtor_id: who().id, creditor_id: cr, amount: its.reduce((a, i) => a + i.amount, 0), note: b.note || null, status: "submitted", created_at: iso(0), img: url(b.file) }; pays.push(p); its.forEach((i) => { i.status = "submitted"; i.payment_id = p.id; }); say(cr, `${who().first_name} transfer ${rp(p.amount)}. Sudah masuk?`); return { ok: true }; },
    "payments.proof_url"(b) { const i = items.find((x) => x.id === b.item_id), p = pays.find((x) => x.id === (b.id || (i && i.payment_id))) || { amount: i.amount, status: "approved", img: i.img }; return { url: p.img, payment: { ...p, img: undefined, can_decide: p.creditor_id === who().id && p.status === "submitted" } }; },
    "payments.decide"(b) { const p = pays.find((x) => x.id === b.id); p.status = b.accept ? "approved" : "rejected"; items.filter((i) => i.payment_id === p.id).forEach((i) => { i.status = b.accept ? "paid" : "unpaid"; i.paid_at = b.accept ? iso(0) : null; }); say(p.debtor_id, b.accept ? `Transfer ${rp(p.amount)} sudah diterima.` : `Transfer ${rp(p.amount)} belum masuk. Cek lagi ya.`); return { ok: true }; },
    "items.mark_paid"(b) { const i = items.find((x) => x.id === b.id); i.status = "paid"; i.paid_at = iso(0); return { ok: true }; },
    "bills.delete"(b) { bills = bills.filter((x) => x.id !== b.id); items = items.filter((i) => i.bill_id !== b.id); return { ok: true }; },
    "bills.nudge": () => ({ sent: 1, total: 1 }),
    "kas.home"() { const me = who(); return { holder: { id: HOLD, name: nm(HOLD), me: me.id === HOLD }, my_bank: me.bank, saldo: saldo(), claims: claims.filter((c) => c.status !== "cancelled" && (c.claimant_id === me.id || (OUT.includes(c.status) && c.payee_id === me.id) || (LIVE.includes(c.status) && lead(me)))).slice().reverse().map(claimOut), drafts: drafts.filter((d) => d.created_by === me.id && ["review", "waiting"].includes(d.status)).map((d) => ({ ...d, rows: undefined, creditor_name: nm(d.creditor_id) })), approvals: drafts.filter((d) => d.creditor_id === me.id && d.status === "waiting").map((d) => ({ id: d.id, kind: d.kind, title: d.title, total: d.total, by: nm(d.created_by) })), payees: M.map((m) => ({ id: m.id, name: m.first_name, has_bank: true })), events: ev }; },
    "claims.save"(b) {
      const amount = Number(b.amount) || fail(400, "Isi total sesuai struk."), e = ev.find((x) => x.id === b.event_id), cat = b.category;
      if (cat !== "snack" && !b.title) fail(400, cat === "kue" ? "Isi siapa yang ulang tahun." : "Isi untuk keperluan apa.");
      const row = { category: cat, amount, event_id: cat === "snack" ? e.id : null, title: cat === "snack" ? `Snack ${e.title}, ${F(e.starts_at)}` : cat === "kue" ? `Kue ulang tahun ${b.title}` : b.title, budget: cat === "snack" ? M.length * 20000 : cat === "kue" ? 200000 : null, note: b.note || null, status: "review", payee_id: b.payee === "other" ? null : !b.payee || b.payee === "self" ? who().id : b.payee, payee_name: b.payee_name, payee_bank: b.payee_bank, payee_account: b.payee_account };
      if (b.payee === "other" && !(b.payee_name && b.payee_bank && b.payee_account)) fail(400, "Lengkapi bank, nomor rekening, dan nama penerima.");
      let c = b.id ? own(b.id, ["review", "needs_fix"]) : null;
      if (c) Object.assign(c, row); else claims.push(c = { id: uid(), claimant_id: who().id, created_at: iso(0), ...row });
      if (b.file) { c.img = url(b.file); c.hash = b.hash; }
      return { claim: claimOut(c), review: reviewClaim(c) };
    },
    "claims.review"(b) { const c = own(b.id, ["review", "needs_fix"]); return { claim: claimOut(c), review: reviewClaim(c) }; },
    "claims.run"(b) { const c = own(b.id, ["review"]); c.status = "submitted"; say(HOLD, `Klaim ${who().first_name}: ${c.title}, ${rp(c.amount)}. Perlu dibayar.`); return {}; },
    "claims.cancel"(b) { own(b.id, ["review", "needs_fix", "submitted"]).status = "cancelled"; return {}; },
    "claims.pay"(b) { const c = claims.find((x) => x.id === b.id); c.payout = url(b.file); c.paid_at ||= iso(0); const self = conf(c) === who().id; c.status = self ? "done" : "paid"; if (!self) say(conf(c), `Klaim ${rp(c.amount)} sudah ditransfer, bukti terlampir. Sudah masuk?`); return {}; },
    "claims.return"(b) { if (!b.reason) fail(400, "Tulis apa yang perlu diperbaiki."); const c = claims.find((x) => x.id === b.id); c.status = "needs_fix"; c.reason = b.reason; say(c.claimant_id, `Klaim perlu diperbaiki: ${b.reason}`); return {}; },
    "claims.confirm"(b) { const c = claims.find((x) => x.id === b.id); c.status = b.accept ? "done" : "not_received"; say(HOLD, b.accept ? `${who().first_name} sudah menerima ${rp(c.amount)}.` : `${who().first_name} belum menerima ${rp(c.amount)}. Cek lagi.`); return {}; },
    "claims.image"(b) { const c = claims.find((x) => x.id === b.id); return { url: b.which === "payout" ? c.payout : c.img }; },
    "drafts.save"(b) {
      const rows = JSON.parse(b.rows); if (!b.title) fail(400, "Isi judul tagihan."); if (!rows.length) fail(400, "Belum ada nama dan nominal yang terbaca.");
      let d = b.id ? draft(b.id) : null; if (!d) drafts.push(d = { id: uid(), created_by: who().id, status: "review", created_at: iso(0) });
      Object.assign(d, { kind: b.kind, title: b.title, total: Number(b.total) || 0, due_date: b.due_date || null, creditor_id: b.kind === "kas" ? HOLD : b.creditor_id || who().id, rows }); if (b.hash) d.hash = b.hash;
      return { draft: dOut(d) };
    },
    "drafts.get": (b) => ({ draft: dOut(draft(b.id)) }),
    "drafts.cancel"(b) { drafts.find((d) => d.id === b.id).status = "cancelled"; return {}; },
    "drafts.run"(b) { const d = draft(b.id), r = reviewDraft(d); if (!r.can_run) fail(400, r.issues[0].text); if (!lead(who()) && d.creditor_id !== who().id) { d.status = "waiting"; say(d.creditor_id, `${who().first_name} menghitungkan tagihan ${d.title} untukmu. Setujui?`); return { waiting: true, creditor_name: nm(d.creditor_id) }; } return send(d); },
    "drafts.peek"(b) { const d = drafts.find((x) => x.id === b.id); return { draft: { ...dOut(d), by: nm(d.created_by) } }; },
    "drafts.answer"(b) { const d = drafts.find((x) => x.id === b.id); if (b.accept) return send(d); d.status = "review"; d.reason = b.reason || "Belum disetujui penerima"; say(d.created_by, `${who().first_name} belum menyetujui ${d.title}.`); return { count: 0 }; },
    "kas.report"(b) {
      const wm = (t) => new Date(new Date(t).getTime() + 7 * 36e5).toISOString().slice(0, 7), month = b.month || wm(Date.now()), S = (x) => x.reduce((a, i) => a + i.amount, 0), kb = bills.filter((x) => x.kind === "kas"), pd = items.filter((i) => i.status === "paid" && kb.some((x) => x.id === i.bill_id)), out = claims.filter((c) => OUT.includes(c.status));
      const I = pd.filter((i) => wm(i.paid_at) === month), O = out.filter((c) => wm(c.paid_at) === month), opening = S(pd.filter((i) => wm(i.paid_at) < month)) - S(out.filter((c) => wm(c.paid_at) < month));
      return { month, holder: nm(HOLD), opening, in: S(I), out: S(O), closing: opening + S(I) - S(O), income: kb.map((x) => { const l = I.filter((i) => i.bill_id === x.id); return { title: x.title, count: l.length, amount: S(l) }; }).filter((x) => x.count),
        dues: kb.map((x) => { const l = items.filter((i) => i.bill_id === x.id); return { title: x.title, paid: l.filter((i) => i.status === "paid").length, total: l.length, unpaid: lead(who()) ? l.filter((i) => i.status !== "paid").map((i) => nm(i.debtor_id)) : undefined }; }),
        expenses: O.map((c) => ({ id: c.id, title: c.title, amount: c.amount, day: c.paid_at.slice(0, 10), who: nm(c.claimant_id), payee: c.payee_id === c.claimant_id ? null : pName(c), over: c.budget ? Math.max(0, c.amount - c.budget) : 0 })) };
    },
    "events.list": () => ({ events: [] }), "duties.list": () => ({ events: [], duties: [] }), "notes.list": () => [],
  };
  window.Telegram = { WebApp: { initData: "demo", initDataUnsafe: {}, ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, BackButton: { show() {}, hide() {}, onClick() {} }, HapticFeedback: { impactOccurred() {}, notificationOccurred() {} }, showConfirm(m, cb) { window.DEMO_CONFIRM ? window.DEMO_CONFIRM(m, cb) : cb(true); }, openLink() {} } };
  window.DATE_CONFIG = { apiUrl: "demo:", myjpccUrl: "" };
  window.fetch = async (_u, o) => {
    const b = o.body instanceof FormData ? Object.fromEntries(o.body.entries()) : JSON.parse(o.body);
    await new Promise((r) => setTimeout(r, 120));
    try { if (!A[b.action]) fail(400, "Bagian ini tidak tersedia di versi uji coba."); return new Response(JSON.stringify(A[b.action](b)), { status: 200 }); }
    catch (e) { if (!e.e) console.error(e); return new Response(JSON.stringify({ error: e.e || "Gagal di versi uji coba." }), { status: e.s || 500 }); }
  };
})();
