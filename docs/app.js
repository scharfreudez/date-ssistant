/* DATE-ssistant — Telegram Mini App (vanilla JS, tanpa build step) */
(() => {
  "use strict";
  const TG = window.Telegram && window.Telegram.WebApp;
  const CFG = window.DATE_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const view = $("#view");

  const CATS = [
    { key: "karier", ico: "💼", label: "Karier & Profesional" },
    { key: "keuangan", ico: "💰", label: "Keuangan & Investasi" },
    { key: "kesehatan", ico: "🩺", label: "Kesehatan" },
    { key: "pengembangan", ico: "🌱", label: "Pengembangan Diri & Hobi" },
    { key: "relasi", ico: "🤝", label: "Relasi & Keluarga" },
    { key: "gaya_hidup", ico: "✨", label: "Gaya Hidup & Pengalaman" },
  ];
  const KIND = { patungan: "Patungan", kas: "Uang Kas", piutang: "Piutang", date: "DATE", hangout: "Hangout" };
  const thisYear = new Date().getFullYear();

  const state = {
    tab: "home", home: null, members: null, bills: null, events: null, notes: null,
    moneySeg: "pay", resSeg: "mine", resYear: new Date().getMonth() >= 10 ? thisYear + 1 : thisYear,
    resolutions: null, noteQuery: "", showPast: false, openEvent: null,
  };

  // ---------- util ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
  const fmtDT = (iso) => {
    const d = new Date(iso);
    const day = d.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short" });
    const t = d.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day}, ${t} WIB`;
  };
  const fmtD = (ymd) => ymd ? new Date(ymd + "T12:00:00+07:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";
  const wibParts = (iso) => {
    const d = new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString();
    return { date: d.slice(0, 10), time: d.slice(11, 16) };
  };
  const haptic = (t = "light") => { try { TG.HapticFeedback.impactOccurred(t); } catch (_) { /* noop */ } };
  const notifyHaptic = (t) => { try { TG.HapticFeedback.notificationOccurred(t); } catch (_) { /* noop */ } };

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.add("hidden"), 2600);
  }
  function confirmBox(msg) {
    return new Promise((res) => {
      try { TG.showConfirm(msg, (ok) => res(!!ok)); } catch (_) { res(window.confirm(msg)); }
    });
  }
  function openLink(url) {
    try { TG.openLink(url); } catch (_) { window.open(url, "_blank"); }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Disalin"); } catch (_) { toast(text); }
  }

  // ---------- API ----------
  async function api(action, data = {}) {
    const r = await fetch(CFG.apiUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-init-data": TG.initData },
      body: JSON.stringify({ action, ...data }),
    });
    const j = await r.json().catch(() => ({ error: "Respon server tidak valid" }));
    if (!r.ok) throw new Error(j.error || "Gagal");
    return j;
  }
  async function apiForm(fd) {
    const r = await fetch(CFG.apiUrl, { method: "POST", headers: { "x-telegram-init-data": TG.initData }, body: fd });
    const j = await r.json().catch(() => ({ error: "Respon server tidak valid" }));
    if (!r.ok) throw new Error(j.error || "Gagal");
    return j;
  }
  async function run(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { notifyHaptic("error"); toast(e.message); throw e; } finally { if (btn) btn.disabled = false; }
  }

  // ---------- sheet ----------
  function openSheet(title, html, mount) {
    $("#sheet-title").textContent = title;
    $("#sheet-body").innerHTML = html;
    $("#sheet").classList.remove("hidden");
    if (mount) mount($("#sheet-body"));
  }
  function closeSheet() { $("#sheet").classList.add("hidden"); $("#sheet-body").innerHTML = ""; }
  $("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });

  // ---------- data loaders ----------
  const load = {
    home: async () => (state.home = await api("home")),
    members: async () => (state.members = state.members || await api("members.list")),
    bills: async () => (state.bills = await api("bills.list")),
    events: async () => (state.events = await api("events.list")),
    notes: async () => (state.notes = await api("notes.list")),
    resolutions: async () => (state.resolutions = await api("resolutions.list", { year: state.resYear })),
  };
  const me = () => state.home && state.home.me;

  // ---------- render dispatcher ----------
  async function show(tab, { reload = true } = {}) {
    state.tab = tab;
    document.querySelectorAll("#tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    const needs = { home: "home", money: "bills", events: "events", notes: "notes", resolutions: "resolutions" }[tab];
    if (reload || !state[needs]) {
      if (!state[needs]) view.innerHTML = `<div class="loading">Memuat…</div>`;
      try { await load[needs](); } catch (e) { view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    }
    render();
  }
  function render() {
    const fn = { home: renderHome, money: renderMoney, events: renderEvents, notes: renderNotes, resolutions: renderResolutions }[state.tab];
    view.innerHTML = fn();
    window.scrollTo({ top: 0 });
  }
  const rerender = () => { const y = window.scrollY; view.innerHTML = ({ home: renderHome, money: renderMoney, events: renderEvents, notes: renderNotes, resolutions: renderResolutions })[state.tab](); window.scrollTo({ top: y }); };

  // =====================================================================
  // BERANDA
  // =====================================================================
  function renderHome() {
    const { me: m, pending: p } = state.home;
    const unpaid = p.outstanding.filter((i) => i.status === "unpaid");
    const waiting = p.outstanding.filter((i) => i.status === "submitted");
    const allClear = !unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !p.todayHadir.length;
    let h = "";

    if (!m.bot_started) {
      h += `<div class="banner"><b>Aktifkan notifikasi.</b> Izinkan bot mengirim pesan supaya pengingat jam 08.00 &amp; 18.00 masuk.
        <div class="actions"><button class="btn primary sm" data-act="enable-notif">Aktifkan</button></div></div>`;
    }
    if (allClear) {
      h += `<div class="card empty"><div class="big">🎉</div>Semua beres. Tidak ada outstanding atau acara yang perlu dikonfirmasi.</div>`;
    }

    if (p.todayHadir.length) {
      h += `<div class="section-title">Hari ini</div>`;
      h += p.todayHadir.map((e) => `<div class="card"><div class="title">${esc(e.title)}</div>
        <div class="meta">${fmtDT(e.starts_at)}${e.location ? " · " + esc(e.location) : ""}</div>
        ${absenUrl(e) ? `<div class="actions"><button class="btn primary sm" data-act="absen" data-url="${esc(absenUrl(e))}">📝 Absen di myJPCC</button></div>` : ""}</div>`).join("");
    }

    if (p.unconfirmed.length) {
      h += `<div class="section-title">Konfirmasi kehadiran</div>`;
      h += p.unconfirmed.map((e) => `<div class="card">
        <div class="row between"><div class="grow"><span class="pill accent">${KIND[e.kind]}</span>
          <div class="title" style="margin-top:4px">${esc(e.title)}</div>
          <div class="meta">${fmtDT(e.starts_at)}${e.location ? " · " + esc(e.location) : ""}</div></div></div>
        <div class="actions"><button class="btn primary sm" data-act="rsvp" data-id="${e.id}" data-status="hadir">✅ Hadir</button>
          <button class="btn sm" data-act="rsvp" data-id="${e.id}" data-status="tidak">Tidak bisa</button></div></div>`).join("");
    }

    if (unpaid.length || waiting.length) {
      h += `<div class="section-title">Outstanding yang perlu ditransfer <button class="btn ghost sm" data-goto="money">Lihat semua</button></div>`;
      h += `<div class="card flat">`;
      if (unpaid.length) h += `<div class="list-item"><div class="meta">Total belum ditransfer</div><div class="big-number">${rp(p.outstandingUnpaidTotal)}</div></div>`;
      h += p.outstanding.map((i) => `<div class="list-item row">
        <div class="grow"><div class="title ellipsis">${esc(i.title)}</div>
          <div class="meta">ke ${esc(i.creditor_name)}${i.due_date ? " · sebelum " + fmtD(i.due_date) : ""}</div></div>
        <div style="text-align:right"><div class="amount">${rp(i.amount)}</div>
          ${i.status === "submitted" ? `<span class="pill warn">Menunggu konfirmasi</span>` : `<button class="btn sm" data-act="upload" data-id="${i.id}">Upload bukti</button>`}</div></div>`).join("");
      h += `</div>`;
    }

    if (p.toVerify.length) {
      h += `<div class="section-title">Bukti transfer menunggu konfirmasimu</div><div class="card flat">`;
      h += p.toVerify.map((i) => `<div class="list-item row"><div class="grow"><div class="title">${esc(i.debtor_name)}</div>
        <div class="meta ellipsis">${esc(i.title)}</div></div><div class="amount">${rp(i.amount)}</div>
        <button class="btn sm" data-act="review" data-id="${i.id}">Cek</button></div>`).join("");
      h += `</div>`;
    }

    h += `<div class="section-title">Profil</div><div class="card">
      <div class="row between"><div><div class="title">${esc(m.name)}${m.is_admin ? ' <span class="pill accent">Admin</span>' : ""}</div>
        <div class="meta">Telegram ID: <span class="copy" data-act="copy" data-text="${m.telegram_id}">${m.telegram_id}</span></div></div></div>
      <div class="list-item" style="padding:10px 0 0;margin-top:10px">
        <div class="meta">Rekening untuk menerima transfer</div>
        <div class="row between"><div class="grow pre">${m.bank_info ? esc(m.bank_info) : '<span class="meta">Belum diisi</span>'}</div>
          <button class="btn sm" data-act="edit-bank">Ubah</button></div></div>
      <label class="check" style="margin-top:6px"><input type="checkbox" data-act="toggle-notif" ${m.notify_enabled ? "checked" : ""}/>
        <span>Terima pengingat 08.00 &amp; 18.00 WIB</span></label></div>`;
    return h;
  }
  const absenUrl = (e) => e.absen_url || CFG.myjpccUrl || "";

  // =====================================================================
  // OUTSTANDING / KEUANGAN
  // =====================================================================
  const statusPill = (s) => s === "paid" ? `<span class="pill ok">Lunas</span>` : s === "submitted" ? `<span class="pill warn">Menunggu konfirmasi</span>` : `<span class="pill danger">Belum ditransfer</span>`;

  function renderMoney() {
    const b = state.bills;
    const pending = b.toPay.filter((i) => i.status !== "paid");
    let h = `<div class="seg"><button data-seg="pay" class="${state.moneySeg === "pay" ? "active" : ""}">Perlu ditransfer (${pending.length})</button>
      <button data-seg="managed" class="${state.moneySeg === "managed" ? "active" : ""}">Tagihan saya (${b.managed.filter((x) => !x.closed).length})</button></div>`;

    if (state.moneySeg === "pay") {
      if (!b.toPay.length) h += `<div class="empty"><div class="big">🙌</div>Tidak ada outstanding.</div>`;
      h += b.toPay.map((i) => `<div class="card">
        <div class="row between"><div class="grow"><span class="pill">${KIND[i.bill.kind]}</span>
          <div class="title" style="margin-top:4px">${esc(i.bill.title)}</div>
          <div class="meta">ke ${esc(i.creditor_name)}${i.bill.due_date ? " · sebelum " + fmtD(i.bill.due_date) : ""}</div></div>
          <div style="text-align:right"><div class="amount">${rp(i.amount)}</div>${statusPill(i.status)}</div></div>
        ${i.bill.description ? `<div class="meta pre" style="margin-top:6px">${esc(i.bill.description)}</div>` : ""}
        ${i.bank && i.status !== "paid" ? `<div style="margin-top:8px" class="meta">Rekening: <span class="copy" data-act="copy" data-text="${esc(i.bank)}">${esc(i.bank)}</span></div>` : ""}
        <div class="actions">
          ${i.status === "unpaid" ? `<button class="btn primary sm" data-act="upload" data-id="${i.id}">Upload bukti transfer</button>` : ""}
          ${i.status === "submitted" ? `<button class="btn sm" data-act="upload" data-id="${i.id}">Ganti bukti</button>` : ""}
          ${i.has_proof ? `<button class="btn ghost sm" data-act="proof" data-id="${i.id}">Lihat bukti</button>` : ""}
        </div></div>`).join("");
    } else {
      if (!b.managed.length) h += `<div class="empty">Belum ada tagihan. Buat patungan atau catat piutang lewat tombol di bawah.</div>`;
      h += b.managed.map((bill) => {
        const total = bill.items.reduce((a, i) => a + Number(i.amount), 0);
        const paid = bill.items.filter((i) => i.status === "paid").reduce((a, i) => a + Number(i.amount), 0);
        return `<div class="card flat"><div class="list-item">
          <div class="row between"><div class="grow"><span class="pill">${KIND[bill.kind]}</span> ${bill.closed ? '<span class="pill ok">Selesai</span>' : ""}
            <div class="title" style="margin-top:4px">${esc(bill.title)}</div>
            <div class="meta">${bill.creditor_name ? "Penerima: " + esc(bill.creditor_name) : ""}${bill.due_date ? " · sebelum " + fmtD(bill.due_date) : ""}</div></div>
            <div style="text-align:right"><div class="amount">${rp(paid)} / ${rp(total)}</div><div class="meta">terkumpul</div></div></div></div>
          ${bill.items.map((i) => `<div class="list-item row"><div class="grow"><div class="ellipsis">${esc(i.debtor_name)}</div>${statusPill(i.status)}</div>
            <div class="amount">${rp(i.amount)}</div>
            <div class="row" style="gap:4px">
              ${i.has_proof ? `<button class="btn ghost sm" data-act="proof" data-id="${i.id}" data-review="${i.status === "submitted" ? 1 : ""}">Bukti</button>` : ""}
              ${i.status === "submitted" ? `<button class="btn primary sm" data-act="confirm" data-id="${i.id}" data-accept="1">Terima</button>` : ""}
              ${i.status === "unpaid" ? `<button class="btn sm" data-act="confirm" data-id="${i.id}" data-accept="1" data-ask="1">Tandai lunas</button>` : ""}
            </div></div>`).join("")}
          <div class="list-item"><button class="btn ghost sm" data-act="delete-bill" data-id="${bill.id}" style="color:var(--danger)">Hapus tagihan</button></div></div>`;
      }).join("");
    }
    h += `<button class="fab" data-act="new-bill">+ Tagihan</button>`;
    return h;
  }

  async function compressImage(file) {
    try {
      const img = await createImageBitmap(file);
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
      return blob ? new File([blob], "bukti.jpg", { type: "image/jpeg" }) : file;
    } catch (_) { return file; }
  }

  function uploadSheet(itemId) {
    openSheet("Upload bukti transfer", `
      <label class="field"><span>Foto / screenshot bukti transfer</span><input type="file" accept="image/*" id="proof-file"/></label>
      <img id="proof-preview" class="proof-img hidden" alt=""/>
      <label class="field" style="margin-top:12px"><span>Catatan (opsional)</span><input type="text" id="proof-note" maxlength="300" placeholder="mis. transfer dari BCA a.n. …"/></label>
      <button class="btn primary block" id="proof-send" disabled>Kirim bukti</button>`, (el) => {
      let file = null;
      $("#proof-file", el).addEventListener("change", async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        file = await compressImage(f);
        const img = $("#proof-preview", el);
        img.src = URL.createObjectURL(file); img.classList.remove("hidden");
        $("#proof-send", el).disabled = false;
      });
      $("#proof-send", el).addEventListener("click", (e) => run(e.target, async () => {
        const fd = new FormData();
        fd.append("action", "items.submit_proof");
        fd.append("item_id", itemId);
        fd.append("note", $("#proof-note", el).value);
        fd.append("file", file);
        await apiForm(fd);
        notifyHaptic("success");
        closeSheet(); toast("Bukti terkirim. Menunggu konfirmasi penerima.");
        await refreshAfterMoney();
      }));
    });
  }

  async function refreshAfterMoney() {
    if (state.tab === "money") { await load.bills(); rerender(); load.home().catch(() => {}); }
    else { await load.home(); rerender(); state.bills = null; }
  }

  async function proofSheet(itemId, review) {
    const { url } = await api("items.proof_url", { item_id: itemId });
    openSheet("Bukti transfer", `<img class="proof-img" src="${esc(url)}" alt="Bukti transfer"/>
      ${review ? `<div class="actions"><button class="btn primary" data-act="confirm" data-id="${itemId}" data-accept="1">✅ Sudah diterima</button>
        <button class="btn danger" data-act="confirm" data-id="${itemId}" data-accept="0">Belum masuk</button></div>` : ""}`);
  }

  async function newBillSheet() {
    const members = await load.members();
    const m = me();
    const others = members.filter((x) => x.id !== m.id);
    openSheet("Buat tagihan", `
      <label class="field"><span>Jenis</span><select id="b-kind">
        <option value="patungan">Patungan</option><option value="piutang">Piutang (orang lain berhutang ke saya)</option>
        ${m.is_admin ? `<option value="kas">Uang Kas</option>` : ""}</select></label>
      <label class="field"><span>Judul</span><input type="text" id="b-title" maxlength="120" placeholder="mis. Patungan kado ulang tahun Andi"/></label>
      <label class="field"><span>Keterangan (opsional)</span><textarea id="b-desc" maxlength="1000" style="min-height:60px"></textarea></label>
      <div class="two"><label class="field"><span>Transfer sebelum</span><input type="date" id="b-due"/></label>
        ${m.is_admin ? `<label class="field"><span>Penerima dana</span><select id="b-creditor">${members.map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : "<div></div>"}</div>
      <label class="field"><span>Rekening tujuan</span><input type="text" id="b-bank" maxlength="300" value="${esc(m.bank_info || "")}" placeholder="mis. BCA 1234567890 a.n. Budi"/></label>
      <div class="section-title" style="margin-top:4px">Anggota &amp; nominal <button class="btn ghost sm" id="b-all">Pilih semua</button></div>
      <div class="card" style="background:var(--bg);padding:8px 12px">
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-total" placeholder="Total (Rp)"/>
          <button class="btn sm" id="b-split">Bagi rata</button></div>
        <label class="check" style="padding:0 0 6px"><input type="checkbox" id="b-incl"/><span>Saya ikut menanggung (hitung saya dalam bagi rata)</span></label>
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-each" placeholder="Nominal sama per orang"/>
          <button class="btn sm" id="b-same">Isi semua</button></div>
        <div id="b-members">${others.map((x) => `<div class="member-row"><input type="checkbox" data-mid="${x.id}"/>
          <span class="ellipsis">${esc(x.name)}</span><input type="number" inputmode="numeric" data-amt="${x.id}" placeholder="0"/></div>`).join("")}</div>
        <div class="row between" style="padding-top:8px;border-top:1px solid var(--line)"><span class="meta">Total tagihan</span><b id="b-sum">Rp0</b></div>
      </div>
      <button class="btn primary block" id="b-save">Simpan &amp; kabari anggota</button>`, (el) => {
      const rows = () => [...el.querySelectorAll("[data-mid]")];
      const checked = () => rows().filter((c) => c.checked);
      const amt = (id) => el.querySelector(`[data-amt="${id}"]`);
      const sum = () => { $("#b-sum", el).textContent = rp(checked().reduce((a, c) => a + (Number(amt(c.dataset.mid).value) || 0), 0)); };
      el.addEventListener("input", (e) => {
        if (e.target.dataset.amt && Number(e.target.value) > 0) el.querySelector(`[data-mid="${e.target.dataset.amt}"]`).checked = true;
        sum();
      });
      el.addEventListener("change", sum);
      $("#b-all", el).onclick = () => { const all = rows().every((c) => c.checked); rows().forEach((c) => (c.checked = !all)); sum(); };
      $("#b-split", el).onclick = () => {
        const total = Number($("#b-total", el).value); const sel = checked();
        if (!total || !sel.length) return toast("Isi total dan pilih anggota dulu");
        const n = sel.length + ($("#b-incl", el).checked ? 1 : 0);
        const each = Math.ceil(total / n);
        sel.forEach((c) => (amt(c.dataset.mid).value = each)); sum();
      };
      $("#b-same", el).onclick = () => {
        const v = Number($("#b-each", el).value); const sel = checked();
        if (!v || !sel.length) return toast("Isi nominal dan pilih anggota dulu");
        sel.forEach((c) => (amt(c.dataset.mid).value = v)); sum();
      };
      $("#b-kind", el).onchange = (e) => {
        if (e.target.value === "kas" && !$("#b-title", el).value) {
          const mon = new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
          $("#b-title", el).value = `Uang kas ${mon}`;
        }
      };
      $("#b-save", el).onclick = (e) => run(e.target, async () => {
        const items = checked().map((c) => ({ debtor_id: c.dataset.mid, amount: Number(amt(c.dataset.mid).value) }));
        if (items.some((i) => !(i.amount > 0))) throw new Error("Ada anggota terpilih dengan nominal kosong");
        await api("bills.create", {
          kind: $("#b-kind", el).value, title: $("#b-title", el).value, description: $("#b-desc", el).value,
          due_date: $("#b-due", el).value, bank_info: $("#b-bank", el).value,
          creditor_id: $("#b-creditor", el) ? $("#b-creditor", el).value : undefined, items,
        });
        notifyHaptic("success"); closeSheet(); toast("Tagihan dibuat & anggota dikabari");
        state.moneySeg = "managed"; await load.bills(); rerender();
      });
    });
  }

  // =====================================================================
  // ACARA
  // =====================================================================
  function eventCard(e, isAdmin, total) {
    const cancelled = e.status === "cancelled";
    const past = new Date(e.starts_at).getTime() + 6 * 3600e3 < Date.now();
    const open = state.openEvent === e.id;
    const link = absenUrl(e);
    return `<div class="card">
      <div class="row between"><div class="grow">
        <span class="pill accent">${KIND[e.kind]}</span> ${cancelled ? '<span class="pill danger">Dibatalkan</span>' : ""}
        ${e.my_status === "hadir" ? '<span class="pill ok">Kamu hadir</span>' : e.my_status === "tidak" ? '<span class="pill">Kamu tidak hadir</span>' : (!cancelled && !past ? '<span class="pill warn">Belum konfirmasi</span>' : "")}
        <div class="title ${cancelled ? "strike" : ""}" style="margin-top:4px">${esc(e.title)}</div>
        <div class="meta">${fmtDT(e.starts_at)}${e.location ? " · " + esc(e.location) : ""}</div></div></div>
      ${e.description ? `<div class="meta pre" style="margin-top:6px">${esc(e.description)}</div>` : ""}
      <button class="btn ghost sm" style="padding-left:0;margin-top:4px" data-act="toggle-att" data-id="${e.id}">
        ${e.hadir.length} hadir · ${e.tidak.length} tidak · ${e.belum.length} belum ${open ? "▴" : "▾"}</button>
      ${open ? `<div class="names"><b>Hadir:</b> ${e.hadir.map(esc).join(", ") || "-"}<br>
        <b>Tidak:</b> ${e.tidak.map((t) => esc(t.name) + (t.reason ? ` (${esc(t.reason)})` : "")).join(", ") || "-"}<br>
        <b>Belum:</b> ${e.belum.map(esc).join(", ") || "-"}</div>` : ""}
      ${!cancelled && !past ? `<div class="actions">
        <button class="btn sm ${e.my_status === "hadir" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="hadir">✅ Hadir</button>
        <button class="btn sm ${e.my_status === "tidak" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="tidak" data-ask="1">Tidak bisa</button>
        ${e.my_status === "hadir" && link ? `<button class="btn primary sm" data-act="absen" data-url="${esc(link)}">📝 Absen myJPCC</button>` : ""}
      </div>` : ""}
      ${isAdmin ? `<div class="actions" style="border-top:1px solid var(--line);padding-top:8px">
        ${!cancelled ? `<button class="btn ghost sm" data-act="edit-event" data-id="${e.id}">Edit</button>` : ""}
        <button class="btn ghost sm" data-act="repeat-event" data-id="${e.id}">Ulangi +7 hari</button>
        ${!cancelled && !past ? `<button class="btn ghost sm" data-act="cancel-event" data-id="${e.id}" style="color:var(--danger)">Batalkan</button>` : ""}
        <button class="btn ghost sm" data-act="delete-event" data-id="${e.id}" style="color:var(--danger)">Hapus</button></div>` : ""}
    </div>`;
  }

  function renderEvents() {
    const isAdmin = me().is_admin;
    const now = Date.now();
    const evs = state.events.events;
    const upcoming = evs.filter((e) => new Date(e.starts_at).getTime() + 6 * 3600e3 >= now);
    const past = evs.filter((e) => new Date(e.starts_at).getTime() + 6 * 3600e3 < now).reverse();
    let h = `<div class="section-title">Akan datang</div>`;
    h += upcoming.length ? upcoming.map((e) => eventCard(e, isAdmin)).join("") : `<div class="empty">Belum ada acara terjadwal.</div>`;
    if (past.length) {
      h += `<div class="section-title">30 hari terakhir <button class="btn ghost sm" data-act="toggle-past">${state.showPast ? "Sembunyikan" : "Tampilkan"}</button></div>`;
      if (state.showPast) h += past.map((e) => eventCard(e, isAdmin)).join("");
    }
    if (isAdmin) h += `<button class="fab" data-act="new-event">+ Acara</button>`;
    return h;
  }

  function nextWeekday(dow) { // dow: 0=Min … 5=Jum
    const d = new Date(Date.now() + 7 * 3600e3);
    const add = (dow - d.getUTCDay() + 7) % 7 || 7;
    d.setUTCDate(d.getUTCDate() + add);
    return d.toISOString().slice(0, 10);
  }

  function eventSheet(ev) {
    const p = ev ? wibParts(ev.starts_at) : { date: nextWeekday(5), time: "19:30" };
    openSheet(ev ? "Edit acara" : "Buat acara", `
      <div class="seg" id="e-kind"><button data-k="date" class="${!ev || ev.kind === "date" ? "active" : ""}">DATE mingguan</button>
        <button data-k="hangout" class="${ev && ev.kind === "hangout" ? "active" : ""}">Hangout</button></div>
      <label class="field"><span>Judul</span><input type="text" id="e-title" maxlength="120" value="${esc(ev ? ev.title : "DATE Mingguan")}"/></label>
      <div class="two"><label class="field"><span>Tanggal</span><input type="date" id="e-date" value="${p.date}"/></label>
        <label class="field"><span>Jam (WIB)</span><input type="time" id="e-time" value="${p.time}"/></label></div>
      <label class="field"><span>Lokasi</span><input type="text" id="e-loc" maxlength="200" value="${esc(ev ? ev.location || "" : "")}"/></label>
      <label class="field"><span>Keterangan (opsional)</span><textarea id="e-desc" maxlength="1000" style="min-height:60px">${esc(ev ? ev.description || "" : "")}</textarea></label>
      <label class="field"><span>Link absen myJPCC ${CFG.myjpccUrl ? "(kosongkan = link default)" : ""}</span><input type="url" id="e-absen" maxlength="500" placeholder="https://…" value="${esc(ev ? ev.absen_url || "" : "")}"/></label>
      <label class="check"><input type="checkbox" id="e-bc" ${ev ? "" : "checked"}/><span>${ev ? "Kabari ulang semua anggota" : "Kirim undangan ke semua anggota sekarang"}</span></label>
      <button class="btn primary block" id="e-save">${ev ? "Simpan" : "Buat acara"}</button>`, (el) => {
      let kind = ev ? ev.kind : "date";
      el.querySelectorAll("#e-kind button").forEach((b) => (b.onclick = () => {
        kind = b.dataset.k;
        el.querySelectorAll("#e-kind button").forEach((x) => x.classList.toggle("active", x === b));
        const t = $("#e-title", el);
        if (!ev && (t.value === "DATE Mingguan" || t.value === "Hangout")) t.value = kind === "date" ? "DATE Mingguan" : "Hangout";
      }));
      $("#e-save", el).onclick = (e) => run(e.target, async () => {
        const date = $("#e-date", el).value, time = $("#e-time", el).value;
        if (!date || !time) throw new Error("Tanggal dan jam wajib diisi");
        const payload = {
          kind, title: $("#e-title", el).value, starts_at: `${date}T${time}:00+07:00`,
          location: $("#e-loc", el).value, description: $("#e-desc", el).value, absen_url: $("#e-absen", el).value,
          broadcast: $("#e-bc", el).checked,
        };
        const r = ev ? await api("events.update", { ...payload, id: ev.id }) : await api("events.create", payload);
        notifyHaptic("success"); closeSheet();
        toast(r.sent ? `Tersimpan · undangan terkirim ke ${r.sent} orang` : "Tersimpan");
        await load.events(); rerender();
      });
    });
  }

  // =====================================================================
  // RESOLUSI
  // =====================================================================
  function renderResolutions() {
    const rows = state.resolutions;
    const myId = me().id;
    const mine = rows.filter((r) => r.member_id === myId);
    const adoptedSrc = new Set(mine.map((r) => r.adopted_from).filter(Boolean));
    const adoptCount = rows.reduce((m, r) => (r.adopted_from && m.set(r.adopted_from, (m.get(r.adopted_from) || 0) + 1), m), new Map());
    const byId = new Map(rows.map((r) => [r.id, r]));
    const years = [thisYear - 1, thisYear, thisYear + 1];

    let h = `<div class="row between" style="margin:2px 2px 4px"><div class="title">Resolusi ${state.resYear}</div>
      <select id="res-year" style="width:auto;padding:6px 10px">${years.map((y) => `<option ${y === state.resYear ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      <div class="seg"><button data-rseg="mine" class="${state.resSeg === "mine" ? "active" : ""}">Punyaku (${mine.length})</button>
      <button data-rseg="all" class="${state.resSeg === "all" ? "active" : ""}">Semua orang</button></div>`;

    if (state.resSeg === "mine") {
      const done = mine.filter((r) => r.done).length;
      if (mine.length) h += `<div class="meta" style="margin:0 4px 8px">${done} dari ${mine.length} tercapai</div>`;
      h += CATS.map((c) => {
        const items = mine.filter((r) => r.category === c.key);
        return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}</div>
          ${items.map((r) => `<div class="res-item"><input type="checkbox" data-act="res-done" data-id="${r.id}" ${r.done ? "checked" : ""}/>
            <div class="grow"><div class="pre ${r.done ? "strike" : ""}">${esc(r.content)}</div>
              ${r.adopted_from ? `<div class="meta">diambil dari ${esc(byId.get(r.adopted_from)?.author || "anggota lain")}</div>` : ""}</div>
            <button class="btn ghost sm" data-act="res-edit" data-id="${r.id}">Ubah</button></div>`).join("")}
          <div class="add-row"><input type="text" maxlength="500" placeholder="Tulis resolusi…" data-newres="${c.key}"/>
            <button class="btn sm" data-act="res-add" data-cat="${c.key}">Tambah</button></div></div>`;
      }).join("");
    } else {
      const others = rows.filter((r) => r.member_id !== myId);
      if (!rows.length) h += `<div class="empty">Belum ada yang menulis resolusi ${state.resYear}.</div>`;
      h += CATS.map((c) => {
        const items = rows.filter((r) => r.category === c.key && !r.adopted_from);
        if (!items.length) return "";
        return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}</div>
          ${items.map((r) => {
            const own = r.member_id === myId;
            const n = adoptCount.get(r.id) || 0;
            return `<div class="res-item"><div class="grow"><div class="pre">${esc(r.content)}</div>
              <div class="meta">${own ? "Kamu" : esc(r.author)}${n ? ` · diambil ${n} orang` : ""}</div></div>
              ${own ? "" : adoptedSrc.has(r.id) ? `<span class="pill ok">Sudah diambil</span>` : `<button class="btn sm" data-act="res-adopt" data-id="${r.id}">+ Ambil</button>`}</div>`;
          }).join("")}</div>`;
      }).join("");
      if (rows.length && !others.length) h += `<div class="meta" style="text-align:center">Belum ada resolusi dari anggota lain.</div>`;
    }
    return h;
  }

  // =====================================================================
  // NOTES
  // =====================================================================
  function renderNotes() {
    const q = state.noteQuery.toLowerCase();
    const notes = state.notes.filter((n) => !q || (n.title + " " + n.body).toLowerCase().includes(q));
    let h = `<input type="search" id="note-q" placeholder="Cari catatan…" value="${esc(state.noteQuery)}" style="margin:4px 0 10px"/>
      <div class="meta" style="margin:0 4px 8px">Catatan pribadi — hanya kamu yang bisa melihat.</div>`;
    h += notes.length ? notes.map((n) => `<div class="card" data-act="open-note" data-id="${n.id}" style="cursor:pointer">
      <div class="row between"><div class="title ellipsis grow">${n.pinned ? "📌 " : ""}${esc(n.title || "Tanpa judul")}</div>
        <span class="meta">${new Date(n.updated_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span></div>
      ${n.body ? `<div class="meta" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(n.body)}</div>` : ""}</div>`).join("")
      : `<div class="empty">${q ? "Tidak ada yang cocok." : "Belum ada catatan."}</div>`;
    h += `<button class="fab" data-act="open-note">+ Catatan</button>`;
    return h;
  }

  function noteSheet(note) {
    openSheet(note ? "Catatan" : "Catatan baru", `
      <label class="field"><span>Judul</span><input type="text" id="n-title" maxlength="200" value="${esc(note ? note.title : "")}"/></label>
      <label class="field"><span>Isi</span><textarea id="n-body" style="min-height:220px">${esc(note ? note.body : "")}</textarea></label>
      <label class="check"><input type="checkbox" id="n-pin" ${note && note.pinned ? "checked" : ""}/><span>Sematkan di atas</span></label>
      <button class="btn primary block" id="n-save">Simpan</button>
      ${note ? `<button class="btn danger block" id="n-del" style="margin-top:8px">Hapus</button>` : ""}`, (el) => {
      $("#n-save", el).onclick = (e) => run(e.target, async () => {
        await api("notes.save", { id: note && note.id, title: $("#n-title", el).value, body: $("#n-body", el).value, pinned: $("#n-pin", el).checked });
        closeSheet(); toast("Tersimpan"); await load.notes(); rerender();
      });
      if (note) $("#n-del", el).onclick = (e) => run(e.target, async () => {
        if (!(await confirmBox("Hapus catatan ini?"))) return;
        await api("notes.delete", { id: note.id }); closeSheet(); await load.notes(); rerender();
      });
    });
  }

  // =====================================================================
  // EVENT DELEGATION
  // =====================================================================
  document.addEventListener("click", async (e) => {
    const tabBtn = e.target.closest("#tabbar button");
    if (tabBtn) { haptic(); return show(tabBtn.dataset.tab); }
    const go = e.target.closest("[data-goto]");
    if (go) return show(go.dataset.goto);
    const seg = e.target.closest("[data-seg]");
    if (seg) { state.moneySeg = seg.dataset.seg; return rerender(); }
    const rseg = e.target.closest("[data-rseg]");
    if (rseg) { state.resSeg = rseg.dataset.rseg; return rerender(); }

    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT") return;
    const { act, id } = el.dataset;
    try {
      switch (act) {
        case "copy": return copy(el.dataset.text);
        case "absen": return openLink(el.dataset.url);
        case "enable-notif":
          return run(el, async () => {
            const ask = () => new Promise((res) => { try { TG.requestWriteAccess((ok) => res(ok)); } catch (_) { res(true); } });
            await ask();
            const r = await api("bot.ping");
            if (r.ok) { toast("Notifikasi aktif. Cek chat bot."); await load.home(); rerender(); }
            else toast("Belum bisa kirim. Buka chat bot lalu ketik /start.");
          });
        case "edit-bank":
          return openSheet("Rekening penerima", `<label class="field"><span>Dipakai otomatis saat kamu buat tagihan</span>
            <textarea id="bank" maxlength="300" style="min-height:70px" placeholder="mis. BCA 1234567890 a.n. Budi">${esc(me().bank_info || "")}</textarea></label>
            <button class="btn primary block" id="bank-save">Simpan</button>`, (s) => {
            $("#bank-save", s).onclick = (ev) => run(ev.target, async () => {
              await api("profile.update", { bank_info: $("#bank", s).value }); closeSheet(); await load.home(); rerender();
            });
          });
        case "rsvp":
          return run(el, async () => {
            let reason = null;
            if (el.dataset.status === "tidak" && el.dataset.ask) reason = window.prompt("Alasan (opsional):", "") ?? null;
            const r = await api("rsvp.set", { event_id: id, status: el.dataset.status, reason });
            notifyHaptic("success");
            const link = r.absen_url || CFG.myjpccUrl;
            if (el.dataset.status === "hadir" && link && (await confirmBox("Tercatat hadir ✅\nLanjut isi absen di myJPCC sekarang?"))) openLink(link);
            else toast(el.dataset.status === "hadir" ? "Tercatat hadir ✅" : "Tercatat tidak hadir");
            if (state.tab === "events") await load.events(); else await load.home();
            rerender();
          });
        case "upload": return uploadSheet(id);
        case "proof": return run(el, () => proofSheet(id, !!el.dataset.review));
        case "review": return run(el, () => proofSheet(id, true));
        case "confirm":
          return run(el, async () => {
            const accept = el.dataset.accept === "1";
            if (el.dataset.ask && !(await confirmBox("Tandai lunas tanpa bukti transfer?"))) return;
            await api("items.confirm", { item_id: id, accept });
            notifyHaptic("success"); closeSheet(); toast(accept ? "Tercatat lunas" : "Pengirim diminta upload ulang");
            await refreshAfterMoney();
          });
        case "delete-bill":
          if (!(await confirmBox("Hapus tagihan ini beserta semua bukti transfernya?"))) return;
          return run(el, async () => { await api("bills.delete", { id }); await load.bills(); rerender(); });
        case "new-bill": return run(el, newBillSheet);
        case "toggle-att": state.openEvent = state.openEvent === id ? null : id; return rerender();
        case "toggle-past": state.showPast = !state.showPast; return rerender();
        case "new-event": return eventSheet(null);
        case "edit-event": return eventSheet(state.events.events.find((x) => x.id === id));
        case "repeat-event":
          if (!(await confirmBox("Buat acara yang sama 7 hari setelahnya dan kirim undangan?"))) return;
          return run(el, async () => { const r = await api("events.repeat", { id }); toast(`Dibuat · undangan ke ${r.sent} orang`); await load.events(); rerender(); });
        case "cancel-event": {
          if (!(await confirmBox("Batalkan acara ini? Yang sudah konfirmasi hadir akan dikabari."))) return;
          const reason = window.prompt("Alasan pembatalan (opsional):", "") || "";
          return run(el, async () => { await api("events.cancel", { id, reason }); await load.events(); rerender(); });
        }
        case "delete-event":
          if (!(await confirmBox("Hapus acara ini permanen?"))) return;
          return run(el, async () => { await api("events.delete", { id }); await load.events(); rerender(); });
        case "res-add": {
          const input = view.querySelector(`[data-newres="${el.dataset.cat}"]`);
          if (!input.value.trim()) return input.focus();
          return run(el, async () => {
            await api("resolutions.save", { year: state.resYear, category: el.dataset.cat, content: input.value });
            await load.resolutions(); rerender();
          });
        }
        case "res-edit": {
          const r = state.resolutions.find((x) => x.id === id);
          return openSheet("Ubah resolusi", `<label class="field"><textarea id="r-text" maxlength="500">${esc(r.content)}</textarea></label>
            <button class="btn primary block" id="r-save">Simpan</button><button class="btn danger block" id="r-del" style="margin-top:8px">Hapus</button>`, (s) => {
            $("#r-save", s).onclick = (ev) => run(ev.target, async () => { await api("resolutions.save", { id, content: $("#r-text", s).value }); closeSheet(); await load.resolutions(); rerender(); });
            $("#r-del", s).onclick = (ev) => run(ev.target, async () => { await api("resolutions.delete", { id }); closeSheet(); await load.resolutions(); rerender(); });
          });
        }
        case "res-adopt":
          return run(el, async () => { await api("resolutions.adopt", { id }); notifyHaptic("success"); toast("Ditambahkan ke resolusimu"); await load.resolutions(); rerender(); });
        case "open-note": return noteSheet(id ? state.notes.find((n) => n.id === id) : null);
      }
    } catch (_) { /* sudah ditampilkan lewat toast */ }
  });

  document.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.id === "res-year") { state.resYear = Number(t.value); await load.resolutions(); return rerender(); }
    if (t.dataset.act === "toggle-notif") {
      try { await api("profile.update", { notify_enabled: t.checked }); toast(t.checked ? "Pengingat aktif" : "Pengingat dimatikan"); await load.home(); }
      catch (err) { t.checked = !t.checked; toast(err.message); }
    }
    if (t.dataset.act === "res-done") {
      try { await api("resolutions.toggle", { id: t.dataset.id, done: t.checked }); if (t.checked) notifyHaptic("success"); await load.resolutions(); rerender(); }
      catch (err) { t.checked = !t.checked; toast(err.message); }
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "note-q") {
      state.noteQuery = e.target.value;
      const pos = e.target.selectionStart;
      rerender();
      const q = $("#note-q"); q.focus(); q.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset.newres) view.querySelector(`[data-act="res-add"][data-cat="${e.target.dataset.newres}"]`).click();
  });
  $("#refresh").addEventListener("click", () => { haptic(); state.members = null; show(state.tab); });

  // ---------- boot ----------
  async function boot() {
    if (!TG || !TG.initData) {
      $("#greet").textContent = "";
      $("#tabbar").style.display = "none";
      view.innerHTML = `<div class="card empty"><div class="big">🔒</div><b>Buka lewat Telegram</b><br>
        DATE-ssistant hanya bisa dibuka dari bot Telegram komunitas (tombol <i>Buka App</i>), supaya login otomatis pakai akun Telegram-mu.</div>`;
      return;
    }
    TG.ready(); TG.expand();
    try { TG.setHeaderColor("secondary_bg_color"); } catch (_) { /* noop */ }
    if (!CFG.apiUrl || CFG.apiUrl.includes("<PROJECT_REF>")) {
      view.innerHTML = `<div class="empty">config.js belum diisi (apiUrl).</div>`;
      return;
    }
    try {
      await load.home();
      $("#greet").textContent = `Halo, ${me().name.split(" ")[0]} 👋`;
      const start = TG.initDataUnsafe && TG.initDataUnsafe.start_param;
      show(["money", "events", "resolutions", "notes"].includes(start) ? start : "home", { reload: false });
    } catch (e) {
      view.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
    }
  }
  boot();
})();
