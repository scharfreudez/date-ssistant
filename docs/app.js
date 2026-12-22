/* DATE-ssistant — Telegram Mini App (vanilla JS, tanpa build step) */
(() => {
  "use strict";
  const CFG = Object.assign({ version: 18 }, window.DATE_CONFIG || {});
  const TG = window.Telegram && window.Telegram.WebApp;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const view = $("#view");
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // =====================================================================
  // TEMA (gaya dasar Lime: garis & bayangan diset di CSS memakai --ink)
  // =====================================================================
  const VARS = ["bg", "surface", "surface2", "text", "muted", "accent", "btnbg", "btnfg", "ink", "line", "focus",
    "hbg", "htext", "hmuted", "hborder", "logobg", "logofg", "ubg", "utext", "uhover", "uselbg", "uselfg", "danger"];
  const PILLS = ["okbg", "okfg", "warnbg", "warnfg", "dangerbg", "dangerfg", "accbg", "accfg", "neubg", "neufg"];
  const THEMES = {
    professional: { name: "Default - Professional", font: "Inter", hfont: "Inter", hw: 800, r: 14,
      c: ["#EEF1F6", "#FFFFFF", "#F6F8FB", "#0F1B2D", "#4A5568", "#1D4FB8", "#1D4FB8", "#FFFFFF", "#0F1B2D", "#DCE2EC", "rgba(29,79,184,.25)",
        "#14284B", "#FFFFFF", "#C3CEE3", "#3B5280", "#FFFFFF", "#14284B", "#FFFFFF", "#33415A", "#E6ECF7", "#14284B", "#FFFFFF", "#B42318"],
      p: ["#D9F2E4", "#0E5233", "#FFEBC2", "#6B4000", "#FDE0DD", "#8F1D12", "#DCE7FB", "#163E8F", "#E9ECF2", "#3A4558"] },
    clean: { name: "Clean / Bersih", font: "Inter", hfont: "Inter", hw: 800, r: 12,
      c: ["#F4F4F5", "#FFFFFF", "#FAFAFA", "#111111", "#52525B", "#111111", "#111111", "#FFFFFF", "#111111", "#E4E4E7", "rgba(0,0,0,.15)",
        "#FFFFFF", "#111111", "#52525B", "#111111", "#111111", "#FFFFFF", "#FFFFFF", "#3F3F46", "#F0F0F1", "#111111", "#FFFFFF", "#B91C1C"],
      p: ["#DCFCE7", "#14532D", "#FEF3C7", "#713F12", "#FEE2E2", "#7F1D1D", "#E4E4E7", "#18181B", "#F4F4F5", "#3F3F46"] },
    dark: { name: "Dark / Gelap", font: "Inter", hfont: "Inter", hw: 800, r: 14,
      c: ["#0E1014", "#171A21", "#1E222B", "#E8EBF0", "#A3ABB9", "#8AB4FF", "#8AB4FF", "#0E1014", "#4A5262", "#2A2F3A", "rgba(138,180,255,.3)",
        "#141820", "#E8EBF0", "#A3ABB9", "#4A5262", "#8AB4FF", "#0E1014", "#171A21", "#C4CAD6", "#232833", "#8AB4FF", "#0E1014", "#FF8A80"],
      p: ["#12301F", "#7FD8A6", "#33270F", "#F5C26B", "#3A1715", "#FF9C93", "#1C2A44", "#A9C8FF", "#232833", "#C4CAD6"] },
    cute: { name: "Cute / Imut", font: "Nunito", hfont: "Fredoka", hw: 700, r: 18,
      c: ["#FFF1F6", "#FFFFFF", "#FFF8FB", "#3A1F2B", "#7A4A5E", "#A3285A", "#A3285A", "#FFFFFF", "#3A1F2B", "#F6D9E5", "rgba(163,40,90,.25)",
        "#FFD6E5", "#3A1F2B", "#7A3553", "#3A1F2B", "#A3285A", "#FFFFFF", "#FFFFFF", "#5C3445", "#FFE4EE", "#A3285A", "#FFFFFF", "#A01E2E"],
      p: ["#DDF5E6", "#1D5E3A", "#FFEBC7", "#6E4300", "#FFDDE2", "#8A1526", "#FFE0EC", "#8C1F4C", "#F7E8EF", "#5C3445"] },
    classic: { name: "Classic / Klasik", font: "Inter", hfont: "Playfair Display", hw: 800, r: 10,
      c: ["#F6F0E3", "#FFFBF2", "#FBF5E8", "#1B2A41", "#55606F", "#1B2A41", "#1B2A41", "#F6F0E3", "#1B2A41", "#E6DCC6", "rgba(176,141,60,.35)",
        "#1B2A41", "#F6F0E3", "#D9C79A", "#B08D3C", "#B08D3C", "#1B2A41", "#FFFBF2", "#3A4558", "#F0E6CF", "#1B2A41", "#F6F0E3", "#9B2C1F"],
      p: ["#E1EFDD", "#2D5A27", "#F6E7C1", "#6A4A0C", "#F6DCD6", "#82261A", "#EFE3C4", "#5E4613", "#EDE6D6", "#3A4558"] },
    // Gaya "UI motion": kartu putih lembut di latar hangat, satu blok gelap untuk kontras, gerak pegas (lihat MOTION di bawah).
    motion: { name: "Motion / Halus", font: "Inter", hfont: "Inter", hw: 700, r: 22, motion: true,
      c: ["#EFEDEA", "#FFFFFF", "#F7F6F3", "#161616", "#5E5B55", "#2F4FD8", "#161616", "#FFFFFF", "#E3E0DA", "#ECE9E4", "rgba(22,22,22,.16)",
        "#161616", "#FFFFFF", "#B5B1A9", "#3A3833", "#FFFFFF", "#161616", "#FFFFFF", "#3E3B36", "#F3F1ED", "#161616", "#FFFFFF", "#C2261C"],
      p: ["#E3F4EA", "#11573A", "#FDF0D5", "#6E4500", "#FCE4E1", "#8E1E14", "#E5E9FB", "#22389E", "#F0EEEA", "#3E3B36"] },
  };
  function applyTheme(key) {
    const t = THEMES[key] || THEMES.professional;
    const s = document.documentElement.style;
    VARS.forEach((v, i) => s.setProperty("--" + v, t.c[i]));
    PILLS.forEach((v, i) => s.setProperty("--" + v, t.p[i]));
    s.setProperty("--font", `"${t.font}", system-ui, sans-serif`);
    s.setProperty("--hfont", `"${t.hfont}", "${t.font}", system-ui, sans-serif`);
    s.setProperty("--hw", t.hw);
    s.setProperty("--r", t.r + "px");
    try { TG.setHeaderColor(t.c[VARS.indexOf("hbg")]); TG.setBackgroundColor(t.c[0]); } catch (_) { /* noop */ }
    state.theme = THEMES[key] ? key : "professional";
    document.documentElement.dataset.theme = state.theme;
  }

  // =====================================================================
  // KONSTANTA & STATE
  // =====================================================================
  const CATS = [
    { key: "karier", ico: "💼", label: "Karier & Profesional" },
    { key: "keuangan", ico: "💰", label: "Keuangan & Investasi" },
    { key: "kesehatan", ico: "🩺", label: "Kesehatan" },
    { key: "pengembangan", ico: "🌱", label: "Pengembangan Diri & Hobi" },
    { key: "relasi", ico: "🤝", label: "Relasi & Keluarga" },
    { key: "gaya_hidup", ico: "✨", label: "Gaya Hidup & Pengalaman" },
  ];
  const KIND = { bill: "Bill struk", patungan: "Patungan", kas: "Uang Kas", piutang: "Piutang", date: "DATE offline", date_online: "DATE online", hangout: "Hangout", other: "Acara lain" };
  const EVENT_KINDS = [
    { k: "date", label: "DATE offline", title: "DATE Mingguan" },
    { k: "date_online", label: "DATE online", title: "DATE Online" },
    { k: "hangout", label: "Hangout", title: "Hangout" },
    { k: "other", label: "Acara lain", title: "" },
  ];
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const conf = () => (state.home && state.home.config) || {};
  /** Lokasi atau tanda online untuk baris meta acara. */
  const where = (e) => e.kind === "date_online" ? " · 💻 Online" : e.location ? " · " + esc(e.location) : "";
  const joinBtn = (e) => e.kind === "date_online" && e.online_url
    ? `<button class="btn sm" data-act="absen" data-url="${esc(e.online_url)}">🔗 Gabung online</button>` : "";
  const ROLE = { dl: "Date Leader (DL)", ct: "Core Team (CT)", dm: "Date Member (DM)", probation: "Probation" };
  const DUTY_PRESETS = ["Konsumsi", "Firman / Sharing", "Fasilitator / Coach", "Worship", "Doa pembuka", "Ice breaking", "MC"];
  const thisYear = new Date().getFullYear();

  const state = {
    theme: "professional", tab: "home", home: null, members: null, bills: null, events: null, duties: null,
    notes: null, resolutions: null, moneySeg: "pay", resSeg: "mine", resPool: null,
    resYear: new Date().getMonth() >= 10 ? thisYear + 1 : thisYear,
    noteQuery: "", showPast: false, openEvent: null, chatTimer: null,
  };
  const me = () => state.home && state.home.me;
  const lead = () => !!(me() && me().is_lead);

  const ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    duties: '<path d="M9 5h11M9 12h11M9 19h11"/><path d="M3.5 5l1.5 1.5L7.5 4M3.5 12l1.5 1.5L7.5 11M3.5 19l1.5 1.5L7.5 18"/>',
    money: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
    resolutions: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>',
  };
  const TABS = [
    { key: "home", label: "Beranda" },
    { key: "events", label: "Acara" },
    { key: "duties", label: "Jadwal" },
    { key: "money", label: "Outstanding" },
    { key: "notes", label: "Notes" },
  ];
  const VIEWS = TABS.map((t) => t.key).concat("team", "resolutions"); // "team" (DL/CT) dan "resolutions" (fitur tambahan) dibuka dari menu ⋯

  // =====================================================================
  // UTIL
  // =====================================================================
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** Escape + jadikan URL http(s) bisa diklik (dibuka lewat Telegram). */
  const linkify = (raw) => String(raw ?? "").split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => i % 2
    ? `<a href="#" class="lnk" data-act="absen" data-url="${esc(part.replace(/[.,;:!?)]+$/, ""))}">${esc(part)}</a>`
    : esc(part)).join("");
  const isSharing = (role) => /firman|sharing|khotbah|renungan/i.test(role || "");
  const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
  function fmt(iso, withTime = true) {
    const d = new Date(iso);
    const day = d.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short" });
    if (!withTime) return day;
    const t = d.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day}, ${t} WIB`;
  }
  const fmtD = (ymd) => ymd ? new Date(ymd + "T12:00:00+07:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";
  const todayYMD = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const overdue = (ymd) => ymd && ymd < todayYMD();
  const wibParts = (iso) => { const d = new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString(); return { date: d.slice(0, 10), time: d.slice(11, 16) }; };
  const isPast = (e) => new Date(e.starts_at).getTime() + 6 * 3600e3 < Date.now();
  const haptic = (t = "light") => { try { TG.HapticFeedback.impactOccurred(t); } catch (_) { /* noop */ } };
  const hapticN = (t) => { try { TG.HapticFeedback.notificationOccurred(t); } catch (_) { /* noop */ } };

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.hidden = false;
    if (MOTION.on()) { MOTION.to(el, "y", 0, "bouncy", { from: 24 }); MOTION.to(el, "o", 1, "stiff", { from: 0 }); }
    clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2800);
  }
  const confirmBox = (msg) => new Promise((res) => { try { TG.showConfirm(msg, (ok) => res(!!ok)); } catch (_) { res(window.confirm(msg)); } });
  /** Pengganti window.prompt (tidak selalu didukung di webview Telegram). Resolve null bila dibatalkan. */
  function promptBox(msg, opts = {}) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; resolve(v); };
      openSheet(opts.title || "Konfirmasi", `<label class="field"><span>${esc(msg)}</span>
        <textarea id="pb-in" maxlength="300" style="min-height:70px" placeholder="${esc(opts.placeholder || "Boleh dikosongkan")}"></textarea></label>
        <button class="btn primary block" id="pb-ok">${esc(opts.ok || "Lanjut")}</button>
        <button class="btn block" id="pb-cancel" style="margin-top:10px">Batal</button>`, (el) => {
        $("#pb-ok", el).onclick = () => { const v = $("#pb-in", el).value.trim(); closeSheet(); finish(v); };
        $("#pb-cancel", el).onclick = () => { closeSheet(); finish(null); };
      });
      state.onSheetClose = () => finish(null);
    });
  }
  function openLink(url) { try { TG.openLink(url); } catch (_) { window.open(url, "_blank"); } }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast("Disalin"); } catch (_) { toast(text); } }

  // =====================================================================
  // ANIMASI KLIK
  // =====================================================================
  const fx = {
    ripple(el, e) {
      if (reduceMotion || !el || !e) return;
      const r = el.getBoundingClientRect(); const s = Math.max(r.width, r.height);
      const d = document.createElement("span"); d.className = "fx-ripple";
      d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      el.appendChild(d); setTimeout(() => d.remove(), 550);
    },
    cls(el, c, ms = 500) { if (reduceMotion || !el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); },
    stamp(el) {
      if (reduceMotion || !el) return;
      const r = el.getBoundingClientRect(); const d = document.createElement("div");
      d.className = "fx-stamp"; d.textContent = "✓ OK";
      d.style.left = r.left + r.width / 2 + "px"; d.style.top = r.top + r.height / 2 + "px";
      document.body.appendChild(d); setTimeout(() => d.remove(), 750);
    },
    confetti(el) {
      if (reduceMotion || !el) return;
      const r = el.getBoundingClientRect();
      const colors = ["--btnbg", "--okfg", "--warnfg", "--dangerfg", "--accfg"].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v));
      for (let i = 0; i < 22; i++) {
        const c = document.createElement("i"); c.className = "fx-confetti";
        c.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % colors.length]};` +
          `--dx:${(Math.random() - .5) * 220}px;--dy:${-40 - Math.random() * 140}px;--rot:${Math.random() * 720}deg`;
        document.body.appendChild(c); setTimeout(() => c.remove(), 950);
      }
    },
  };
  // =====================================================================
  // MOTION (hanya tema bertanda motion:true): pegas fisik closed-form, bisa diinterupsi tanpa loncat.
  // Diadaptasi dari runtime ui-motion-video; di sini digerakkan jam nyata (rAF), bukan waktu video.
  // =====================================================================
  const MOTION = (() => {
    const SPR = { stiff: [600, 45], snappy: [420, 30], bouncy: [320, 16], gentle: [140, 20], wobbly: [180, 9] };
    const REST = { x: 0, y: 0, r: 0, s: 1, sx: 1, sy: 1, o: 1 };
    function at(dt, x0, tg, v0, k, c) {
      if (dt <= 0) return [x0, v0];
      const w0 = Math.sqrt(k), z = c / (2 * w0), d0 = x0 - tg;
      if (Math.abs(z - 1) < 1e-4) { const B = v0 + w0 * d0, e = Math.exp(-w0 * dt); return [tg + (d0 + B * dt) * e, (B - w0 * (d0 + B * dt)) * e]; }
      if (z < 1) {
        const wd = w0 * Math.sqrt(1 - z * z), B = (v0 + z * w0 * d0) / wd, e = Math.exp(-z * w0 * dt), cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
        return [tg + e * (d0 * cs + B * sn), e * (-z * w0 * (d0 * cs + B * sn) + wd * (-d0 * sn + B * cs))];
      }
      const q = Math.sqrt(z * z - 1), r1 = -w0 * (z - q), r2 = -w0 * (z + q), C2 = (v0 - r1 * d0) / (r2 - r1), C1 = d0 - C2;
      const e1 = Math.exp(r1 * dt), e2 = Math.exp(r2 * dt);
      return [tg + C1 * e1 + C2 * e2, r1 * C1 * e1 + r2 * C2 * e2];
    }
    const live = new Map(); let raf = 0;
    const now = () => performance.now() / 1000;
    const on = () => !reduceMotion && !!(THEMES[state.theme] || {}).motion;
    function cur(p, t) { return at(t - p.t0, p.x0, p.tg, p.v0, p.k, p.c); }
    /** Arahkan properti el (x, y, r, s, sx, sy, o) ke target dengan pegas; velocity lama dibawa. */
    function to(el, prop, tg, kind = "snappy", { delay = 0, from, kick = 0 } = {}) {
      if (!el) return;
      let st = live.get(el); if (!st) live.set(el, (st = {}));
      const t = now(), [k, c] = SPR[kind] || SPR.snappy;
      const p = st[prop];
      let [x, v] = p ? cur(p, t) : [REST[prop], 0];
      if (from !== undefined) { x = from; v = 0; }
      st[prop] = { x0: x, v0: v + kick, tg, k, c, t0: t + delay };
      paint(el, st, t);
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function paint(el, st, t) {
      const v = {}; let busy = false;
      for (const k in REST) {
        const p = st[k]; if (!p) { v[k] = REST[k]; continue; }
        const [x, vel] = cur(p, t);
        if (t >= p.t0 && Math.abs(x - p.tg) < 1e-3 && Math.abs(vel) < 1e-2) { v[k] = p.tg; if (p.tg === REST[k]) delete st[k]; else busy = true; }
        else { v[k] = x; busy = true; }
      }
      const id = v.x === 0 && v.y === 0 && v.r === 0 && v.s === 1 && v.sx === 1 && v.sy === 1;
      el.style.transform = id ? "" : `translate(${v.x.toFixed(2)}px,${v.y.toFixed(2)}px) rotate(${v.r.toFixed(2)}deg) scale(${(v.s * v.sx).toFixed(4)},${(v.s * v.sy).toFixed(4)})`;
      el.style.opacity = v.o >= 1 ? "" : Math.max(0, v.o).toFixed(3);
      return busy;
    }
    function loop() {
      const t = now();
      for (const [el, st] of live) if (!el.isConnected || !paint(el, st, t)) live.delete(el);
      raf = live.size ? requestAnimationFrame(loop) : 0;
    }
    /** Masuk bertahap: naik 16 px + muncul, jeda 55 ms; hanya yang terlihat di layar, maks 12. */
    function enter(root) {
      if (!on() || !root) return;
      const els = $$(":scope > *:not(.metrics), :scope > .metrics > *", root).filter((e) => e.getBoundingClientRect().top < innerHeight).slice(0, 12);
      els.forEach((e, i) => { to(e, "y", 0, "gentle", { from: 16, delay: i * 0.055 }); to(e, "o", 1, "stiff", { from: 0, delay: i * 0.055 }); });
    }
    const PRESS = ".btn, .metric, .chip, .tab, .icon-btn, .card.clickable, .li.clickable, .mi";
    document.addEventListener("pointerdown", (e) => {
      if (!on()) return; const el = e.target.closest(PRESS); if (!el || el.disabled) return;
      to(el, "s", el.matches(".card, .li, .mi") ? 0.985 : 0.95, "stiff");
      const up = () => { to(el, "s", 1, "bouncy"); ["pointerup", "pointercancel", "pointerleave"].forEach((n) => el.removeEventListener(n, up)); };
      ["pointerup", "pointercancel", "pointerleave"].forEach((n) => el.addEventListener(n, up));
    }, { passive: true });
    /** Pengganti efek klik CSS: dorongan (impulse) ke pegas, bukan pose yang meloncat. */
    function fx(kind, el) {
      if (kind === "bounce") to(el, "y", 0, "bouncy", { kick: -260 });
      else if (kind === "jelly") { to(el, "sx", 1, "wobbly", { kick: 2.2 }); to(el, "sy", 1, "wobbly", { kick: -1.6 }); }
      else if (kind === "shake") to(el, "x", 0, "wobbly", { kick: 420 });
      else if (kind === "spin") to(el, "r", 0, "snappy", { from: -90 });
      else return false;
      return true;
    }
    return { on, to, enter, fx };
  })();
  function playFx(el, e) {
    const kind = el.dataset.fx || (el.classList.contains("tab") ? "bounce" : el.classList.contains("chip") ? "jelly" : el.classList.contains("btn") ? "ripple" : "");
    if (MOTION.on() && (kind === "ripple" || MOTION.fx(kind, el))) return; // tema motion: tekan = pegas skala (lihat pointerdown)
    if (kind === "ripple") fx.ripple(el, e);
    else if (kind === "bounce") fx.cls(el, "fx-bounce", 380);
    else if (kind === "jelly") fx.cls(el, "fx-jelly", 480);
    else if (kind === "shake") fx.cls(el, "fx-shake", 420);
    else if (kind === "spin") fx.cls(el, "fx-spin", 420);
    else if (kind === "shine") fx.cls(el, "fx-shine", 650);
    else if (kind === "stamp") fx.stamp(el);
    else if (kind === "confetti") fx.confetti(el);
  }

  // =====================================================================
  // API + satu aksi pada satu waktu
  // =====================================================================
  async function request(body, isForm) {
    const r = await fetch(CFG.apiUrl, {
      method: "POST",
      headers: isForm ? { "x-telegram-init-data": TG.initData } : { "content-type": "application/json", "x-telegram-init-data": TG.initData },
      body: isForm ? body : JSON.stringify(body),
    }).catch(() => { throw new Error("Tidak ada koneksi. Cek internet lalu coba lagi."); });
    const j = await r.json().catch(() => ({ error: "Server sedang bermasalah. Coba lagi sebentar." }));
    if (!r.ok) throw new Error(j.error || "Gagal memproses. Coba lagi.");
    return j;
  }
  const api = (action, data = {}) => request({ action, ...data });
  const apiForm = (fd) => request(fd, true);

  /** Semua aksi yang memanggil API lewat act(): hanya satu request berjalan, tombol lain diredupkan. */
  async function act(fn, onDone) {
    if (act.busy) return;
    act.busy = true; document.body.classList.add("busy");
    try { const r = await fn(); if (onDone) onDone(r); return r; } catch (e) { hapticN("error"); toast(e.message); } finally { act.busy = false; document.body.classList.remove("busy"); }
  }

  // =====================================================================
  // SHEET & MENU
  // =====================================================================
  function openSheet(title, html, mount) {
    closeMenu();
    $("#sheet-title").textContent = title;
    $("#sheet-body").innerHTML = html;
    $("#sheet").hidden = false;
    if (MOTION.on()) { MOTION.to($(".sheet-panel"), "y", 0, "snappy", { from: 120 }); MOTION.to($(".sheet-backdrop"), "o", 1, "stiff", { from: 0 }); }
    state.onSheetClose = null;
    try { TG.BackButton.show(); } catch (_) { /* noop */ }
    if (mount) mount($("#sheet-body"));
  }
  function closeSheet() {
    $("#sheet").hidden = true; $("#sheet-body").innerHTML = ""; clearInterval(state.chatTimer);
    try { TG.BackButton.hide(); } catch (_) { /* noop */ }
    const cb = state.onSheetClose; state.onSheetClose = null; if (cb) cb();
  }
  $("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });

  function renderMenu() {
    const m = me();
    return `<div class="mh">Tema</div><div class="chips">${Object.entries(THEMES).map(([k, t]) =>
      `<button class="chip" data-act="theme" data-key="${k}" aria-pressed="${state.theme === k}">${esc(t.name)}</button>`).join("")}</div>
      <hr><button class="mi" data-act="edit-bank">Data diri &amp; rekening <span class="meta">${m.bank ? "Ubah" : "Belum diisi"}</span></button>
      <label class="mi check"><span>Pengingat rutin &amp; ulang tahun</span><input type="checkbox" data-act="toggle-notif" ${m.notify_enabled ? "checked" : ""}/></label>
      ${!m.bot_started ? `<button class="mi" data-act="enable-notif">Aktifkan notifikasi bot <span class="pill warn">Belum aktif</span></button>` : ""}
      <hr><button class="mi" data-act="faq">❓ FAQ &amp; bantuan</button>
      <button class="mi" data-act="birthdays">🎂 Ulang tahun <span class="meta">Semua anggota</span></button>
      <button class="mi" data-goto="resolutions">✨ Resolusi tahunan <span class="meta">Fitur tambahan</span></button>
      <hr><button class="mi" data-act="copy" data-text="${m.telegram_id}">Telegram ID <span class="meta">${m.telegram_id}</span></button>
      <div class="mi" style="cursor:default">Peran <span class="meta">${esc(ROLE[m.role])}</span></div>
      ${m.is_lead ? `<hr><button class="mi" data-goto="team">Kelola tim &amp; peran <span class="meta">DL/CT</span></button>
        <button class="mi" data-act="settings">Pengaturan acara <span class="meta">${esc(HARI[conf().weekly_day] || "Kamis")} ${esc(conf().weekly_time || "")}</span></button>` : ""}`;
  }
  function toggleMenu() {
    const el = $("#menu");
    if (!el.hidden) return closeMenu();
    el.innerHTML = renderMenu(); el.hidden = false;
    if (MOTION.on()) { MOTION.to(el, "s", 1, "bouncy", { from: 0.9 }); MOTION.to(el, "o", 1, "stiff", { from: 0 }); } else fx.cls(el, "fx-in", 250);
  }
  function closeMenu() { $("#menu").hidden = true; }
  document.addEventListener("click", (e) => { if (!$("#menu").hidden && !e.target.closest("#menu, #menu-btn")) closeMenu(); }, true);

  // =====================================================================
  // DATA & NAVIGASI
  // =====================================================================
  const load = {
    kas: async () => (state.kas = await api("kas.home")),
    home: async () => {
      [state.home] = await Promise.all([api("home"), api("kas.home").then((k) => { state.kas = k; }).catch(() => { state.kas ||= null; })]); if (state.home.config && state.home.config.myjpcc_url) CFG.myjpccUrl = state.home.config.myjpcc_url;
      return state.home;
    },
    members: async () => (state.members = await api("members.list")),
    bills: async () => {
      state.paySel = null;
      const [b] = await Promise.all([api("bills.list"), load.kas().catch(() => {})]);
      return (state.bills = b);
    },
    events: async () => (state.events = await api("events.list")),
    duties: async () => (state.duties = await api("duties.list")),
    notes: async () => (state.notes = await api("notes.list")),
    resolutions: async () => {
      const d = await api("resolutions.list", { year: state.resYear });
      state.resPool = d.stage === "draft" ? null : await api("resolutions.pool", { year: state.resYear });
      return (state.resolutions = d);
    },
    team: async () => (state.members = await api("members.list")),
  };
  const DATA_KEY = { home: "home", events: "events", duties: "duties", money: "bills", resolutions: "resolutions", notes: "notes", team: "members" };
  const LOADER = { home: "home", events: "events", duties: "duties", money: "bills", resolutions: "resolutions", notes: "notes", team: "team" };
  const RENDER = {};

  function badgeCounts() {
    const p = state.home ? state.home.pending : null;
    if (!p) return {};
    return {
      home: 0,
      events: p.unconfirmed.length,
      duties: p.dutiesPending.length,
      money: p.outstanding.filter((i) => i.status === "unpaid").length + p.toVerify.length + kasTodoCount(),
    };
  }
  function renderTabs() {
    const b = badgeCounts();
    $("#tabs").innerHTML = `<div class="seg-wrap">${TABS.map((t) =>
      `<button class="tab" role="tab" data-tab="${t.key}" aria-selected="${state.tab === t.key}" title="${t.label}" aria-label="${t.label}${b[t.key] ? `, ${b[t.key]} perlu tindakan` : ""}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[t.key]}</svg><span class="lbl">${t.label}</span>${b[t.key] ? `<span class="badge">${b[t.key]}</span>` : ""}</button>`).join("")}</div>`;
    const sel = $(`#tabs [data-tab="${state.tab}"]`);
    if (sel) sel.scrollIntoView({ block: "nearest", inline: "center" });
  }
  /** Tombol + di kanan bawah: semua yang bisa ditambah, dari halaman mana pun. */
  function addSheet() {
    const it = [
      state.kas && ["claim-new", "Klaim ke kas", "Snack, kue, atau belanja lain yang sudah kamu bayar"],
      ["new-split", "Tagihan dari teks", "Tempel nama, nominal, dan pesanannya"],
      ["new-receipt", "Tagihan dari struk", "Isi item satu per satu, lalu pilih punya siapa"],
      ["new-bill", "Tagihan nominal per orang", "Patungan kado atau piutang"],
      ["add-pay", "Bayar tagihan", "Pilih tagihan, lalu kirim bukti transfer"],
      ["open-note", "Catatan pribadi", "Hanya kamu yang bisa melihat"],
      lead() && ["new-event", "Acara", "DATE offline, online, atau hangout"],
      lead() && ["new-duty", "Jadwal tugas", "Firman dan konsumsi"],
    ].filter(Boolean);
    openSheet("Tambah", `<div class="menu-list">${it.map(([a, t, d]) => `<button class="mi" data-act="${a}"><span>${t}<br><span class="meta">${d}</span></span><span aria-hidden="true">›</span></button>`).join("<hr>")}</div>`);
  }
  function renderHeader() {
    const m = me();
    $("#who-name").textContent = m ? m.name : "";
    $("#who-role").textContent = m ? ROLE[m.role] : "";
$("#fab").hidden = !m || !!(state.home && state.home.gate);
  }

  async function show(tab, { reload = true } = {}) {
    if (tab === "team" && !lead()) tab = "home";
    state.tab = tab; closeMenu();
    renderTabs(); renderHeader();
    const key = DATA_KEY[tab];
    if (reload || !state[key]) {
      if (!state[key]) view.innerHTML = `<div class="loading">Memuat…</div>`;
      try { await load[LOADER[tab]](); } catch (e) { view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    }
    if (state.tab !== tab) return;
    view.innerHTML = RENDER[tab]();
    window.scrollTo({ top: 0 });
    MOTION.enter(view);
  }
  function rerender() {
    const y = window.scrollY;
    renderTabs(); renderHeader();
    view.innerHTML = RENDER[state.tab]();
    window.scrollTo({ top: y });
  }
  async function reloadAll(...keys) {
    await Promise.all(keys.map((k) => load[k]().catch(() => {})));
    rerender();
  }

  // =====================================================================
  // BERANDA
  // =====================================================================
  const statusPill = (s) => s === "paid" ? `<span class="pill ok">Lunas</span>` : s === "submitted" ? `<span class="pill warn">Menunggu approve</span>` : `<span class="pill danger">Belum ditransfer</span>`;
  const dutyPill = (s) => s === "confirmed" ? `<span class="pill ok">Siap</span>` : s === "declined" ? `<span class="pill danger">Tidak bisa</span>` : `<span class="pill warn">Belum konfirmasi</span>`;
  const absenUrl = (e) => e.absen_url || CFG.myjpccUrl || "";

  RENDER.home = () => {
    const p = state.home.pending;
    const unpaid = p.outstanding.filter((i) => i.status === "unpaid");
    const nothing = !kasTodoCount() && !unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !p.todayHadir.length && !p.dutiesPending.length && !p.dutiesToday.length;
    let h = "";
    const L = state.home.lead;
    if (L && L.plan) {
      h += `<div class="card" style="background:var(--warnbg);color:var(--warnfg)"><b>🗓 Acara ${esc(L.plan.label)} belum ditentukan.</b>
        DL/CT diingatkan tiap 08.00 sampai acara dibuat atau ditandai libur.
        <div class="actions"><button class="btn primary sm" data-act="new-event" data-date="${L.plan.target}">Buat acara</button>
          <button class="btn sm" data-act="plan-skip" data-date="${L.plan.target}">Libur minggu ini</button></div></div>`;
    }
    if (L && L.pending_members) {
      h += `<div class="card clickable" data-goto="team" style="background:var(--accbg);color:var(--accfg)"><b>${L.pending_members} orang menunggu persetujuan.</b> Ketuk untuk terima atau tolak.</div>`;
    }
    if (!me().bot_started) {
      h += `<div class="card" style="background:var(--warnbg);color:var(--warnfg)"><b>Notifikasi belum aktif.</b> Izinkan bot mengirim pesan supaya pengingat 08.00, 12.00 &amp; 18.00 masuk.
        <div class="actions"><button class="btn primary sm" data-act="enable-notif">Aktifkan</button></div></div>`;
    }
    h += `<div class="metrics">
      <button class="metric ${p.unconfirmed.length ? "hot" : ""}" data-goto="events"><div class="k">Belum konfirmasi hadir</div><div class="v">${p.unconfirmed.length}</div></button>
      <button class="metric ${p.dutiesPending.length ? "hot" : ""}" data-goto="duties"><div class="k">Tugas belum dikonfirmasi</div><div class="v">${p.dutiesPending.length}</div></button>
      <button class="metric ${unpaid.length ? "hot" : ""}" data-goto="money"><div class="k">Outstanding</div><div class="v">${rp(p.outstandingUnpaidTotal)}</div></button>
      <button class="metric ${p.toVerify.length ? "hot" : ""}" data-goto="money" data-seg-to="approve"><div class="k">Bukti menunggu approve-ku</div><div class="v">${p.toVerify.length}</div></button>
    </div>`;
    if (nothing) h += `<div class="card empty"><div class="big">🎉</div>Semua beres. Tidak ada yang perlu ditindaklanjuti.</div>`;

    if (p.todayHadir.length || p.dutiesToday.length) {
      h += `<div class="group-title">Hari ini</div>`;
      h += p.todayHadir.map((e) => `<div class="card"><div class="title">${esc(e.title)}</div>
        <div class="meta">${fmt(e.starts_at)}${where(e)}</div>
        <div class="actions">${joinBtn(e)}${absenUrl(e) ? `<button class="btn primary sm" data-act="absen" data-url="${esc(absenUrl(e))}">📝 Absen di myJPCC</button><button class="btn sm" data-act="copy" data-text="${esc(absenUrl(e))}">📋 Salin link</button>` : ""}
          <button class="btn sm" data-act="event-notes" data-id="${e.id}">Notes acara</button></div></div>`).join("");
      h += p.dutiesToday.map((d) => `<div class="card"><div class="pills"><span class="pill accent">Tugasmu</span></div>
        <div class="title">${esc(d.role)}</div><div class="meta">${esc(d.event.title)}${d.partners.length ? " · bareng " + esc(d.partners.join(", ")) : ""}</div>
        <div class="actions"><button class="btn sm" data-act="chat" data-id="${d.id}">💬 Chat tugas</button>
          ${isSharing(d.role) ? `<button class="btn sm" data-act="event-notes" data-id="${d.event.id}">📝 Notes acara</button>` : ""}</div></div>`).join("");
    }
    if (p.dutiesPending.length) {
      h += `<div class="group-title">Jadwal tugas perlu konfirmasi</div>`;
      h += p.dutiesPending.map((d) => dutyMineCard({ ...d, status: "pending", assignees: d.partners.map((n) => ({ name: n })) }, d.event)).join("");
    }
    if (p.unconfirmed.length) {
      h += `<div class="group-title">Konfirmasi kehadiran</div>`;
      h += p.unconfirmed.map((e) => `<div class="card"><div class="pills"><span class="pill accent">${KIND[e.kind]}</span></div>
        <div class="title">${esc(e.title)}</div><div class="meta">${fmt(e.starts_at)}${where(e)}</div>
        <div class="actions"><button class="btn primary sm" data-act="rsvp" data-id="${e.id}" data-status="hadir" data-fx="stamp">✅ Hadir</button>
          <button class="btn sm" data-act="rsvp" data-id="${e.id}" data-status="tidak" data-fx="shake">Tidak bisa</button></div></div>`).join("");
    }
    if (state.kas) h += kasTodoHtml();
    if (p.outstanding.length) {
      h += `<div class="group-title">Outstanding yang perlu ditransfer <button class="btn link" data-goto="money">Lihat semua</button></div><div class="card flat">`;
      h += p.outstanding.map((i) => `<div class="li row"><div class="grow"><div class="title ellipsis">${esc(i.title)}</div>
          <div class="meta">ke ${esc(i.creditor_name)}${i.due_date ? ` · <span class="${overdue(i.due_date) ? "late" : ""}">sebelum ${fmtD(i.due_date)}${overdue(i.due_date) ? " (lewat)" : ""}</span>` : ""}</div></div>
        <div style="text-align:right"><div class="amount">${rp(i.amount)}</div>
          ${i.status === "submitted" ? `<span class="pill warn">Menunggu approve</span>` : `<button class="btn sm" data-goto="money" data-seg-to="pay">Bayar</button>`}</div></div>`).join("");
      h += `</div>`;
    }
    if (p.toVerify.length) {
      h += `<div class="group-title">Bukti transfer menunggu approve-ku</div><div class="card flat">`;
      h += p.toVerify.map((i) => `<div class="li row"><div class="grow"><div class="title">${esc(i.debtor_name)}</div>
        <div class="meta ellipsis">${esc(i.title)}</div></div><div class="amount">${rp(i.amount)}</div>
        <button class="btn sm" data-goto="money" data-seg-to="approve">Cek</button></div>`).join("");
      h += `</div>`;
    }
    return h;
  };

  // =====================================================================
  // ACARA
  // =====================================================================
  function eventCard(e) {
    const cancelled = e.status === "cancelled";
    const past = isPast(e);
    const open = state.openEvent === e.id;
    const link = absenUrl(e);
    const c = e.count;
    const moreBtn = `<button class="btn sm" data-act="event-more" data-id="${e.id}" aria-label="Opsi lain untuk ${esc(e.title)}" title="Opsi lain">⋯</button>`;
    return `<div class="card">
      <div class="pills"><span class="pill accent">${KIND[e.kind]}</span>${cancelled ? '<span class="pill danger">Dibatalkan</span>' : ""}
        ${e.my_status === "hadir" ? '<span class="pill ok">Kamu hadir</span>' : e.my_status === "tidak" ? '<span class="pill">Kamu tidak hadir</span>' : (!cancelled && !past ? '<span class="pill warn">Belum konfirmasi</span>' : "")}</div>
      <div class="title ${cancelled ? "strike" : ""}">${esc(e.title)}</div>
      <div class="meta">${fmt(e.starts_at)}${where(e)}</div>
      ${e.description ? `<div class="meta pre" style="margin-top:6px">${esc(e.description)}</div>` : ""}
      ${lead() ? `<button class="btn link" style="padding-left:0;margin-top:4px;white-space:normal;text-align:left;height:auto;line-height:1.4;display:block;width:100%;border-radius:6px" data-act="toggle-att" data-id="${e.id}">${c.hadir} hadir · ${c.tidak} tidak · ${c.belum} belum${c.belum && !open ? ` (${e.belum.slice(0, 3).map(esc).join(", ")}${c.belum > 3 ? ` +${c.belum - 3}` : ""})` : ""} ${open ? "▴" : "▾"}</button>
        ${open ? `<div class="names"><b>Hadir:</b> ${e.hadir.map(esc).join(", ") || "-"}<br>
          <b>Tidak:</b> ${e.tidak.map((t) => esc(t.name) + (t.reason ? ` (${esc(t.reason)})` : "")).join(", ") || "-"}<br>
          <b>Belum:</b> ${e.belum.map(esc).join(", ") || "-"}</div>` : ""}`
        : `<div class="meta" style="margin-top:6px">${c.hadir} orang sudah konfirmasi hadir</div>`}
      <div class="actions">${!cancelled && !past ? `
        <button class="btn sm ${e.my_status === "hadir" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="hadir" data-fx="stamp">✅ Hadir</button>
        <button class="btn sm ${e.my_status === "tidak" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="tidak" data-ask="1" data-fx="shake">Tidak bisa</button>
        ${e.my_status === "hadir" && link ? `<button class="btn primary sm" data-act="absen" data-url="${esc(link)}">📝 Absen myJPCC</button>` : ""}
        ${joinBtn(e)}` : ""}
        ${moreBtn}</div>
    </div>`;
  }
  /** Opsi sekunder kartu acara (notes, salin link, aksi DL/CT) dikumpulkan di tombol ⋯ supaya kartu tetap sederhana. */
  function eventMoreSheet(e) {
    const cancelled = e.status === "cancelled", past = isPast(e), link = absenUrl(e), c = e.count;
    const it = (act, label, extra = "", cls = "") => `<button class="mi ${cls}" data-close data-act="${act}" data-id="${e.id}" ${extra}>${label}</button>`;
    let h = `<div class="menu-list">`;
    h += it("event-notes", `🗒 Notes acara${e.note_count ? ` <span class="meta">${e.note_count}</span>` : ""}`);
    if (link && !cancelled) h += `<button class="mi" data-close data-act="copy" data-text="${esc(link)}">📋 Salin link absen myJPCC</button>`;
    if (lead()) {
      h += `<hr>`;
      if (!cancelled) h += it("edit-event", "✏️ Edit acara") + it("new-duty", "＋ Jadwal tugas", `data-event="${e.id}"`);
      if (!cancelled && !past && c.belum) h += it("nudge-event", `🔔 Ingatkan ${c.belum} yang belum`, `data-n="${c.belum}"`);
      if (!cancelled && !past) h += it("cancel-event", "Batalkan acara", "", "danger-text");
      h += it("delete-event", "Hapus acara", "", "danger-text");
    }
    openSheet(e.title, h + `</div>`);
  }
  RENDER.events = () => {
    const evs = state.events.events;
    const upcoming = evs.filter((e) => !isPast(e));
    const past = evs.filter(isPast).reverse();
    let h = `<div class="group-title">Akan datang</div>`;
    h += upcoming.length ? upcoming.map(eventCard).join("") : `<div class="card empty">Belum ada acara terjadwal.${lead() ? " Buat lewat tombol + di kanan bawah." : ""}</div>`;
    if (past.length) {
      h += `<div class="group-title">30 hari terakhir <button class="btn link" data-act="toggle-past">${state.showPast ? "Sembunyikan" : "Tampilkan"}</button></div>`;
      if (state.showPast) h += past.map(eventCard).join("");
    }
    return h;
  };

  /** Tanggal hari acara mingguan berikutnya (default Kamis), mulai besok. */
  function nextWeekly() {
    const wd = Number.isInteger(conf().weekly_day) ? conf().weekly_day : 4;
    const d = new Date(Date.now() + 7 * 3600e3);
    d.setUTCDate(d.getUTCDate() + ((wd - d.getUTCDay() + 7) % 7 || 7));
    return d.toISOString().slice(0, 10);
  }
  function eventSheet(ev, presetDate) {
    const c = conf();
    const p = ev ? wibParts(ev.starts_at) : { date: presetDate || nextWeekly(), time: c.weekly_time || "19:30" };
    let kind = ev ? ev.kind : "date";
    const defTitle = (k) => (EVENT_KINDS.find((x) => x.k === k) || {}).title || "";
    openSheet(ev ? "Edit acara" : "Buat acara", `
      <div class="chips" id="e-kind" style="margin-bottom:18px">${EVENT_KINDS.map((x) =>
        `<button class="chip" data-k="${x.k}" aria-pressed="${x.k === kind}">${x.label}</button>`).join("")}</div>
      <label class="field"><span>Judul</span><input type="text" id="e-title" maxlength="120" value="${esc(ev ? ev.title : defTitle(kind))}" placeholder="mis. Natal bersama"/></label>
      <div class="two"><label class="field"><span>Tanggal</span><input type="date" id="e-date" value="${p.date}"/></label>
        <label class="field"><span>Jam (WIB)</span><input type="time" id="e-time" value="${p.time}"/></label></div>
      <label class="field" id="f-loc"><span id="l-loc">Lokasi</span><input type="text" id="e-loc" maxlength="200" value="${esc(ev ? ev.location || "" : "")}"/></label>
      <label class="field" id="f-url"><span>Link online</span><input type="url" id="e-url" maxlength="500" value="${esc(ev ? ev.online_url || "" : "")}"/></label>
      <label class="field"><span>Keterangan (opsional)</span><textarea id="e-desc" maxlength="1000" style="min-height:60px">${esc(ev ? ev.description || "" : "")}</textarea></label>
      <label class="field"><span>Link absen myJPCC ${CFG.myjpccUrl ? "(kosongkan = link default)" : ""}</span><input type="url" id="e-absen" maxlength="500" placeholder="https://…" value="${esc(ev ? ev.absen_url || "" : "")}"/></label>
      <label class="check"><input type="checkbox" id="e-bc" ${ev ? "" : "checked"}/><span>${ev ? "Kabari ulang semua anggota soal perubahan ini" : "Kirim undangan ke semua anggota sekarang"}</span></label>
      <button class="btn primary block" id="e-save">${ev ? "Simpan perubahan" : "Buat acara"}</button>`, (el) => {
      const sync = () => {
        $("#f-loc", el).hidden = kind === "date_online";
        $("#f-url", el).hidden = kind !== "date_online";
        $("#l-loc", el).textContent = kind === "date" ? `Lokasi (kosong = ${c.default_location || "lokasi default"})` : kind === "hangout" ? "Lokasi (wajib)" : "Lokasi (opsional)";
        $("#e-loc", el).placeholder = kind === "date" ? (c.default_location || "") : "";
        $("#e-url", el).placeholder = c.discord_url || "https://…";
      };
      sync();
      $$("#e-kind .chip", el).forEach((b) => (b.onclick = () => {
        const prevDefault = defTitle(kind);
        kind = b.dataset.k;
        $$("#e-kind .chip", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
        const t = $("#e-title", el);
        if (!ev && (!t.value || t.value === prevDefault)) t.value = defTitle(kind);
        sync();
      }));
      $("#e-save", el).onclick = () => act(async () => {
        const date = $("#e-date", el).value, time = $("#e-time", el).value;
        if (!date || !time) throw new Error("Tanggal dan jam wajib diisi.");
        if (!$("#e-title", el).value.trim()) throw new Error("Judul acara wajib diisi.");
        if (kind === "hangout" && !$("#e-loc", el).value.trim()) throw new Error("Lokasi hangout wajib diisi.");
        const payload = {
          kind, title: $("#e-title", el).value, starts_at: `${date}T${time}:00+07:00`,
          location: kind === "date_online" ? "" : $("#e-loc", el).value, online_url: kind === "date_online" ? $("#e-url", el).value : "",
          description: $("#e-desc", el).value, absen_url: $("#e-absen", el).value, broadcast: $("#e-bc", el).checked,
        };
        const r = ev ? await api("events.update", { ...payload, id: ev.id }) : await api("events.create", payload);
        hapticN("success"); closeSheet();
        toast(r.sent ? `Tersimpan · undangan terkirim ke ${r.sent} orang` : "Tersimpan");
        await reloadAll("events", "home");
      });
    });
  }

  function settingsSheet() {
    const c = conf();
    openSheet("Pengaturan acara", `
      <div class="meta" style="margin-bottom:12px">Setiap Minggu 08.00 DL &amp; CT diingatkan mengonfirmasi acara hari itu, lalu diingatkan jam 08.00 dan 18.00 setiap hari sampai ada yang konfirmasi atau menandai libur.</div>
      <label class="field"><span>Hari acara mingguan</span><select id="s-day">${HARI.map((h, i) => `<option value="${i}" ${i === c.weekly_day ? "selected" : ""}>${h}</option>`).join("")}</select></label>
      <div class="two"><label class="field"><span>Jam DATE offline &amp; hangout (WIB)</span><input type="time" id="s-time" value="${esc(c.weekly_time || "19:00")}"/></label>
        <label class="field"><span>Jam DATE online (WIB)</span><input type="time" id="s-otime" value="${esc(c.online_time || "19:30")}"/></label></div>
      <label class="field"><span>Link Google Sheet jadwal (opsional)</span><input type="url" id="s-sheet" maxlength="500" placeholder="https://docs.google.com/spreadsheets/d/…" value="${esc(c.schedule_sheet_url || "")}"/></label>
      <div class="meta" style="margin:-6px 0 12px">Dibagikan sebagai "siapa pun dengan link bisa melihat". Isinya jadi saran jenis acara + yang bertugas di pengingat DL/CT.</div>
      <label class="field"><span>Lokasi default DATE offline</span><input type="text" id="s-loc" maxlength="200" value="${esc(c.default_location || "")}"/></label>
      <label class="field"><span>Link default DATE online</span><input type="url" id="s-url" maxlength="500" value="${esc(c.discord_url || "")}"/></label>
      <label class="field"><span>Link absen myJPCC default</span><input type="url" id="s-absen" maxlength="500" placeholder="https://…" value="${esc(c.myjpcc_url || "")}"/></label>
      <button class="btn primary block" id="s-save">Simpan</button>`, (el) => {
      $("#s-save", el).onclick = () => act(async () => {
        await api("settings.update", {
          weekly_day: Number($("#s-day", el).value), weekly_time: $("#s-time", el).value, online_time: $("#s-otime", el).value, schedule_sheet_url: $("#s-sheet", el).value,
          default_location: $("#s-loc", el).value, discord_url: $("#s-url", el).value, myjpcc_url: $("#s-absen", el).value,
        });
        hapticN("success"); closeSheet(); toast("Pengaturan disimpan"); await reloadAll("home");
      });
    });
  }

  // =====================================================================
  // JADWAL TUGAS
  // =====================================================================
  /** Permintaan pengganti yang masih menunggu untuk tugasku (anggota biasa hanya melihat miliknya). */
  const swapMine = (d) => (d.swaps || []).find((w) => w.from_member === (me() && me().id));
  function dutyMineCard(d, ev) {
    const partners = (d.assignees || []).filter((a) => !a.me).map((a) => a.name);
    return `<div class="card">
      <div class="pills"><span class="pill accent">Tugas</span>${dutyPill(d.status)}</div>
      <div class="title">${esc(d.role)}</div>
      <div class="meta">${esc(ev.title)} · ${fmt(ev.starts_at)}</div>
      ${partners.length ? `<div class="meta">Bareng ${esc(partners.join(", "))}</div>` : ""}
      ${d.notes ? `<div class="meta pre" style="margin-top:6px">${esc(d.notes)}</div>` : ""}
      ${swapMine(d) ? `<div class="pills" style="margin-top:6px"><span class="pill warn">🔄 Menunggu ${esc(swapMine(d).to_name)} menggantikan kamu</span></div>` : ""}
      <div class="actions">
        ${d.status !== "confirmed" ? `<button class="btn primary sm" data-act="duty-yes" data-id="${d.id}" data-fx="stamp">👍 Siap</button>` : ""}
        ${d.status !== "declined" ? `<button class="btn sm" data-act="duty-no" data-id="${d.id}" data-fx="shake">Tidak bisa</button>` : ""}
        <button class="btn sm" data-act="chat" data-id="${d.id}">💬 Chat tugas${d.message_count ? ` (${d.message_count})` : ""}</button>
        ${swapMine(d) ? `<button class="btn sm" data-act="swap-cancel" data-id="${swapMine(d).id}">Batalkan permintaan</button>` : `<button class="btn sm" data-act="swap" data-id="${d.id}">🔄 Cari pengganti</button>`}
        ${isSharing(d.role) ? `<button class="btn sm" data-act="event-notes" data-id="${ev.id}">📝 Isi bahan di Notes acara</button>` : ""}
      </div>
      ${isSharing(d.role) ? `<div class="meta" style="margin-top:8px">Taruh bahan pertanyaan &amp; link di Notes acara supaya semua peserta bisa baca.</div>` : ""}</div>`;
  }
  function dutyLeadRow(d) {
    return `<div class="li">
      <div class="row between"><div class="grow"><div class="title">${esc(d.role)}</div>
        ${d.notes ? `<div class="meta pre">${esc(d.notes)}</div>` : ""}</div>
        <button class="btn sm" data-act="chat" data-id="${d.id}">💬${d.message_count ? " " + d.message_count : ""}</button></div>
      ${(d.swaps || []).map((w) => `<div class="pills" style="margin-top:6px"><span class="pill warn">🔄 Menunggu ${esc(w.to_name)} menggantikan ${esc(w.from_name)}</span>
        <button class="btn link" data-act="swap-cancel" data-id="${w.id}">Batalkan</button></div>`).join("")}
      <div class="pills" style="margin-top:6px">${d.assignees.map((a) =>
        `<span class="pill ${a.status === "confirmed" ? "ok" : a.status === "declined" ? "danger" : "warn"}" title="${esc(a.reason || "")}">${esc(a.name)}${a.status === "declined" ? " ✕" : a.status === "confirmed" ? " ✓" : " ?"}</span>`).join("")}</div>
      <div class="row" style="gap:10px;margin-top:4px"><button class="btn link" data-act="edit-duty" data-id="${d.id}">Ubah</button>
        <button class="btn link danger-text" data-act="delete-duty" data-id="${d.id}">Hapus</button>
        <button class="btn link" data-act="swap" data-id="${d.id}">Cari pengganti</button>
        ${d.assignees.some((a) => a.me) ? `<button class="btn link" data-act="${d.assignees.find((a) => a.me).status === "confirmed" ? "duty-no" : "duty-yes"}" data-id="${d.id}">${d.assignees.find((a) => a.me).status === "confirmed" ? "Saya tidak bisa" : "Saya siap"}</button>` : ""}</div>
    </div>`;
  }
  RENDER.duties = () => {
    const { events, duties } = state.duties;
    const upcoming = events.filter((e) => !isPast(e) && e.status !== "cancelled");
    const past = events.filter((e) => isPast(e)).reverse();
    let h = "";
    if (lead()) {
      h += `<div class="meta" style="margin:2px 2px 8px">Semua jadwal tugas. Anggota hanya melihat tugas miliknya.</div>`;
      if (!upcoming.length) h += `<div class="card empty">Belum ada acara mendatang. Buat acara dulu di tab Acara.</div>`;
      h += upcoming.map((e) => {
        const ds = duties.filter((d) => d.event_id === e.id);
        const open = ds.reduce((a, d) => a + d.assignees.filter((x) => x.status !== "confirmed").length, 0);
        return `<div class="group-title"><span>${esc(e.title)} · ${fmt(e.starts_at, false)}</span>${open ? `<span class="pill warn">${open} belum siap</span>` : ds.length ? `<span class="pill ok">Lengkap</span>` : ""}</div>
          <div class="card flat">${ds.map(dutyLeadRow).join("") || `<div class="li meta">Belum ada tugas.</div>`}
          <div class="li"><button class="btn sm" data-act="new-duty" data-event="${e.id}">+ Tambah tugas</button></div></div>`;
      }).join("");
    } else {
      const mine = duties.map((d) => ({ d, e: events.find((x) => x.id === d.event_id) })).filter((x) => x.e);
      const up = mine.filter((x) => !isPast(x.e)).sort((a, b) => a.e.starts_at.localeCompare(b.e.starts_at));
      const done = mine.filter((x) => isPast(x.e));
      h += `<div class="group-title">Tugasku</div>`;
      h += up.length ? up.map((x) => dutyMineCard({ ...x.d, status: (x.d.assignees.find((a) => a.me) || {}).status }, x.e)).join("")
        : `<div class="card empty">Belum ada jadwal tugas untukmu.</div>`;
      if (done.length) h += `<div class="group-title">Sudah lewat</div>` + done.map((x) => `<div class="card"><div class="title">${esc(x.d.role)}</div><div class="meta">${esc(x.e.title)} · ${fmt(x.e.starts_at)}</div></div>`).join("");
    }
    if (lead() && past.length) h += `<div class="meta" style="text-align:center;margin-top:8px">${past.length} acara 14 hari terakhir disembunyikan.</div>`;
    return h;
  };

  /** Cari pengganti: tampilkan SEMUA anggota aktif yang belum bertugas; hanya yang dipilih yang dikirimi permintaan. */
  async function swapSheet(dutyId) {
    const o = await api("duties.swap_options", { duty_id: dutyId });
    const duty = state.duties.duties.find((d) => d.id === dutyId);
    const ev = state.duties.events.find((e) => e.id === duty.event_id);
    const mine = o.assignees.find((a) => a.me);
    const defFrom = mine ? mine.id : o.assignees.length === 1 ? o.assignees[0].id : "";
    const pickFrom = lead() && o.assignees.length > 1;
    openSheet("Cari pengganti", `
      <div class="meta" style="margin-bottom:10px"><b>${esc(duty.role)}</b> · ${esc(ev.title)} · ${fmt(ev.starts_at)}</div>
      ${pickFrom ? `<label class="field"><span>Siapa yang digantikan?</span><select id="sw-from">${defFrom ? "" : '<option value="">Pilih…</option>'}${o.assignees.map((a) =>
        `<option value="${a.id}" ${a.id === defFrom ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : ""}
      <div class="field"><span>Pilih pengganti (yang sudah kamu mintai tolong)</span></div>
      <div id="sw-list">${o.candidates.map((c) => `<label class="member-pick"><input type="radio" name="sw-to" value="${c.id}"/><span>${esc(c.name)}</span></label>`).join("")
        || `<div class="meta">Tidak ada anggota lain yang bisa dipilih.</div>`}</div>
      <div class="meta" style="margin:10px 0">Hanya orang yang kamu pilih yang dikirimi permintaan lewat bot. Tugasnya baru pindah setelah dia menekan "Saya ambil".</div>
      <button class="btn primary block" id="sw-go" disabled>Kirim permintaan</button>`, (el) => {
      const go = $("#sw-go", el);
      el.addEventListener("change", () => { go.disabled = !$('input[name="sw-to"]:checked', el); });
      go.onclick = () => act(async () => {
        const to = $('input[name="sw-to"]:checked', el);
        const from = pickFrom ? $("#sw-from", el).value : defFrom;
        if (!to) throw new Error("Pilih satu orang pengganti.");
        if (!from) throw new Error("Pilih siapa yang digantikan.");
        const r = await api("duties.swap_request", { duty_id: dutyId, to_member_id: to.value, from_member_id: from });
        hapticN("success"); closeSheet(); toast(`Permintaan terkirim ke ${r.to}`); await reloadAll("duties", "home");
      });
    });
  }

  /** Daftar ulang tahun, mulai dari yang terdekat. */
  async function birthdaySheet() {
    const { items } = await api("birthdays.list");
    const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const when = (n) => n === 0 ? `<span class="pill ok">Hari ini 🎉</span>` : n === 1 ? `<span class="pill warn">Besok</span>` : `<span class="meta">${n} hari lagi</span>`;
    let h = "", last = 0;
    for (const b of items) {
      if (b.month !== last) h += `${last ? "</div>" : ""}<div class="group-title">${BULAN[b.month - 1]}</div><div class="card flat">`;
      last = b.month;
      h += `<div class="li row between"><div class="grow"><b>${esc(b.name)}</b>${b.me ? ` <span class="pill accent">Kamu</span>` : ""}<div class="meta">${b.day} ${BULAN[b.month - 1]}</div></div>${when(b.in_days)}</div>`;
    }
    openSheet("Ulang tahun", items.length ? h + "</div>" : `<div class="card empty">Belum ada data ulang tahun.</div>`);
  }

  function faqSheet() {
    const Q = [
      ["Tombol Absen myJPCC cuma membuka myjpcc.org, bukan aplikasinya", "Nyalakan <b>In-App Browser</b> di pengaturan Telegram, lalu ketuk tombol Absen lagi: link akan langsung membuka aplikasi myJPCC. Kalau tetap tidak, ketuk <b>📋 Salin link</b>, tempel di WhatsApp atau browser, lalu buka dari sana."],
      ["Bagaimana cara absen?", "Di tab Acara, tekan <b>✅ Hadir</b> dulu. Setelah itu muncul tombol <b>📝 Absen myJPCC</b> yang membuka halaman absen acara itu di aplikasi myJPCC."],
      ["Saya mau ubah kehadiran", "Tekan lagi <b>✅ Hadir</b> atau <b>Tidak bisa</b> di kartu acara. Bisa diubah kapan saja sebelum acara."],
      ["Saya tidak bisa bertugas", "Buka tab Jadwal → <b>🔄 Cari pengganti</b> → pilih orang yang sudah kamu mintai tolong. Dia dapat pesan di bot dan tugasnya pindah setelah dia menekan <b>Saya ambil</b>. Kalau cuma mau memberi tahu DL/CT, tekan <b>Tidak bisa</b>."],
      ["Bot tidak mengirim pesan ke saya", "Buka bot DATE-ssistant di Telegram dan tekan <b>Start</b>, lalu di menu ⋯ pastikan <b>Pengingat</b> menyala dan notifikasi bot sudah aktif. Cek juga chat bot tidak di-mute."],
      ["Bisa lewat chat bot saja?", "Bisa. Di chat bot ketik <b>/</b> untuk melihat daftar command, misalnya /hadir, /jadwal, /bayar, /klaim, dan /tagihan. Ketik /bantuan untuk caranya."],
      ["Kapan saya dapat pengingat?", "Jam 08.00, 12.00 dan 18.00 WIB, tetapi hanya kalau ada yang perlu kamu tindak lanjuti (konfirmasi hadir, tugas, outstanding). Pengingat tagihan hanya tanggal 25 dan 1. Klaim kas dan yang masih menunggu keputusanmu diingatkan tiap 08.00. Kalau ada yang berulang tahun, semua anggota dikabari jam 00.00."],
      ["Nama saya tidak dikenali di jadwal", "Nama di Google Sheet dicocokkan dengan nama Telegram-mu. Kalau salah atau tidak cocok, kabari DL/CT supaya alias namanya ditambahkan."],
      ["Resolusi tahunan itu apa?", "Fitur tambahan di menu ⋯. Resolusi yang sudah kamu tetapkan otomatis disalin ke Notes pribadimu dan tidak terhapus."],
    ];
    openSheet("FAQ & bantuan", `<div class="faq">${Q.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join("")}</div>`);
  }

  async function dutySheet(duty, eventId) {
    if (!state.members) await load.members();
    if (!state.duties) await load.duties();
    const events = state.duties.events.filter((e) => !isPast(e) && e.status !== "cancelled");
    const chosen = new Set(duty ? duty.assignees.map((a) => a.member_id) : []);
    const evId = duty ? duty.event_id : eventId || (events[0] && events[0].id);
    if (!evId) return toast("Buat acara dulu di tab Acara.");
    const role = duty ? duty.role : "Konsumsi";
    openSheet(duty ? "Ubah jadwal tugas" : "Jadwal tugas baru", `
      <label class="field"><span>Acara</span><select id="d-event" ${duty ? "disabled" : ""}>${(duty ? state.duties.events : events).map((e) =>
        `<option value="${e.id}" ${e.id === evId ? "selected" : ""}>${esc(e.title)} · ${fmt(e.starts_at, false)}</option>`).join("")}</select></label>
      <label class="field"><span>Tugas</span><div class="chips" id="d-presets" style="margin-bottom:12px">${DUTY_PRESETS.map((p) =>
        `<button class="chip" data-preset="${esc(p)}" aria-pressed="${p === role}">${esc(p)}</button>`).join("")}</div>
        <input type="text" id="d-role" maxlength="60" value="${esc(role)}"/></label>
      <label class="field"><span>Catatan untuk yang bertugas (opsional)</span><textarea id="d-notes" maxlength="500" style="min-height:60px" placeholder="mis. untuk 15 orang, budget dari kas Rp300.000">${esc(duty ? duty.notes || "" : "")}</textarea></label>
      <div class="group-title" style="margin-top:4px">Yang bertugas <span class="meta" id="d-count"></span></div>
      <div id="d-members">${state.members.filter((m) => !m.status || m.status === "active").map((m) => `<label class="member-pick"><input type="checkbox" value="${m.id}" ${chosen.has(m.id) ? "checked" : ""}/><span>${esc(m.name)} <span class="meta">${m.role ? esc(ROLE[m.role].replace(/ \(.+\)/, "")) : ""}</span></span></label>`).join("")}</div>
      <label class="check"><input type="checkbox" id="d-notify" checked/><span>Kabari yang bertugas lewat bot (minta konfirmasi)</span></label>
      <button class="btn primary block" id="d-save">${duty ? "Simpan" : "Buat jadwal"}</button>`, (el) => {
      const count = () => {
        const n = $$("#d-members input:checked", el).length;
        const hint = /konsumsi/i.test($("#d-role", el).value) ? " · konsumsi biasanya 2 orang" : "";
        $("#d-count", el).textContent = `${n} dipilih${hint}`;
      };
      count();
      el.addEventListener("change", count);
      $("#d-role", el).addEventListener("input", count);
      $$("[data-preset]", el).forEach((b) => (b.onclick = () => {
        $("#d-role", el).value = b.dataset.preset;
        $$("[data-preset]", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
        count();
      }));
      $("#d-save", el).onclick = () => act(async () => {
        const r = await api("duties.save", {
          id: duty && duty.id, event_id: $("#d-event", el).value, role: $("#d-role", el).value, notes: $("#d-notes", el).value,
          member_ids: $$("#d-members input:checked", el).map((c) => c.value), notify: $("#d-notify", el).checked,
        });
        hapticN("success"); closeSheet();
        toast(r.sent ? `Tersimpan · ${r.sent} orang dikabari` : "Tersimpan");
        await reloadAll("duties", "home");
      });
    });
  }

  async function chatSheet(dutyId) {
    const data = await api("duties.messages", { duty_id: dutyId });
    const isKonsumsi = /konsumsi/i.test(data.duty.role);
    const bubbles = (msgs) => msgs.length ? msgs.map((m) => `<div class="bubble ${m.mine ? "mine" : ""}">
        ${m.mine ? "" : `<div class="who">${esc(m.name)}</div>`}<div class="pre">${esc(m.body)}</div>
        <div class="t">${new Date(m.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div></div>`).join("")
      : `<div class="meta" style="text-align:center;padding:16px">${isKonsumsi ? "Tulis kamu bawa apa, supaya partnermu tidak bawa yang sama." : "Belum ada pesan. Mulai koordinasi di sini."}</div>`;
    openSheet(`💬 ${data.duty.role}`, `
      <div class="meta">${esc(data.event.title)} · ${fmt(data.event.starts_at)}</div>
      <div class="pills" style="margin:6px 0 10px">${data.assignees.map((a) => `<span class="pill ${a.status === "confirmed" ? "ok" : a.status === "declined" ? "danger" : "warn"}">${a.me ? "Kamu" : esc(a.name)}</span>`).join("")}</div>
      <div class="chat" id="chat">${bubbles(data.messages)}</div>
      <div class="chat-input"><input type="text" id="chat-in" maxlength="1000" placeholder="${isKonsumsi ? "Aku bawa…" : "Tulis pesan…"}"/>
        <button class="btn primary" id="chat-send">Kirim</button></div>`, (el) => {
      const box = $("#chat", el); box.scrollTop = box.scrollHeight;
      let last = data.messages.length;
      const refresh = async () => {
        try {
          const d = await api("duties.messages", { duty_id: dutyId });
          if (d.messages.length !== last) { last = d.messages.length; box.innerHTML = bubbles(d.messages); box.scrollTop = box.scrollHeight; }
        } catch (_) { /* abaikan saat polling */ }
      };
      clearInterval(state.chatTimer);
      state.chatTimer = setInterval(() => { if (!act.busy) refresh(); }, 8000);
      const send = () => {
        const v = $("#chat-in", el).value.trim();
        if (!v) return;
        act(async () => { await api("duties.post", { duty_id: dutyId, body: v }); $("#chat-in", el).value = ""; await refresh(); });
      };
      $("#chat-send", el).onclick = send;
      $("#chat-in", el).addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    });
  }

  // =====================================================================
  // NOTES ACARA (semua anggota bisa baca & menulis, dengan nama)
  // =====================================================================
  async function eventNotesSheet(eventId, editId) {
    const d = await api("event_notes.list", { event_id: eventId });
    const editing = editId ? d.notes.find((n) => n.id === editId) : null;
    openSheet("📝 Notes acara", `
      <div class="title">${esc(d.event.title)}</div><div class="meta">${fmt(d.event.starts_at)}${d.event.location ? " · " + esc(d.event.location) : ""}</div>
      <div class="meta" style="margin:6px 0 12px">Semua anggota bisa membaca &amp; menambah notes di sini, tampil dengan namamu. Cocok untuk bahan pertanyaan, ayat, dan link.</div>
      ${d.notes.length ? d.notes.map((n) => `<div class="card" style="box-shadow:var(--bshadow);margin-bottom:16px">
        <div class="row between" style="align-items:flex-start"><div class="grow"><span class="title">${n.mine ? "Kamu" : esc(n.name)}</span>
          ${n.duty_roles.map((r) => `<span class="pill accent" style="margin-left:6px">${esc(r)}</span>`).join("")}
          <div class="meta">${new Date(n.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${n.edited ? " · diedit" : ""}</div></div>
          <div class="row" style="gap:10px">${n.mine ? `<button class="btn link" data-act="enote-edit" data-event="${eventId}" data-id="${n.id}">Ubah</button>` : ""}
            ${n.can_delete ? `<button class="btn link danger-text" data-act="enote-del" data-event="${eventId}" data-id="${n.id}">Hapus</button>` : ""}</div></div>
        <div class="pre" style="margin-top:8px">${linkify(n.body)}</div></div>`).join("") : `<div class="card empty" style="box-shadow:none">Belum ada notes untuk acara ini.</div>`}
      <label class="field" style="margin-top:6px"><span>${editing ? "Ubah notes-mu" : "Tambah notes"}</span>
        <textarea id="en-body" maxlength="4000" placeholder="mis. Pertanyaan diskusi:&#10;1. …&#10;Link: https://…">${editing ? esc(editing.body) : ""}</textarea></label>
      <button class="btn primary block" id="en-save">${editing ? "Simpan perubahan" : "Tambah notes"}</button>
      ${editing ? `<button class="btn block" data-act="event-notes" data-id="${eventId}" style="margin-top:10px">Batal</button>` : ""}`, (el) => {
      $("#en-save", el).onclick = () => act(async () => {
        await api("event_notes.save", { event_id: eventId, id: editing && editing.id, body: $("#en-body", el).value });
        hapticN("success"); toast(editing ? "Notes diperbarui" : "Notes ditambahkan");
        await eventNotesSheet(eventId);
        if (state.events) load.events().then(() => { if (state.tab === "events") rerender(); }).catch(() => {});
      });
    });
  }

  // =====================================================================
  // UANG KAS: klaim, tagihan dari teks (ditahan untuk cek akhir), laporan
  // =====================================================================
  const CLAIM_ST = {
    review: ["Ditahan, belum dijalankan", "warn"], submitted: ["Menunggu dibayar", "warn"], needs_fix: ["Perlu diperbaiki", "danger"],
    paid: ["Sudah ditransfer, cek rekening", "accent"], not_received: ["Belum masuk, dicek ulang", "danger"], done: ["Selesai", "ok"],
  };
  const claimPill = (s) => `<span class="pill ${CLAIM_ST[s][1]}">${CLAIM_ST[s][0]}</span>`;
  /** Yang menunggu tindakan saya: bayar klaim, jawab transfer, perbaiki, atau jalankan yang masih ditahan. */
  function kasTodo() {
    const k = state.kas;
    if (!k) return { pay: [], mine: [], drafts: [], approvals: [] };
    return {
      pay: k.holder.me ? k.claims.filter((c) => c.status === "submitted" || c.status === "not_received") : [],
      mine: k.claims.filter((c) => (c.mine && ["review", "needs_fix"].includes(c.status)) || c.to_confirm),
      drafts: k.drafts.filter((d) => d.status !== "waiting"), approvals: k.approvals || [],
    };
  }
  const kasTodoCount = () => { const t = kasTodo(); return t.pay.length + t.mine.length + t.drafts.length + t.approvals.length; };
  function claimCard(c) {
    const todoPay = state.kas.holder.me && (c.status === "submitted" || c.status === "not_received");
    let a = "";
    if (c.mine && c.status === "review") a = `<button class="btn primary" data-act="claim-review" data-id="${c.id}">Cek dan jalankan</button>`;
    else if (c.mine && c.status === "needs_fix") a = `<button class="btn primary" data-act="claim-edit" data-id="${c.id}">Perbaiki klaim</button>`;
    else if (c.to_confirm) a = `<button class="btn primary" data-act="claim-ok" data-id="${c.id}" data-fx="stamp">Sudah masuk</button><button class="btn" data-act="claim-no" data-id="${c.id}" data-fx="shake">Belum masuk</button>`;
    if (todoPay) a = `<button class="btn primary" data-act="claim-pay" data-id="${c.id}">Cek dan bayar</button>`;
    return `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills">${claimPill(c.status)}</div>
        <div class="title">${c.mine ? "" : esc(c.claimant_name) + ": "}${esc(c.title)}</div>
        ${c.payee_self ? "" : `<div class="meta">Dibayarkan ke ${esc(c.payee_label)}</div>`}
        ${c.status === "needs_fix" && c.reason ? `<div class="meta late">“${esc(c.reason)}”</div>` : ""}</div><div class="amount">${rp(c.amount)}</div></div>
      <div class="actions">${a}<button class="btn link" data-act="claim-img" data-id="${c.id}">Struk</button>${c.has_payout ? `<button class="btn link" data-act="claim-img" data-id="${c.id}" data-which="payout">Bukti transfer</button>` : ""}
        ${c.mine && ["review", "needs_fix", "submitted"].includes(c.status) ? `<button class="btn link danger-text" data-act="claim-cancel" data-id="${c.id}">Batalkan</button>` : ""}</div></div>`;
  }
  const draftCard = (d) => `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill warn">${d.status === "waiting" ? "Menunggu persetujuan penerima" : "Ditahan, belum dijalankan"}</span></div>
      <div class="title">${esc(d.title)}</div><div class="meta">${KIND[d.kind]}${d.status === "waiting" ? `, menunggu ${esc(d.creditor_name)}` : ""}</div>${d.reason && d.status !== "waiting" ? `<div class="meta late">“${esc(d.reason)}”</div>` : ""}</div><div class="amount">${rp(d.total)}</div></div>
    <div class="actions">${d.status === "waiting" ? `<button class="btn link danger-text" data-act="draft-cancel" data-id="${d.id}">Batalkan</button>` : `<button class="btn primary" data-act="draft-review" data-id="${d.id}">Cek dan jalankan</button>`}</div></div>`;
  const approvalCard = (d) => `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill accent">Perlu persetujuanmu</span></div>
      <div class="title">${esc(d.title)}</div><div class="meta">Dihitungkan ${esc(d.by)}, ditransfer ke kamu</div></div><div class="amount">${rp(d.total)}</div></div>
    <div class="actions"><button class="btn primary" data-act="draft-answer" data-id="${d.id}">Cek dan setujui</button></div></div>`;
  function kasTodoHtml() {
    const t = kasTodo();
    return (t.pay.length ? `<div class="group-title">Klaim perlu kamu bayar</div>` + t.pay.map(claimCard).join("") : "")
      + (t.approvals.length || t.mine.length || t.drafts.length ? `<div class="group-title">Perlu kamu selesaikan</div>` + t.approvals.map(approvalCard).join("") + t.mine.map(claimCard).join("") + t.drafts.map(draftCard).join("") : "");
  }
  function claimsHtml() {
    const k = state.kas, t = new Set([...kasTodo().pay, ...kasTodo().mine].map((c) => c.id)), rest = k.claims.filter((c) => !t.has(c.id));
    return `<button class="btn primary block" style="margin:0 0 18px" data-act="claim-new">Klaim ke kas</button>${kasTodoHtml()}
      ${rest.length ? `<div class="group-title">Riwayat klaim</div>` + rest.slice(0, 30).map(claimCard).join("") : ""}
      ${k.claims.length || k.drafts.length ? "" : `<div class="card empty">Belum ada klaim. Belanja snack atau kue pakai uangmu dulu, lalu klaim di sini.</div>`}`;
  }

  const issuesHtml = (r) => r.issues.length
    ? r.issues.map((i) => `<div class="issue ${i.level}"><b>${i.level === "error" ? "Harus diperbaiki" : "Perlu dicek"}</b>${esc(i.text)}</div>`).join("")
    : `<div class="issue ok"><b>Tidak ada masalah</b>Tidak ditemukan yang dobel atau salah.</div>`;
  /** Cek akhir: tidak ada yang terkirim sebelum pengunggah menekan Jalankan. */
  function reviewSheet(title, body, r, runLabel, { run, edit, cancel }) {
    const warn = r.can_run && r.issues.length > 0;
    openSheet(title, `<div class="meta" style="margin-bottom:12px">Masih ditahan. Belum ada yang dikabari.</div>${issuesHtml(r)}${body}
      ${warn ? `<label class="check"><input type="checkbox" id="rv-ok"/><span>Sudah saya cek, tetap lanjutkan</span></label>` : ""}
      <button class="btn primary block" id="rv-run" ${r.can_run && !warn ? "" : "disabled"}>${runLabel}</button>
      <div class="actions"><button class="btn" id="rv-edit">Ubah</button><button class="btn link danger-text" id="rv-cancel">Batalkan</button></div>`, (el) => {
      const ok = $("#rv-ok", el);
      if (ok) ok.onchange = () => { $("#rv-run", el).disabled = !ok.checked; };
      $("#rv-run", el).onclick = () => act(async () => { const m = await run(!!(ok && ok.checked)); hapticN("success"); closeSheet(); toast(m); await reloadAll("bills", "home"); });
      $("#rv-edit", el).onclick = () => edit();
      $("#rv-cancel", el).onclick = async () => {
        if (!(await confirmBox("Batalkan dan buang yang ditahan ini?"))) return;
        act(async () => { await cancel(); closeSheet(); toast("Dibatalkan"); await reloadAll("bills", "home"); });
      };
    });
  }
  function claimReviewSheet({ claim: c, review: r }) {
    const self = state.kas.holder.me;
    reviewSheet("Cek akhir klaim", `<div class="card" style="box-shadow:none;background:var(--surface2)"><div class="row between"><b>${esc(c.title)}</b><b>${rp(c.amount)}</b></div>
        ${c.budget ? `<div class="meta">Budget ${rp(c.budget)}</div>` : ""}<div class="meta">Dibayarkan ke ${c.payee_self ? esc(state.kas.my_bank || "rekening belum diisi") : `${esc(c.payee_label)}${c.bank ? ` (${esc(c.bank)})` : ""}`}</div>
        <button class="btn link" data-act="claim-img" data-id="${c.id}">Lihat struk</button></div>`, r, `Jalankan klaim ${rp(c.amount)}`, {
      run: async (checked) => { await api("claims.run", { id: c.id, checked }); state.moneySeg = "claims"; return self ? "Klaim masuk ke daftar bayarmu" : `Terkirim ke ${state.kas.holder.name}`; },
      edit: () => claimSheet(c), cancel: () => api("claims.cancel", { id: c.id }),
    });
  }
  function claimSheet(c) {
    const ev = state.kas.events, evs = c && c.event_id && !ev.some((e) => e.id === c.event_id) ? [{ id: c.event_id, title: c.title }, ...ev] : ev;
    let cat = c ? c.category : evs.length ? "snack" : "kue", file = null;
    const LB = { kue: "Siapa yang ulang tahun?", lain: "Untuk keperluan apa?" };
    openSheet(c ? "Ubah klaim" : "Klaim ke kas", `
      <div class="field"><span class="flabel">Untuk apa?</span><div class="chips">${[["snack", "Snack DATE"], ["kue", "Kue ulang tahun"], ["lain", "Lainnya"]].map(([k, l]) =>
        `<button class="chip" data-cat="${k}" aria-pressed="${k === cat}">${l}</button>`).join("")}</div></div>
      <label class="field" id="cl-ev"><span>Acara</span><select id="cl-event">${evs.map((e) => `<option value="${e.id}" ${c && c.event_id === e.id ? "selected" : ""}>${esc(e.title)}${e.starts_at ? `, ${fmt(e.starts_at, false)}` : ""}</option>`).join("")}</select></label>
      <label class="field" id="cl-ti"><span id="cl-tl"></span><input type="text" id="cl-title" maxlength="100" value="${c && c.category !== "snack" ? esc(c.title.replace(/^Kue ulang tahun /, "")) : ""}"/></label>
      <label class="field"><span>Total di struk (Rp)</span><input type="text" inputmode="numeric" id="cl-amt" value="${c ? Number(c.amount).toLocaleString("id-ID") : ""}" placeholder="0"/></label>
      <label class="field"><span>Dibayarkan ke</span><select id="cl-payee"><option value="self">Rekening saya</option>
        ${(state.kas.payees || []).filter((p) => p.id !== me().id).map((p) => `<option value="${p.id}" ${c && !c.payee_self && c.payee_id === p.id ? "selected" : ""}>${esc(p.name)}${p.has_bank ? "" : " (rekening belum diisi)"}</option>`).join("")}
        <option value="other" ${c && c.payee_other ? "selected" : ""}>Rekening lain, ketik sendiri</option></select></label>
      <div id="cl-other"><div class="two"><label class="field"><span>Bank</span><input type="text" id="cl-bank" maxlength="60" value="${c ? esc(c.payee_bank || "") : ""}"/></label>
        <label class="field"><span>No. rekening</span><input type="text" inputmode="numeric" id="cl-acc" maxlength="40" value="${c ? esc(c.payee_account || "") : ""}"/></label></div>
        <label class="field"><span>Atas nama</span><input type="text" id="cl-hold" maxlength="120" value="${c ? esc(c.payee_name || "") : ""}"/></label></div>
      ${imagePicker(null, c ? "Foto struk (kosongkan kalau tidak diganti)" : "Foto atau screenshot struk")}
      <label class="field" style="margin-top:12px"><span>Catatan (opsional)</span><input type="text" id="cl-note" maxlength="300" value="${c ? esc(c.note || "") : ""}"/></label>
      <button class="btn primary block" id="cl-go">Cek dulu</button>`, (el) => {
      const draw = () => {
        $$("[data-cat]", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.cat === cat));
        $("#cl-ev", el).hidden = cat !== "snack"; $("#cl-ti", el).hidden = cat === "snack"; $("#cl-tl", el).textContent = LB[cat] || ""; $("#cl-other", el).hidden = $("#cl-payee", el).value !== "other";
      };
      $("#cl-payee", el).onchange = draw;
      draw(); bindPicker(el, (f) => { file = f; }); bindMoney($("#cl-amt", el));
      el.querySelector(".chips").onclick = (e) => { const b = e.target.closest("[data-cat]"); if (b) { cat = b.dataset.cat; draw(); } };
      $("#cl-go", el).onclick = () => act(async () => {
        if (cat === "snack" && !evs.length) throw new Error("Belum ada acara yang bisa dipilih. Pakai pilihan Lainnya.");
        if (!file && !c) throw new Error("Lampirkan foto atau screenshot struk.");
        const fd = new FormData();
        Object.entries({ action: "claims.save", id: c ? c.id : "", category: cat, event_id: $("#cl-event", el).value, title: $("#cl-title", el).value, amount: num($("#cl-amt", el)), payee: $("#cl-payee", el).value, payee_bank: $("#cl-bank", el).value, payee_account: $("#cl-acc", el).value, payee_name: $("#cl-hold", el).value, note: $("#cl-note", el).value })
          .forEach(([k, v]) => fd.append(k, v));
        if (file) { fd.append("file", file); fd.append("hash", file.srcHash || ""); }
        claimReviewSheet(await apiForm(fd)); load.kas().then(rerender).catch(() => {});
      });
    });
  }
  function payClaimSheet(c) {
    openSheet("Bayar klaim", `<div class="card" style="box-shadow:none;background:var(--surface2)"><div class="meta">${esc(c.claimant_name)}</div><div class="title">${esc(c.title)}</div>
        ${c.budget && c.amount > c.budget ? `<div class="meta late">${rp(c.amount - c.budget)} di atas budget</div>` : ""}${c.note ? `<div class="meta">“${esc(c.note)}”</div>` : ""}
        <button class="btn link" data-act="claim-img" data-id="${c.id}">Lihat struk</button>
        <div class="row between" style="margin-top:8px"><span class="big-number">${rp(c.amount)}</span><button class="btn sm" data-act="copy" data-text="${c.amount}">Salin</button></div>
        <div class="row between" style="margin-top:10px"><span class="grow">${esc(c.bank || "Rekening belum diisi")}${c.payee_self ? "" : `<br><span class="pill ${c.payee_other ? "warn" : "accent"}">${c.payee_other ? "Rekening diketik sendiri, cek nomornya" : "Bukan rekening pengaju"}</span>`}</span>${c.bank ? `<button class="btn sm" data-act="copy" data-text="${esc(c.bank)}">Salin</button>` : ""}</div></div>
      ${imagePicker(null, "Bukti transfer")}
      <button class="btn primary block" id="pc-go" disabled>Setujui dan kirim bukti</button>
      ${c.status === "submitted" ? `<label class="field" style="margin-top:20px"><span>Ada yang salah? Tulis alasannya</span><input type="text" id="pc-why" maxlength="300" placeholder="mis. struk tidak jelas"/></label>
        <button class="btn" id="pc-back">Kembalikan ke ${c.mine ? "klaimku" : esc(c.claimant_name)}</button>` : ""}`, (el) => {
      let file = null;
      bindPicker(el, (f) => { file = f; $("#pc-go", el).disabled = false; });
      $("#pc-go", el).onclick = () => act(async () => {
        const fd = new FormData(); fd.append("action", "claims.pay"); fd.append("id", c.id); fd.append("file", file);
        await apiForm(fd); hapticN("success"); closeSheet(); toast(c.mine ? "Tercatat di laporan kas" : `Bukti terkirim ke ${c.payee_other ? c.claimant_name : c.payee_label}`); await reloadAll("bills", "home");
      });
      const back = $("#pc-back", el);
      if (back) back.onclick = () => act(async () => { await api("claims.return", { id: c.id, reason: $("#pc-why", el).value }); closeSheet(); toast("Dikembalikan untuk diperbaiki"); await reloadAll("bills", "home"); });
    });
  }
  async function claimImage(id, which) {
    const r = await api("claims.image", { id, which });
    const old = document.querySelector(".img-over"); if (old) old.remove();
    const d = document.createElement("div"); d.className = "img-over"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Gambar");
    d.innerHTML = `<button class="btn">Tutup</button><img src="${esc(r.url)}" alt="${which === "payout" ? "Bukti transfer" : "Struk"}"/>`;
    d.onclick = () => d.remove(); document.body.appendChild(d); d.firstChild.focus();
  }

  // ---------- tagihan dari teks ----------
  const AI_PROMPT = "Hitung pembagian dari struk atau catatan yang saya kirim. Bagi diskon, service, dan pajak sebanding dengan pesanan tiap orang. Bulatkan ke rupiah penuh, dan pastikan jumlah semua orang sama persis dengan total yang dibayar. Kalau ada pesanan yang tidak jelas milik siapa, tanya dulu. Jawab hanya dengan teks polos tanpa penjelasan, satu orang satu baris, persis seperti format ini:\nNama: nominal (pesanan 1, pesanan 2)\n\nContoh:\nDewi: 85.000 (Bakmi ayam, es teh)\nAndi: 92.500 (Bakmi bakso, jus jeruk)\nTotal: 177.500";
  function bindMoney(i) { i.addEventListener("input", () => { const n = i.value.replace(/\D/g, ""); i.value = n ? Number(n).toLocaleString("id-ID") : ""; }); }
  const num = (i) => Number(i.value.replace(/\D/g, "")) || 0;
  async function splitSheet(d) {
    const members = (state.members || await load.members()).filter((x) => !x.status || x.status === "active");
    let kind = d ? d.kind : "patungan", shot = null;
    const { toText, fromText } = window.DATE_SPLIT;
    const m = me(), today = new Date(Date.now() + 7 * 3600e3), q = Math.floor(today.getUTCMonth() / 3), Q = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Okt–Des"];
    openSheet(d ? "Ubah tagihan" : "Tagihan dari teks", `
      ${lead() ? `<div class="chips" id="sp-kind" style="margin-bottom:14px"><button class="chip" data-k="patungan">Patungan</button><button class="chip" data-k="kas">Uang kas</button></div>` : ""}
      <label class="field"><span>Judul</span><input type="text" id="sp-title" maxlength="120" value="${d ? esc(d.title) : ""}" placeholder="mis. Makan malam Bakmi GM"/></label>
      <div id="sp-kas" hidden><div class="two" style="margin-bottom:14px"><input type="text" inputmode="numeric" id="sp-each" placeholder="Iuran per orang" aria-label="Iuran per orang"/><button class="btn" id="sp-fill">Isi semua anggota</button></div></div>
      <label class="field"><span>Satu orang satu baris. Tulis pesanannya di dalam kurung.</span><textarea id="sp-text" style="min-height:170px" placeholder="Dewi: 85.000 (Bakmi ayam, es teh)&#10;Andi: 92.500 (Bakmi bakso, jus jeruk)&#10;Total: 177.500">${d ? esc(toText(d.rows)) : ""}</textarea></label>
      <div class="actions" id="sp-tools" style="margin:0 0 14px"><button class="btn sm" id="sp-names">Isi nama anggota</button><button class="btn sm" id="sp-ai">Salin perintah untuk AI</button></div>
      <div class="two"><label class="field"><span>Total seharusnya (Rp)</span><input type="text" inputmode="numeric" id="sp-total" value="${d && d.total ? Number(d.total).toLocaleString("id-ID") : ""}"/></label>
        <label class="field"><span>Transfer sebelum</span><input type="date" id="sp-due" value="${d ? d.due_date || "" : ""}"/></label></div>
      <label class="field" id="sp-crw"><span>Transfer ke</span><select id="sp-cr">${members.map((x) => `<option value="${x.id}" ${x.id === (d ? d.creditor_id : m.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      ${imagePicker(null, "Struk atau screenshot hitungan (opsional)")}
      <button class="btn primary block" id="sp-go" style="margin-top:12px">Cek dulu</button>`, (el) => {
      const t = $("#sp-text", el), total = $("#sp-total", el);
      const draw = () => {
        $$("[data-k]", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === kind));
        $("#sp-kas", el).hidden = kind !== "kas"; $("#sp-tools", el).hidden = kind === "kas"; const c = $("#sp-crw", el); if (c) c.hidden = kind === "kas";
      };
      draw(); bindMoney(total); bindMoney($("#sp-each", el)); bindPicker(el, (f) => { shot = f; });
      if ($("#sp-kind", el)) $("#sp-kind", el).onclick = (e) => {
        const b = e.target.closest("[data-k]"); if (!b) return; kind = b.dataset.k; draw();
        if (kind === "kas" && !$("#sp-title", el).value) $("#sp-title", el).value = `Iuran kas ${Q[q]} ${today.getUTCFullYear()}`;
      };
      $("#sp-fill", el).onclick = () => {
        const v = num($("#sp-each", el)); if (!v) return toast("Isi iuran per orang dulu.");
        t.value = toText(members.map((x) => ({ name: x.name, amount: v }))); total.value = (v * members.length).toLocaleString("id-ID");
      };
      $("#sp-names", el).onclick = async () => {
        if (t.value.trim() && !(await confirmBox("Ganti isi kotak dengan daftar nama anggota?"))) return;
        t.value = members.map((x) => `${x.name}: `).join("\n"); t.focus();
      };
      $("#sp-ai", el).onclick = () => copy(AI_PROMPT);
      t.addEventListener("paste", () => setTimeout(() => { const r = fromText(t.value); if (r.total && !num(total)) total.value = r.total.toLocaleString("id-ID"); }));
      $("#sp-go", el).onclick = () => act(async () => {
        const r = fromText(t.value), fd = new FormData();
        if (r.total && !num(total)) total.value = r.total.toLocaleString("id-ID");
        if (r.bad.length) throw new Error(`Baris ini tidak terbaca: “${r.bad[0].slice(0, 60)}”. Tulis nama, lalu nominal.`);
        Object.entries({ action: "drafts.save", id: d ? d.id : "", kind, title: $("#sp-title", el).value, total: num(total), due_date: $("#sp-due", el).value, creditor_id: $("#sp-cr", el) ? $("#sp-cr", el).value : "", rows: JSON.stringify(r.rows) })
          .forEach(([k, v]) => fd.append(k, v));
        if (shot) { fd.append("file", shot); fd.append("hash", shot.srcHash || ""); }
        draftReviewSheet((await apiForm(fd)).draft); load.kas().then(rerender).catch(() => {});
      });
    });
  }
  const splitCard = (d, r) => `<div class="card" style="box-shadow:none;background:var(--surface2)"><b>${esc(d.title)}</b><div class="meta">Transfer ke ${esc(d.creditor_name)}${d.due_date ? `, sebelum ${fmtD(d.due_date)}` : ""}</div>
      ${r.rows.map((x) => `<div class="row between split-row"><span class="grow">${esc(x.member || x.name)}${x.member && x.member.toLowerCase() !== x.name.toLowerCase() ? ` <span class="meta">(tertulis ${esc(x.name)})</span>` : ""}
        ${x.flag ? `<span class="pill danger">${esc(x.flag)}</span>` : x.own ? `<span class="meta">tidak ditagih</span>` : ""}${x.detail ? `<div class="meta">${esc(x.detail)}</div>` : ""}</span><b>${rp(x.amount)}</b></div>`).join("")}
      <div class="row between split-row"><b>Jumlah</b><b>${rp(r.sum)}</b></div></div>`;
  function draftReviewSheet(d) {
    const r = d.review, n = r.rows.filter((x) => !x.own).length;
    reviewSheet("Cek akhir tagihan", splitCard(d, r), r, !lead() && d.creditor_id !== me().id ? `Minta persetujuan ${esc(d.creditor_name)}` : `Jalankan, tagih ${n} orang`, {
      run: async (checked) => { const x = await api("drafts.run", { id: d.id, checked }); state.moneySeg = "managed"; return x.waiting ? `Menunggu persetujuan ${x.creditor_name}` : `${x.count} tagihan dibuat`; },
      edit: () => act(() => splitSheet(d)), cancel: () => api("drafts.cancel", { id: d.id }),
    });
  }

  /** Penerima menyetujui tagihan yang dihitungkan orang lain. */
  async function answerSheet(id) {
    const { draft: d } = await api("drafts.peek", { id }), r = d.review;
    openSheet("Setujui tagihan", `<div class="meta" style="margin-bottom:12px">Dihitungkan ${esc(d.by)}. Yang lain baru ditagih setelah kamu setuju.</div>${issuesHtml(r)}${splitCard(d, r)}
      <button class="btn primary block" id="an-ok" ${r.can_run ? "" : "disabled"}>Setuju, kirim tagihannya</button>
      <label class="field" style="margin-top:20px"><span>Belum benar? Tulis apa yang perlu diubah</span><input type="text" id="an-why" maxlength="300"/></label><button class="btn" id="an-no">Kembalikan ke ${esc(d.by)}</button>`, (el) => {
      const go = (accept) => act(async () => { const x = await api("drafts.answer", { id, accept, reason: $("#an-why", el).value }); hapticN("success"); closeSheet(); toast(accept ? `${x.count} tagihan dibuat` : "Dikembalikan"); await reloadAll("bills", "home"); });
      $("#an-ok", el).onclick = () => go(true); $("#an-no", el).onclick = () => go(false);
    });
  }

  async function reportSheet(month) {
    const r = await api("kas.report", { month }), [y, mo] = r.month.split("-").map(Number);
    const step = (n) => { const x = new Date(Date.UTC(y, mo - 1 + n, 1)); return x.toISOString().slice(0, 7); };
    const line = (a, b, c = "") => `<div class="row between split-row"><span class="grow">${a}</span><b class="${c}">${b}</b></div>`;
    openSheet("Laporan kas", `<div class="row between" style="margin-bottom:12px"><button class="btn sm" data-act="kas-report" data-month="${step(-1)}" aria-label="Bulan sebelumnya">‹</button>
        <b>${new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })}</b>
        <button class="btn sm" data-act="kas-report" data-month="${step(1)}" aria-label="Bulan berikutnya" ${r.month >= todayYMD().slice(0, 7) ? "disabled" : ""}>›</button></div>
      <div class="card"><div class="meta">Saldo akhir</div><div class="big-number">${rp(r.closing)}</div>${line("Saldo awal", rp(r.opening))}${line("Uang masuk", "+ " + rp(r.in))}${line("Uang keluar", "− " + rp(r.out))}</div>
      <div class="group-title">Uang masuk</div><div class="card">${r.income.map((i) => line(`${esc(i.title)}<div class="meta">${i.count} orang</div>`, rp(i.amount))).join("") || `<span class="meta">Belum ada.</span>`}</div>
      <div class="group-title">Uang keluar</div><div class="card">${r.expenses.map((x) => `${line(`${esc(x.title)}<div class="meta">${fmtD(x.day)}, ${esc(x.who)}${x.payee ? `, dibayarkan ke ${esc(x.payee)}` : ""}${x.over ? ` · <span class="late">${rp(x.over)} di atas budget</span>` : ""}</div>`, rp(x.amount))}
        <button class="btn link" data-act="claim-img" data-id="${x.id}">Lihat struk</button>`).join("") || `<span class="meta">Belum ada.</span>`}</div>
      ${r.dues.length ? `<div class="group-title">Iuran, status saat ini</div><div class="card">${r.dues.map((x) => line(`${esc(x.title)}${x.unpaid && x.unpaid.length ? `<div class="meta">Belum: ${esc(x.unpaid.join(", "))}</div>` : ""}`, `${x.paid} dari ${x.total}`)).join("")}</div>` : ""}
      <div class="meta">Dipegang ${esc(r.holder)}. Struk pengeluaran bisa dibuka semua anggota.</div>`);
  }

  // =====================================================================
  // UANG: bill struk, bayar beberapa hutang sekaligus, approve penalang
  // =====================================================================
  const breakdown = (items, disc, extra) => `item ${rp(items)}${disc ? ` − diskon ${rp(disc)}` : ""}${extra ? ` ${extra < 0 ? "−" : "+"} service/pajak ${rp(Math.abs(extra))}` : ""}`;
  const payStatus = (s) => s === "paid" ? `<span class="pill ok">Lunas</span>` : s === "submitted" ? `<span class="pill warn">Menunggu approve</span>` : `<span class="pill danger">Belum ditransfer</span>`;
  const billName = (b) => esc(b.place || b.title) + (b.bill_date ? ` <span class="meta">· ${fmtD(b.bill_date)}</span>` : "");
  RENDER.money = () => {
    const b = state.bills;
    const unpaid = b.toPay.filter((i) => i.status === "unpaid");
    const waiting = b.toPay.filter((i) => i.status === "submitted");
    const paid = b.toPay.filter((i) => i.status === "paid");
    const openManaged = b.managed.filter((x) => !x.closed).length;
    if (!state.paySel) state.paySel = new Set(unpaid.map((i) => i.id));
    const seg = state.moneySeg === "managed" && !b.managed.length && b.toApprove.length ? "approve" : state.moneySeg;
    let h = `<div class="seg"><button data-seg="pay" class="${seg === "pay" ? "active" : ""}">Bayar (${unpaid.length})</button>
      <button data-seg="approve" class="${seg === "approve" ? "active" : ""}">Approve (${b.toApprove.length})</button>
      <button data-seg="managed" class="${seg === "managed" ? "active" : ""}">Tagihan (${openManaged})</button>
      ${state.kas ? `<button data-seg="claims" class="${seg === "claims" ? "active" : ""}">Klaim (${kasTodoCount()})</button>` : ""}</div>`;
    if (state.kas) h += `<button class="card clickable row between kas-bar" data-act="kas-report"><span><span class="meta">Saldo kas</span><br><b>${rp(state.kas.saldo)}</b></span><span class="lnk">Laporan kas</span></button>`;
    if (seg === "claims" && state.kas) return h + claimsHtml();
    if (seg === "managed" && state.kas) h += state.kas.drafts.map(draftCard).join("");

    if (seg === "pay") {
      if (!b.toPay.length) h += `<div class="card empty"><div class="big">🙌</div>Tidak ada outstanding.</div>`;
      // kelompokkan per penalang: satu transfer + satu bukti untuk semua hutang ke orang yang sama
      const byCred = {};
      unpaid.forEach((i) => (byCred[i.creditor_id] ||= []).push(i));
      for (const [cid, list] of Object.entries(byCred)) {
        const sel = list.filter((i) => state.paySel.has(i.id));
        const total = sel.reduce((a, i) => a + Number(i.amount), 0);
        h += `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow">
            <div class="meta">Transfer ke</div><div class="title">${esc(list[0].creditor_name)}</div></div>
            <div style="text-align:right"><div class="meta">Total hutang</div><div class="amount">${rp(list.reduce((a, i) => a + Number(i.amount), 0))}</div></div></div>
          ${list[0].bank ? `<div class="meta" style="margin-top:8px">Rekening: <span class="copy" data-act="copy" data-text="${esc(list[0].bank)}">${esc(list[0].bank)}</span></div>`
            : `<div class="meta late" style="margin-top:8px">${esc(list[0].creditor_name)} belum mengisi rekening.</div>`}
          <div style="margin-top:10px">${list.map((i) => `<label class="pay-row">
              <input type="checkbox" data-act="pay-toggle" data-id="${i.id}" ${state.paySel.has(i.id) ? "checked" : ""}/>
              <span class="grow"><span class="title">${billName(i.bill)}</span>
                <span class="meta">${KIND[i.bill.kind]}${i.bill.due_date ? ` · <span class="${overdue(i.bill.due_date) ? "late" : ""}">sebelum ${fmtD(i.bill.due_date)}</span>` : ""}</span>${i.detail ? `<span class="meta">${esc(i.detail)}</span>` : ""}</span>
              <span class="amount">${rp(i.amount)}</span></label>
              <div class="pay-sub">${i.items_amount != null && i.items_amount !== i.amount ? `<span class="meta">${breakdown(i.items_amount, i.discount_amount, i.amount - i.items_amount + (i.discount_amount || 0))}</span>` : "<span></span>"}
                <button class="btn link" data-act="bill-detail" data-id="${i.bill_id}">Rincian</button></div>`).join("")}</div>
          <button class="btn primary block" data-act="pay" data-creditor="${cid}" ${sel.length ? "" : "disabled"}>${sel.length ? `Bayar ${rp(total)} (${sel.length} hutang)` : "Pilih hutang yang mau dibayar"}</button></div>`;
      }
      if (waiting.length) {
        h += `<div class="group-title">Menunggu approve penalang</div><div class="card flat">` + waiting.map((i) => `<div class="li row between">
          <div class="grow"><div class="title">${billName(i.bill)}</div><div class="meta">ke ${esc(i.creditor_name)}</div></div>
          <div style="text-align:right"><div class="amount">${rp(i.amount)}</div><button class="btn link" data-act="proof" data-item="${i.id}">Bukti</button></div></div>`).join("") + `</div>`;
      }
      if (paid.length) {
        h += `<div class="group-title">Lunas</div><div class="card flat">` + paid.slice(0, 15).map((i) => `<div class="li row between">
          <div class="grow"><div class="title">${billName(i.bill)}</div><div class="meta">ke ${esc(i.creditor_name)}</div></div>
          <div class="amount">${rp(i.amount)}</div></div>`).join("") + `</div>`;
      }
    } else if (seg === "approve") {
      h += `<div class="meta" style="margin:0 4px 12px">Bukti transfer untuk kamu sebagai penalang. Hutang baru selesai setelah kamu approve.</div>`;
      if (!b.toApprove.length) h += `<div class="card empty">Tidak ada bukti transfer yang menunggu approve-mu.</div>`;
      h += b.toApprove.map((p) => `<div class="card"><div class="row between" style="align-items:flex-start">
          <div class="grow"><div class="title">${esc(p.debtor_name)}</div><div class="meta">${fmt(p.created_at)}</div></div>
          <div class="amount">${rp(p.amount)}</div></div>
        <div style="margin-top:8px">${p.items.map((i) => `<div class="row between meta"><span class="ellipsis">${esc(i.title)}</span><span>${rp(i.amount)}</span></div>`).join("")}</div>
        ${p.note ? `<div class="meta pre" style="margin-top:6px">“${esc(p.note)}”</div>` : ""}
        <div class="actions"><button class="btn primary" data-act="proof" data-pay="${p.id}">Cek bukti &amp; approve</button></div></div>`).join("");
    } else {
      if (!b.managed.length) h += `<div class="card empty">Belum ada tagihan. Buat lewat tombol + di kanan bawah.</div>`;
      h += b.managed.map((bill) => {
        const total = bill.items.reduce((a, i) => a + Number(i.amount), 0);
        const got = bill.items.filter((i) => i.status === "paid").reduce((a, i) => a + Number(i.amount), 0);
        return `<div class="card flat"><div class="li">
          <div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill">${KIND[bill.kind]}</span>${bill.closed ? '<span class="pill ok">Selesai</span>' : ""}</div>
            <div class="title">${billName(bill)}</div>
            <div class="meta">Penalang: ${bill.mine ? "kamu" : esc(bill.creditor_name)}${bill.grand_total ? ` · total struk ${rp(bill.grand_total)}` : ""}${bill.due_date ? " · sebelum " + fmtD(bill.due_date) : ""}</div></div>
            <div style="text-align:right"><div class="amount">${rp(got)} / ${rp(total)}</div><div class="meta">sudah masuk</div></div></div></div>
          ${bill.items.map((i) => `<div class="li"><div class="row between"><div class="grow ellipsis title">${esc(i.debtor_name)}</div>
            <div class="amount">${rp(i.amount)}</div></div>
            <div class="row between" style="margin-top:6px;flex-wrap:wrap;gap:8px">${payStatus(i.status)}<div class="row" style="gap:10px">
              ${i.has_proof && i.status !== "unpaid" ? `<button class="btn link" data-act="proof" data-item="${i.id}">Bukti</button>` : ""}
              ${i.status === "unpaid" && bill.mine ? `<button class="btn sm" data-act="mark-paid" data-id="${i.id}" data-fx="confetti">Tandai lunas (tunai)</button>` : ""}
            </div></div></div>`).join("")}
          <div class="li row" style="flex-wrap:wrap;gap:10px">
            <button class="btn link" data-act="bill-detail" data-id="${bill.id}">Rincian</button>
            ${bill.items.some((i) => i.status === "unpaid") ? `<button class="btn link" data-act="nudge-bill" data-id="${bill.id}">🔔 Ingatkan</button>` : ""}
            ${bill.kind !== "bill" && bill.kind !== "kas" ? `<button class="btn link" data-act="dup-bill" data-id="${bill.id}">Duplikat</button>` : ""}
            ${bill.items.every((i) => i.status === "unpaid") ? `<button class="btn link danger-text" data-act="delete-bill" data-id="${bill.id}">Hapus</button>` : ""}</div></div>`;
      }).join("");
    }
    return h;
  };

  /** Kecilkan otomatis: turunkan kualitas lalu ukuran sampai ≤ 300 KB. Teks struk tetap terbaca (sisi panjang minimal 1200 px). */
  const IMG_TARGET = 300 * 1024;
  async function compressImage(file) {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer()).catch(() => null);
    const srcHash = digest ? [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") : "";
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (_) {
      img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Format foto ini tidak terbaca. Screenshot fotonya, lalu pilih screenshot itu.")); i.src = URL.createObjectURL(file); });
    }
    const w = img.width, h = img.height; let best = null;
    for (const [side, q] of [[1600, .82], [1600, .7], [1400, .65], [1200, .6]]) {
      const k = Math.min(1, side / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      if (blob && (!best || blob.size < best.size)) best = blob;
      if (best && best.size <= IMG_TARGET) break;
    }
    if (!best) throw new Error("Foto gagal diproses. Coba pilih lagi.");
    const small = best.size < file.size || !/^image\/(jpeg|png|webp)$/.test(file.type) ? new File([best], "bukti.jpg", { type: "image/jpeg" }) : new File([file], file.name, { type: file.type });
    small.srcHash = srcHash; small.srcSize = file.size;
    return small;
  }
  function imagePicker(el, label, onPick) {
    return `<label class="field"><span>${label}</span><input type="file" accept="image/*" data-pick/></label><div class="meta" data-size hidden></div><img class="proof-img" hidden alt="Pratinjau"/>`;
  }
  function bindPicker(el, onPick) {
    $("[data-pick]", el).addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      let file; try { file = await compressImage(f); } catch (err) { e.target.value = ""; return toast(err.message); }
      const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
      const note = $("[data-size]", el); note.hidden = false; note.textContent = file.size < f.size ? `Otomatis dikecilkan dari ${kb(f.size)} jadi ${kb(file.size)}` : `Ukuran ${kb(file.size)}`;
      const img = $(".proof-img", el); img.src = URL.createObjectURL(file); img.hidden = false;
      onPick(file);
    });
  }

  /** Bayar beberapa hutang ke satu penalang dengan satu bukti transfer. */
  function paySheet(creditorId) {
    const list = state.bills.toPay.filter((i) => i.status === "unpaid" && i.creditor_id === creditorId && state.paySel.has(i.id));
    if (!list.length) return toast("Pilih hutang yang mau dibayar.");
    const total = list.reduce((a, i) => a + Number(i.amount), 0);
    openSheet("Bayar hutang", `
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        <div class="meta">Transfer ke</div><div class="title">${esc(list[0].creditor_name)}</div>
        ${list[0].bank ? `<div class="meta" style="margin-top:6px"><span class="copy" data-act="copy" data-text="${esc(list[0].bank)}">${esc(list[0].bank)}</span></div>` : ""}
        <div style="margin-top:10px">${list.map((i) => `<div class="row between meta"><span class="ellipsis">${esc(i.bill.place || i.bill.title)}</span><span>${rp(i.amount)}</span></div>`).join("")}</div>
        <div class="row between" style="margin-top:8px;padding-top:8px;border-top:1.5px solid var(--line)"><b>Total transfer</b><b class="copy" data-act="copy" data-text="${total}">${rp(total)}</b></div>
      </div>
      ${imagePicker(null, "Foto / screenshot bukti transfer")}
      <label class="field" style="margin-top:12px"><span>Catatan (opsional)</span><input type="text" id="pay-note" maxlength="300" placeholder="mis. transfer dari BCA a.n. …"/></label>
      <button class="btn primary block" id="pay-send" disabled>Kirim bukti (${rp(total)})</button>`, (el) => {
      let file = null;
      bindPicker(el, (f) => { file = f; $("#pay-send", el).disabled = false; });
      $("#pay-send", el).onclick = () => act(async () => {
        const fd = new FormData();
        fd.append("action", "payments.submit"); fd.append("item_ids", JSON.stringify(list.map((i) => i.id)));
        fd.append("note", $("#pay-note", el).value); fd.append("file", file);
        await apiForm(fd);
        hapticN("success"); closeSheet(); toast("Bukti terkirim. Menunggu approve penalang.");
        state.paySel = null; await reloadAll("home", "bills");
      });
    });
  }

  async function proofSheet({ pay, item }) {
    const r = await api("payments.proof_url", pay ? { id: pay } : { item_id: item });
    const p = r.payment;
    openSheet("Bukti transfer", `<div class="row between" style="margin-bottom:10px"><b>${rp(p.amount)}</b>${p.status === "approved" ? '<span class="pill ok">Approved</span>' : p.status === "rejected" ? '<span class="pill danger">Ditolak</span>' : '<span class="pill warn">Menunggu approve</span>'}</div>
      ${p.note ? `<div class="meta pre" style="margin-bottom:10px">“${esc(p.note)}”</div>` : ""}
      <img class="proof-img" src="${esc(r.url)}" alt="Bukti transfer"/>
      ${p.can_decide ? `<div class="meta" style="margin-top:12px">Cek mutasi rekeningmu dulu. Setelah di-approve, hutangnya selesai.</div>
        <div class="actions"><button class="btn primary" data-act="decide" data-id="${p.id}" data-accept="1" data-fx="stamp">✅ Sudah masuk, approve</button>
        <button class="btn danger" data-act="decide" data-id="${p.id}" data-accept="0" data-fx="shake">Belum masuk</button></div>` : ""}`);
  }

  async function billDetailSheet(id) {
    const d = await api("bills.detail", { id });
    const b = d.bill;
    const line = (k, v, strong) => `<div class="row between ${strong ? "" : "meta"}" style="${strong ? "margin-top:6px;padding-top:6px;border-top:1.5px solid var(--line)" : ""}"><span>${k}</span><span>${strong ? `<b>${v}</b>` : v}</span></div>`;
    openSheet(esc(b.place || b.title), `
      <div class="meta">${b.bill_date ? fmtD(b.bill_date) + " · " : ""}Penalang: <b>${esc(b.creditor_name)}</b>${b.due_date ? ` · transfer sebelum ${fmtD(b.due_date)}` : ""}</div>
      ${b.bank ? `<div class="meta" style="margin-top:6px">Rekening: <span class="copy" data-act="copy" data-text="${esc(b.bank)}">${esc(b.bank)}</span></div>` : ""}
      ${b.description ? `<div class="meta pre" style="margin-top:6px">${esc(b.description)}</div>` : ""}
      ${d.lines.length ? `<div class="group-title">Item di struk</div><div class="card flat">${d.lines.map((l) => `<div class="li">
          <div class="row between"><span class="title">${esc(l.name)}${l.qty > 1 ? ` <span class="meta">×${l.qty}</span>` : ""}</span><span>${rp(l.amount)}</span></div>
          <div class="meta" style="margin-top:4px">${l.who.map((w) => `<span class="${w.me ? "me-tag" : ""}">${esc(w.name)}${w.units > 1 ? ` ×${w.units}` : ""}</span>`).join(", ")}</div></div>`).join("")}</div>
        <div class="card">${line("Subtotal", rp(b.subtotal))}${b.discount ? line(`Diskon (${pct(b.discount, b.subtotal)})`, "−" + rp(b.discount)) : ""}
          ${b.extra ? line(b.extra > 0 ? `Service + pajak (${pct(b.extra, b.subtotal - b.discount)})` : "Potongan lain", (b.extra < 0 ? "−" : "") + rp(Math.abs(b.extra))) : ""}${line("Total", rp(b.grand_total), true)}</div>` : ""}
      <div class="group-title">Bagian tiap orang</div>
      <div class="card flat">${d.people.map((p) => `<div class="li"><div class="row between"><span class="title">${esc(p.name)}${p.is_creditor ? ' <span class="pill accent">penalang</span>' : ""}</span><b>${rp(p.total)}</b></div>
        <div class="row between meta" style="margin-top:4px"><span>${d.lines.length ? breakdown(p.items_amount, p.discount_amount, p.extra_amount) : ""}</span>
        ${p.is_creditor ? "<span>tidak ditagih</span>" : payStatus(p.status)}</div></div>`).join("")}</div>
      <div class="meta" style="margin:10px 4px 0">Diskon dan service/pajak dibagi sebanding subtotal item masing-masing. Jumlah semua bagian sama persis dengan total struk.</div>
      ${d.receipt_url ? `<div class="group-title">Foto struk</div><img class="proof-img" src="${esc(d.receipt_url)}" alt="Foto struk"/>` : ""}`);
  }

  // ---------- hitung bill (sama dengan server, untuk pratinjau langsung) ----------
  function largestRemainder(values, target) {
    const rows = [...values.entries()].map(([k, v]) => ({ k, floor: Math.floor(v + 1e-9), frac: v - Math.floor(v + 1e-9) }));
    let rest = target - rows.reduce((a, r) => a + r.floor, 0);
    rows.sort((a, b) => b.frac - a.frac || a.k.localeCompare(b.k));
    const out = new Map();
    for (const r of rows) { out.set(r.k, r.floor + (rest > 0 ? 1 : 0)); if (rest > 0) rest--; }
    return out;
  }
  /** Bagian tiap orang = item × total / subtotal (diskon & service/pajak ikut sebanding). */
  function computeBill(lines, subtotal, discount, total) {
    const itemsSum = lines.reduce((a, l) => a + l.amount, 0);
    const unassigned = lines.filter((l) => l.amount > 0 && !l.shares.length).map((l) => l.name || "(tanpa nama)");
    if (!lines.length || itemsSum <= 0 || itemsSum !== subtotal || total <= 0 || discount > subtotal || unassigned.length) return { itemsSum, unassigned, per: null };
    const items = new Map();
    lines.forEach((l) => {
      const u = l.shares.reduce((a, s) => a + s.units, 0);
      l.shares.forEach((s) => items.set(s.member_id, (items.get(s.member_id) || 0) + (l.amount * s.units) / u));
    });
    const scale = (f) => new Map([...items].map(([k, v]) => [k, (v * f) / subtotal]));
    const tot = largestRemainder(scale(total), total), it = largestRemainder(items, subtotal), di = largestRemainder(scale(discount), discount);
    const per = new Map([...tot.keys()].map((k) => [k, { total: tot.get(k), items: it.get(k), disc: di.get(k), extra: tot.get(k) - it.get(k) + di.get(k) }]));
    return { itemsSum, unassigned, per };
  }
  const pct = (n, d) => (d > 0 ? (Math.round((n / d) * 1000) / 10).toLocaleString("id-ID") + "%" : "-");

  /** Bill dari struk. Urutan: tempat & peserta → angka struk (subtotal, diskon, total) → item per orang. */
  async function receiptSheet() {
    const members = state.members || await load.members();
    const m = me();
    const active = members.filter((x) => !x.status || x.status === "active");
    const nameOf = (id) => (active.find((x) => x.id === id) || {}).name || "?";
    const model = { people: [m.id], lines: [{ name: "", qty: 1, unit: 0, shares: new Map() }] };
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    openSheet("Bill dari struk", `
      <label class="field"><span>Nama tempat</span><input type="text" id="r-place" maxlength="120" placeholder="mis. Bakmi GM Kelapa Gading, Timezone"/></label>
      <div class="two"><label class="field"><span>Tanggal</span><input type="date" id="r-date" value="${today}"/></label>
        ${lead() ? `<label class="field"><span>Yang menalangi</span><select id="r-cred">${active.map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>`
          : `<label class="field"><span>Yang menalangi</span><input type="text" value="Kamu" disabled/></label>`}</div>
      <div class="field"><span>Siapa saja yang ikut</span><div class="chips" id="r-people">${active.map((x) => `<button type="button" class="chip" data-person="${x.id}" aria-pressed="${model.people.includes(x.id)}">${esc(x.name)}</button>`).join("")}</div></div>

      <div class="group-title"><span><span class="step-no">1</span>Angka dari struk</span></div>
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        <label class="field"><span>Subtotal</span><input type="number" inputmode="numeric" id="r-sub" min="0" placeholder="total harga item sebelum diskon & pajak"/></label>
        <label class="field"><span>Diskon (kosongkan kalau tidak ada)</span><input type="number" inputmode="numeric" id="r-disc" min="0" placeholder="0"/></label>
        <label class="field"><span>Total yang dibayar</span><input type="number" inputmode="numeric" id="r-total" min="0" placeholder="angka paling bawah di struk"/></label>
        <div id="r-calc"></div>
      </div>

      <div class="group-title"><span><span class="step-no">2</span>Item per orang</span><span class="meta">ketuk nama = punya siapa</span></div>
      <div id="r-progress"></div>
      <div id="r-lines"></div>
      <button type="button" class="btn block" id="r-add">+ Tambah item</button>

      <div class="two" style="margin-top:14px"><label class="field"><span>Transfer sebelum (opsional)</span><input type="date" id="r-due"/></label><div></div></div>
      ${imagePicker(null, "Foto struk (opsional, bisa dilihat peserta)")}
      <div class="group-title"><span><span class="step-no">3</span>Bagian tiap orang</span></div>
      <div id="r-sum" class="card"></div>
      <button class="btn primary block" id="r-save" disabled>Simpan &amp; kabari yang ikut</button>`, (el) => {
      let receipt = null;
      bindPicker(el, (f) => { receipt = f; });
      const num = (id) => Math.max(0, Math.round(Number($(id, el).value) || 0));
      const lines = () => model.lines.map((l) => ({ name: l.name.trim(), qty: l.qty, amount: Math.round(l.qty * l.unit), shares: [...l.shares].map(([member_id, units]) => ({ member_id, units })) }))
        .filter((l) => l.amount > 0 || l.name || l.shares.length);
      const creditor = () => ($("#r-cred", el) ? $("#r-cred", el).value : m.id);

      const drawCalc = () => {
        const sub = num("#r-sub"), disc = num("#r-disc"), total = num("#r-total");
        let h = "";
        if (sub && total) {
          const extra = total - (sub - disc);
          h = `<div class="calc">
            <div class="row between"><span>Subtotal</span><span>${rp(sub)}</span></div>
            ${disc ? `<div class="row between"><span>Diskon (${pct(disc, sub)} dari subtotal)</span><span>−${rp(disc)}</span></div>` : ""}
            <div class="row between"><span>${extra >= 0 ? "Service + pajak (dihitung)" : "Potongan lain (dihitung)"}${sub - disc > 0 ? ` · ${pct(Math.abs(extra), sub - disc)}` : ""}</span><span>${extra >= 0 ? "" : "−"}${rp(Math.abs(extra))}</span></div>
            <div class="row between strong"><span>Total</span><span>${rp(total)}</span></div>
            <div class="meta" style="margin-top:6px">Tiap Rp10.000 item jadi <b>${rp((10000 * total) / sub)}</b> setelah diskon &amp; service/pajak, dibagi sebanding untuk semua orang.</div>
            ${disc > sub ? `<div class="late" style="margin-top:6px">Diskon lebih besar dari subtotal.</div>` : ""}</div>`;
        } else h = `<div class="meta">Isi subtotal dan total; diskon dan service/pajak per orang dihitung otomatis.</div>`;
        $("#r-calc", el).innerHTML = h;
      };
      const drawLines = () => {
        $("#r-lines", el).innerHTML = model.lines.map((l, i) => `<div class="card line-card" data-line="${i}">
          <div class="row" style="gap:10px"><input type="text" class="grow" data-f="name" maxlength="120" value="${esc(l.name)}" placeholder="Nama item ${i + 1}" aria-label="Nama item ${i + 1}"/>
            <button type="button" class="icon-btn" data-del-line="${i}" aria-label="Hapus item ${i + 1}">✕</button></div>
          <div class="three"><label><span class="meta">Qty</span><input type="number" inputmode="numeric" data-f="qty" min="1" max="999" value="${l.qty}"/></label>
            <label><span class="meta">Harga satuan</span><input type="number" inputmode="numeric" data-f="unit" min="0" value="${l.unit || ""}" placeholder="0"/></label>
            <div style="text-align:right"><span class="meta">Total</span><div class="amount" data-total>${rp(l.qty * l.unit)}</div></div></div>
          <div class="chips" style="margin-top:10px">${model.people.map((pid) => {
            const u = l.shares.get(pid);
            return `<button type="button" class="chip" data-share="${pid}" aria-pressed="${!!u}">${esc(nameOf(pid))}${u && (l.qty > 1 || u > 1) ? ` ×${u}` : ""}</button>`;
          }).join("")}<button type="button" class="chip ghost" data-share-all>Semua</button></div>
          ${l.qty > 1 ? `<div class="meta" style="margin-top:6px">Qty ${l.qty}: ketuk nama lagi untuk menambah porsinya.</div>` : ""}
        </div>`).join("");
      };
      const drawSum = () => {
        const sub = num("#r-sub"), disc = num("#r-disc"), total = num("#r-total");
        const ls = lines(), r = computeBill(ls, sub, disc, total), cred = creditor();
        const diff = sub - r.itemsSum;
        $("#r-progress", el).innerHTML = sub ? `<div class="progress-line ${diff === 0 ? "ok" : ""}">
            <span>Item terisi <b>${rp(r.itemsSum)}</b> dari subtotal ${rp(sub)}</span>
            <span>${diff === 0 ? "✓ pas" : diff > 0 ? `kurang ${rp(diff)}` : `lebih ${rp(-diff)}`}</span></div>` : "";
        let h = "";
        if (!sub || !total) h = `<div class="meta">Isi angka dari struk dulu (langkah 1).</div>`;
        else if (r.unassigned.length) h = `<div class="meta late">Belum dipilih punya siapa: ${r.unassigned.map(esc).join(", ")}</div>`;
        else if (diff !== 0) h = `<div class="meta">Jumlah item harus sama dengan subtotal struk (${diff > 0 ? "kurang" : "lebih"} ${rp(Math.abs(diff))}).</div>`;
        else if (r.per) {
          h = [...r.per].sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0]))).map(([id, v]) => `<div class="li"><div class="row between">
              <span class="title">${esc(nameOf(id))}${id === cred ? ' <span class="pill accent">penalang</span>' : ""}</span><b>${rp(v.total)}</b></div>
              <div class="meta">item ${rp(v.items)}${v.disc ? ` − diskon ${rp(v.disc)}` : ""}${v.extra ? ` ${v.extra < 0 ? "−" : "+"} service/pajak ${rp(Math.abs(v.extra))}` : ""}${id === cred ? " · tidak ditagih" : ""}</div></div>`).join("") +
            `<div class="row between" style="padding-top:8px"><span class="meta">Jumlah semua</span><b>${rp([...r.per.values()].reduce((a, v) => a + v.total, 0))} = total struk ✓</b></div>`;
        }
        $("#r-sum", el).innerHTML = h;
        $("#r-save", el).disabled = !(r.per && $("#r-place", el).value.trim() && [...r.per.keys()].some((k) => k !== cred));
      };
      drawCalc(); drawLines(); drawSum();

      el.addEventListener("input", (e) => {
        const card = e.target.closest("[data-line]");
        if (card) {
          const l = model.lines[Number(card.dataset.line)], f = e.target.dataset.f;
          if (f === "name") l.name = e.target.value;
          if (f === "unit") l.unit = Math.max(0, Number(e.target.value) || 0);
          if (f === "qty") {
            l.qty = Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 1)));
            for (const [k, u] of l.shares) if (u > l.qty) l.shares.set(k, l.qty);
          }
          $("[data-total]", card).textContent = rp(l.qty * l.unit);
        }
        if (["r-sub", "r-disc", "r-total"].includes(e.target.id)) drawCalc();
        drawSum();
      });
      el.addEventListener("change", (e) => { if (e.target.dataset.f === "qty") drawLines(); if (e.target.id === "r-cred") drawSum(); });
      el.addEventListener("click", (e) => {
        const p = e.target.closest("[data-person]");
        if (p) {
          const id = p.dataset.person;
          if (model.people.includes(id)) {
            model.people = model.people.filter((x) => x !== id);
            model.lines.forEach((l) => l.shares.delete(id));
          } else model.people.push(id);
          p.setAttribute("aria-pressed", model.people.includes(id));
          drawLines(); drawSum(); return;
        }
        const card = e.target.closest("[data-line]");
        const sh = e.target.closest("[data-share]");
        if (card && sh) { // ketuk: pilih; qty > 1: ketuk lagi menambah porsi sampai qty, lalu lepas
          const l = model.lines[Number(card.dataset.line)], id = sh.dataset.share, u = l.shares.get(id) || 0;
          if (!u) l.shares.set(id, 1); else if (l.qty > 1 && u < l.qty) l.shares.set(id, u + 1); else l.shares.delete(id);
          drawLines(); drawSum(); return;
        }
        if (card && e.target.closest("[data-share-all]")) {
          const l = model.lines[Number(card.dataset.line)];
          const all = model.people.every((id) => l.shares.has(id));
          l.shares = all ? new Map() : new Map(model.people.map((id) => [id, 1]));
          drawLines(); drawSum(); return;
        }
        const del = e.target.closest("[data-del-line]");
        if (del) { model.lines.splice(Number(del.dataset.delLine), 1); if (!model.lines.length) model.lines.push({ name: "", qty: 1, unit: 0, shares: new Map() }); drawLines(); drawSum(); }
      });
      $("#r-add", el).onclick = () => {
        model.lines.push({ name: "", qty: 1, unit: 0, shares: new Map() });
        drawLines(); drawSum();
        const inputs = $$('[data-f="name"]', el); inputs[inputs.length - 1].focus();
      };
      $("#r-save", el).onclick = () => act(async () => {
        const res = await api("bills.create_receipt", {
          place: $("#r-place", el).value, bill_date: $("#r-date", el).value, creditor_id: creditor(),
          lines: lines(), subtotal: num("#r-sub"), discount: num("#r-disc"), total: num("#r-total"), due_date: $("#r-due", el).value,
        });
        if (receipt) {
          const fd = new FormData(); fd.append("action", "bills.receipt"); fd.append("bill_id", res.bill.id); fd.append("file", receipt);
          await apiForm(fd).catch(() => toast("Bill tersimpan, tapi foto struk gagal diupload."));
        }
        hapticN("success"); closeSheet(); toast(`Bill tersimpan. ${res.debts} orang dikabari.`);
        state.moneySeg = "managed"; await reloadAll("bills", "home");
      });
    });
  }

  /** Data diri & rekening: rekening tampil ke orang yang berhutang padamu; HP hanya untuk DL/CT. */
  function profileSheet() {
    const m = me();
    const f = (id, label, val, attrs = "") => `<label class="field"><span>${label}</span><input type="text" id="${id}" value="${esc(val || "")}" ${attrs}/></label>`;
    openSheet("Data diri & rekening", `
      ${f("p-name", "Nama lengkap", m.full_name, 'maxlength="120" autocomplete="name"')}
      ${f("p-phone", "No. HP / WhatsApp", m.phone, 'maxlength="20" inputmode="tel" autocomplete="tel" placeholder="08…"')}
      <div class="group-title">Rekening untuk menerima transfer</div>
      <div class="two">${f("p-bank", "Bank", m.bank_name, 'maxlength="60" placeholder="BCA, Mandiri, …"')}${f("p-acc", "No. rekening", m.bank_account, 'maxlength="30" inputmode="numeric"')}</div>
      ${f("p-holder", "Atas nama", m.bank_holder, 'maxlength="120"')}
      ${f("p-ew", "E-wallet (opsional)", m.ewallet, 'maxlength="120" placeholder="mis. GoPay 08…"')}
      <div class="meta" style="margin:-4px 4px 14px">Rekening hanya terlihat oleh anggota yang punya hutang ke kamu. Nomor HP hanya terlihat DL/CT.</div>
      <button class="btn primary block" id="p-save">Simpan</button>`, (el) => {
      $("#p-save", el).onclick = () => act(async () => {
        await api("profile.update", {
          full_name: $("#p-name", el).value, phone: $("#p-phone", el).value, bank_name: $("#p-bank", el).value,
          bank_account: $("#p-acc", el).value, bank_holder: $("#p-holder", el).value, ewallet: $("#p-ew", el).value,
        });
        hapticN("success"); closeSheet(); toast("Data diri tersimpan"); await reloadAll("home");
      });
    });
  }


  async function newBillSheet() {
    const members = state.members || await load.members();
    const m = me();
    const activeOnly = members.filter((x) => !x.status || x.status === "active");
    const others = activeOnly.filter((x) => x.id !== m.id);
    const pre = state.billDraft || null; state.billDraft = null;
    openSheet(pre ? "Duplikat tagihan" : "Buat tagihan", `
      <label class="field"><span>Jenis</span><select id="b-kind">
        <option value="patungan">Patungan</option><option value="piutang">Piutang (orang lain berhutang ke saya)</option>
</select></label>
      <label class="field"><span>Judul</span><input type="text" id="b-title" maxlength="120" placeholder="mis. Patungan kado ulang tahun Andi"/></label>
      <label class="field"><span>Keterangan (opsional)</span><textarea id="b-desc" maxlength="1000" style="min-height:60px"></textarea></label>
      <div class="two"><label class="field"><span>Transfer sebelum</span><input type="date" id="b-due"/></label>
        ${lead() ? `<label class="field"><span>Yang menalangi</span><select id="b-creditor">${activeOnly.map((x) => `<option value="${x.id}" ${x.id === (pre ? pre.creditor_id : m.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : "<div></div>"}</div>
      <label class="field"><span>Rekening tujuan (kosongkan = pakai data rekening penalang)</span><input type="text" id="b-bank" maxlength="300" placeholder="${esc(m.bank || "mis. BCA 1234567890 a.n. Budi")}"/></label>
      <div class="group-title" style="margin-top:4px">Anggota &amp; nominal <button class="btn link" id="b-all">Pilih semua</button></div>
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-total" placeholder="Total (Rp)"/><button class="btn sm" id="b-split">Bagi rata</button></div>
        <label class="check" style="padding:0 0 6px"><input type="checkbox" id="b-incl"/><span>Saya ikut menanggung (hitung saya dalam bagi rata)</span></label>
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-each" placeholder="Nominal sama per orang"/><button class="btn sm" id="b-same">Isi semua</button></div>
        <div id="b-members">${others.map((x) => `<div class="member-row"><input type="checkbox" data-mid="${x.id}" aria-label="${esc(x.name)}"/>
          <span class="ellipsis">${esc(x.name)}</span><input type="number" inputmode="numeric" data-amt="${x.id}" placeholder="0" aria-label="Nominal ${esc(x.name)}"/></div>`).join("")}</div>
        <div class="row between" style="padding-top:8px;border-top:1.5px solid var(--line)"><span class="meta">Total tagihan</span><b id="b-sum">Rp0</b></div>
      </div>
      <button class="btn primary block" id="b-save">Simpan &amp; kabari anggota</button>`, (el) => {
      const rows = () => $$("[data-mid]", el);
      const checked = () => rows().filter((c) => c.checked);
      const amt = (id) => el.querySelector(`[data-amt="${id}"]`);
      const sum = () => { $("#b-sum", el).textContent = rp(checked().reduce((a, c) => a + (Number(amt(c.dataset.mid).value) || 0), 0)); };
      el.addEventListener("input", (e) => {
        if (e.target.dataset.amt && Number(e.target.value) > 0) el.querySelector(`[data-mid="${e.target.dataset.amt}"]`).checked = true;
        sum();
      });
      el.addEventListener("change", sum);
      if (pre) { // duplikat: isi ulang dari tagihan lama
        $("#b-kind", el).value = pre.kind;
        $("#b-title", el).value = pre.title;
        $("#b-desc", el).value = pre.description || "";
        $("#b-bank", el).value = pre.bank_info || "";
        pre.items.forEach((i) => {
          const c = el.querySelector(`[data-mid="${i.debtor_id}"]`);
          if (c) { c.checked = true; amt(i.debtor_id).value = i.amount; }
        });
        sum();
      }
      $("#b-all", el).onclick = () => { const all = rows().every((c) => c.checked); rows().forEach((c) => (c.checked = !all)); sum(); };
      $("#b-split", el).onclick = () => {
        const total = Number($("#b-total", el).value); const sel = checked();
        if (!total || !sel.length) return toast("Isi total dan pilih anggota dulu.");
        const each = Math.ceil(total / (sel.length + ($("#b-incl", el).checked ? 1 : 0)));
        sel.forEach((c) => (amt(c.dataset.mid).value = each)); sum();
      };
      $("#b-same", el).onclick = () => {
        const v = Number($("#b-each", el).value); const sel = checked();
        if (!v || !sel.length) return toast("Isi nominal dan pilih anggota dulu.");
        sel.forEach((c) => (amt(c.dataset.mid).value = v)); sum();
      };
      $("#b-save", el).onclick = () => act(async () => {
        const items = checked().map((c) => ({ debtor_id: c.dataset.mid, amount: Number(amt(c.dataset.mid).value) }));
        if (items.some((i) => !(i.amount > 0))) throw new Error("Ada anggota terpilih yang nominalnya masih kosong.");
        await api("bills.create", {
          kind: $("#b-kind", el).value, title: $("#b-title", el).value, description: $("#b-desc", el).value,
          due_date: $("#b-due", el).value, bank_info: $("#b-bank", el).value,
          creditor_id: $("#b-creditor", el) ? $("#b-creditor", el).value : undefined, items,
        });
        hapticN("success"); closeSheet(); toast("Tagihan dibuat & anggota dikabari");
        state.moneySeg = "managed"; await reloadAll("bills");
      });
    });
  }

  // =====================================================================
  // RESOLUSI: tulis sendiri → submit → pool → tetapkan
  // =====================================================================
  const RES_STAGE = {
    none: { label: "Belum mulai", cls: "" }, draft: { label: "Masih menulis", cls: "warn" },
    submitted: { label: "Sudah submit", cls: "accent" }, final: { label: "Sudah ditetapkan", cls: "ok" },
  };
  RENDER.resolutions = () => {
    const d = state.resolutions, pool = state.resPool;
    const stage = d.stage, mine = d.mine;
    const years = [thisYear - 1, thisYear, thisYear + 1];
    const step = stage === "draft" ? (mine.length ? 1 : 0) : stage === "submitted" ? 2 : 3;
    const steps = ["Tulis", "Submit", "Lihat pool", "Tetapkan"];
    const done = d.counts.submitted + d.counts.final, total = d.board.length;
    if (stage === "draft" && state.resSeg === "pool") state.resSeg = "mine";
    let h = `<div class="row between" style="margin:6px 2px 12px"><div class="title hfont" style="font-size:18px">Resolusi ${d.year} <span class="pill">Fitur tambahan</span></div>
      <select id="res-year" style="width:auto;padding:6px 10px" aria-label="Tahun">${years.map((y) => `<option ${y === d.year ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      <div class="card"><div class="stepper">${steps.map((s, i) => `<div class="st ${i < step || stage === "final" ? "done" : i === step ? "now" : ""}"><span>${i < step || stage === "final" ? "✓" : i + 1}</span>${s}</div>`).join("")}</div>
      <div class="meta" style="margin-top:10px">${
        stage === "draft" ? `Tulis resolusimu sendiri dulu (minimal ${d.min_submit}). Isinya pribadi. Setelah submit, kamu bisa melihat pool resolusi teman-teman tanpa nama untuk inspirasi.`
        : stage === "submitted" ? `Lihat pool, ambil yang menginspirasi, rapikan, lalu tetapkan. Sampai ditetapkan, resolusimu masih bisa diubah.`
        : `Resolusimu sudah ditetapkan dan disalin ke Notes pribadimu ("Resolusi ${d.year}"). Centang yang tercapai sepanjang tahun.`}</div>
      <div class="meta" style="margin-top:6px"><b>${done} dari ${total}</b> anggota sudah submit.</div></div>
      <div class="seg"><button data-rseg="mine" class="${state.resSeg === "mine" ? "active" : ""}">Punyaku (${mine.length})</button>
      <button data-rseg="pool" class="${state.resSeg === "pool" ? "active" : ""}">${stage === "draft" ? "🔒 " : ""}Pool</button>
      <button data-rseg="status" class="${state.resSeg === "status" ? "active" : ""}">Status ${done}/${total}</button></div>`;

    if (state.resSeg === "mine") {
      const editable = stage !== "final";
      if (stage === "final") {
        const ok = mine.filter((r) => r.done).length;
        h += `<div class="meta" style="margin:0 4px 12px">${ok} dari ${mine.length} tercapai</div>`;
      }
      h += CATS.map((c) => {
        const items = mine.filter((r) => r.category === c.key);
        if (!editable && !items.length) return "";
        return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}</div>
          ${items.map((r) => `<div class="res-item">${stage === "final" ? `<input type="checkbox" data-act="res-done" data-id="${r.id}" ${r.done ? "checked" : ""} aria-label="Tercapai"/>` : ""}
            <div class="grow"><div class="pre ${r.done ? "strike" : ""}">${esc(r.content)}</div>${r.adopted ? `<div class="meta">✨ dari pool</div>` : ""}</div>
            ${editable ? `<button class="btn link" data-act="res-edit" data-id="${r.id}">Ubah</button>` : ""}</div>`).join("")}
          ${editable && items.length < d.max_per_cat ? `<div class="add-row"><input type="text" maxlength="500" placeholder="Tulis resolusi…" data-newres="${c.key}" aria-label="Resolusi ${c.label}"/>
            <button class="btn sm" data-act="res-add" data-cat="${c.key}">Tambah</button></div>` : ""}</div>`;
      }).join("");
      if (stage === "draft") {
        const short = d.min_submit - mine.length;
        h += `<button class="btn primary block" data-act="res-submit" data-fx="stamp" ${short > 0 ? "disabled" : ""}>Submit resolusi (${mine.length})</button>
          ${short > 0 ? `<div class="meta" style="text-align:center;margin-top:8px">Tulis ${short} lagi untuk bisa submit.</div>` : ""}`;
      } else if (stage === "submitted") {
        h += `<button class="btn primary block" data-act="res-final" data-fx="stamp">Tetapkan jadi resolusi ${d.year}</button>`;
      } else {
        h += `<div style="text-align:center;margin-top:8px"><button class="btn link" data-act="res-reopen">Ubah lagi</button></div>`;
      }
    } else if (state.resSeg === "pool") {
      if (!pool) h += `<div class="loading">Memuat…</div>`;
      else if (pool.locked) h += `<div class="card empty"><div class="big">⏳</div>Pool terbuka setelah minimal ${pool.need} orang submit (sekarang ${pool.submitted}). Ini supaya isi resolusi tidak bisa ditebak penulisnya.</div>`;
      else {
        h += `<div class="meta" style="margin:0 4px 12px">Resolusi teman-teman yang sudah submit, tanpa nama. ${pool.can_adopt ? "Ambil yang menginspirasi ke daftarmu, nanti masih bisa kamu ubah." : "Tekan 'Ubah lagi' di Punyaku kalau mau mengambil lagi."}</div>`;
        if (!pool.items.length) h += `<div class="card empty">Belum ada resolusi lain di pool.</div>`;
        h += CATS.map((c) => {
          const items = pool.items.filter((r) => r.category === c.key);
          if (!items.length) return "";
          return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}<span class="meta" style="margin-left:auto">${items.length}</span></div>
            ${items.map((r) => `<div class="res-item"><div class="grow"><div class="pre">${esc(r.content)}</div>
                ${r.adopt_count ? `<div class="meta">diambil ${r.adopt_count} orang</div>` : ""}</div>
                ${r.adopted_by_me ? `<span class="pill ok">Sudah diambil</span>` : pool.can_adopt ? `<button class="btn sm" data-act="res-adopt" data-id="${r.id}" data-fx="jelly">+ Ambil</button>` : ""}</div>`).join("")}</div>`;
        }).join("");
      }
    } else {
      const order = ["final", "submitted", "draft", "none"];
      h += `<div class="card flat">${[...d.board].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || a.name.localeCompare(b.name))
        .map((m) => `<div class="li row between"><div class="title">${esc(m.name)}${m.id === me().id ? " (kamu)" : ""}</div><span class="pill ${RES_STAGE[m.stage].cls}">${RES_STAGE[m.stage].label}</span></div>`).join("")}</div>
        <div class="meta" style="margin:0 4px">Yang terlihat hanya tahapnya. Isi resolusi tetap pribadi.</div>`;
      if (d.can_nudge && d.counts.none + d.counts.draft > 0) h += `<button class="btn block" data-act="res-nudge" style="margin-top:16px">🔔 Ingatkan ${d.counts.none + d.counts.draft} yang belum submit</button>`;
    }
    return h;
  };

  // =====================================================================
  // NOTES (privat)
  // =====================================================================
  RENDER.notes = () => {
    const q = state.noteQuery.toLowerCase();
    const notes = state.notes.filter((n) => !q || (n.title + " " + n.body).toLowerCase().includes(q));
    let h = `<input type="search" id="note-q" placeholder="Cari catatan…" value="${esc(state.noteQuery)}" style="margin:6px 0 8px" aria-label="Cari catatan"/>
      <div class="meta" style="margin:0 4px 10px">Catatan pribadi. Hanya kamu yang bisa melihat, termasuk DL dan CT tidak bisa.</div>`;
    h += notes.length ? notes.map((n) => `<div class="card clickable" data-act="open-note" data-id="${n.id}" data-fx="shine">
      <div class="row between"><div class="title ellipsis grow">${n.pinned ? "📌 " : ""}${esc(n.title || "Tanpa judul")}</div>
        <span class="meta">${new Date(n.updated_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span></div>
      ${n.body ? `<div class="meta" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(n.body)}</div>` : ""}</div>`).join("")
      : `<div class="card empty">${q ? "Tidak ada yang cocok." : "Belum ada catatan. Buat lewat tombol + di kanan bawah."}</div>`;
    return h;
  };
  function noteSheet(note) {
    openSheet(note ? "Catatan" : "Catatan baru", `
      <label class="field"><span>Judul</span><input type="text" id="n-title" maxlength="200" value="${esc(note ? note.title : "")}"/></label>
      <label class="field"><span>Isi</span><textarea id="n-body" style="min-height:220px">${esc(note ? note.body : "")}</textarea></label>
      <label class="check"><input type="checkbox" id="n-pin" ${note && note.pinned ? "checked" : ""}/><span>Sematkan di atas</span></label>
      <button class="btn primary block" id="n-save">Simpan</button>
      ${note ? `<button class="btn danger block" id="n-del" style="margin-top:10px">Hapus</button>` : ""}`, (el) => {
      $("#n-save", el).onclick = () => act(async () => {
        await api("notes.save", { id: note && note.id, title: $("#n-title", el).value, body: $("#n-body", el).value, pinned: $("#n-pin", el).checked });
        closeSheet(); toast("Tersimpan"); await reloadAll("notes");
      });
      if (note) $("#n-del", el).onclick = async () => {
        if (!(await confirmBox("Hapus catatan ini?"))) return;
        act(async () => { await api("notes.delete", { id: note.id }); closeSheet(); await reloadAll("notes"); });
      };
    });
  }

  // =====================================================================
  // TIM (DL & CT)
  // =====================================================================
  RENDER.team = () => {
    const ms = state.members;
    const pending = ms.filter((m) => m.status === "pending");
    const active = ms.filter((m) => m.status === "active");
    const inactive = ms.filter((m) => m.status === "inactive");
    const order = ["probation", "dm", "ct", "dl"];
    const label = { probation: "Probation", dm: "Date Member", ct: "Core Team", dl: "Date Leader" };
    const row = (m) => `<div class="li row clickable" data-act="member" data-id="${m.id}" data-fx="shine">
        <div class="grow"><div class="title ellipsis">${esc(m.name)}${m.id === me().id ? " (kamu)" : ""}</div>
          <div class="meta">${m.username ? "@" + esc(m.username) + " · " : ""}${m.bot_started ? "notifikasi aktif" : '<span class="late">belum /start bot</span>'}</div></div>
        <span class="meta">›</span></div>`;
    let h = `<button class="btn block" data-act="send-reminders" style="margin-bottom:14px">🔔 Kirim pengingat sekarang</button>
      <div class="meta" style="margin:2px 2px 8px">DL & CT melihat semua aktivitas. DM & Probation hanya melihat data miliknya.
      ${me().role === "ct" ? " Core Team bisa mengatur DM dan Probation." : ""} Ketuk nama untuk detail.</div>`;
    if (pending.length) {
      h += `<div class="group-title">Menunggu persetujuan <span class="pill warn">${pending.length}</span></div><div class="card flat">${pending.map((m) => `<div class="li">
        <div class="title">${esc(m.name)}</div><div class="meta">${m.username ? "@" + esc(m.username) : "tanpa username"} · Telegram ID ${m.telegram_id}</div>
        <div class="actions"><button class="btn primary sm" data-act="approve" data-id="${m.id}" data-accept="1" data-fx="stamp">✅ Terima (Probation)</button>
          <button class="btn sm" data-act="approve" data-id="${m.id}" data-accept="0" data-fx="shake">Tolak</button></div></div>`).join("")}</div>`;
    }
    h += order.map((r) => {
      const list = active.filter((m) => m.role === r);
      if (!list.length) return "";
      return `<div class="group-title">${label[r]} <span class="pill">${list.length}</span></div><div class="card flat">${list.map(row).join("")}</div>`;
    }).join("");
    if (inactive.length) h += `<div class="group-title">Nonaktif <span class="pill">${inactive.length}</span></div><div class="card flat">${inactive.map(row).join("")}</div>`;
    return h;
  };
  async function memberSheet(id) {
    const d = await api("members.detail", { id });
    const m = d.member;
    const isMe = m.id === me().id;
    const allowed = me().role === "dl" ? ["dl", "ct", "dm", "probation"] : ["dm", "probation"];
    const canManage = !isMe && (me().role === "dl" || !["dl", "ct"].includes(m.role));
    const unpaid = d.outstanding.filter((i) => i.status === "unpaid");
    const hadir = d.attendance.filter((a) => a.status === "hadir").length;
    openSheet(m.name, `
      <div class="pills"><span class="pill accent">${esc(ROLE[m.role])}</span>${m.status !== "active" ? `<span class="pill danger">${m.status === "pending" ? "Menunggu persetujuan" : "Nonaktif"}</span>` : ""}
        ${m.bot_started ? '<span class="pill ok">Notifikasi aktif</span>' : '<span class="pill warn">Belum /start bot</span>'}</div>
      <div class="metrics" style="margin:12px 0">
        <div class="metric" style="cursor:default"><div class="k">Belum ditransfer</div><div class="v">${rp(unpaid.reduce((a, i) => a + Number(i.amount), 0))}</div></div>
        <div class="metric" style="cursor:default"><div class="k">Hadir ${d.attendance.length} acara terakhir</div><div class="v">${hadir}/${d.attendance.length}</div></div>
      </div>
      ${d.outstanding.length ? `<div class="group-title">Outstanding</div>${d.outstanding.map((i) => `<div class="row between" style="padding:4px 0"><span class="ellipsis">${esc(i.title)}</span><span><b>${rp(i.amount)}</b> ${i.status === "submitted" ? '<span class="pill warn">cek bukti</span>' : ""}</span></div>`).join("")}` : ""}
      ${d.duties.length ? `<div class="group-title">Tugas mendatang</div>${d.duties.map((t) => `<div class="row between" style="padding:4px 0"><span>${esc(t.role)} · ${esc(t.event)}</span>${dutyPill(t.status)}</div>`).join("")}` : ""}
      ${d.attendance.length ? `<div class="group-title">Kehadiran</div><div class="meta">${d.attendance.map((a) => `${a.status === "hadir" ? "✅" : a.status === "tidak" ? "❌" : "·"} ${fmt(a.starts_at, false)}`).join(" &nbsp; ")}</div>` : ""}
      ${canManage && m.status === "active" ? `<div class="group-title">Peran</div><div class="chips">${["dl", "ct", "dm", "probation"].map((r) =>
        `<button class="chip" data-role="${r}" aria-pressed="${m.role === r}" ${allowed.includes(r) ? "" : "disabled"}>${ROLE[r]}</button>`).join("")}</div>` : ""}
      ${me().role === "ct" && ["dl", "ct"].includes(m.role) && !isMe ? `<div class="meta" style="margin-top:10px">Peran DL/CT hanya bisa diubah oleh Date Leader.</div>` : ""}
      ${canManage && m.status === "active" ? `<button class="btn danger block" id="m-off" style="margin-top:18px">Nonaktifkan (riwayat tetap tersimpan)</button>` : ""}
      ${canManage && m.status === "inactive" ? `<button class="btn block" id="m-on" style="margin-top:18px">Aktifkan lagi</button>` : ""}`, (el) => {
      $$("[data-role]", el).forEach((b) => (b.onclick = () => act(async () => {
        await api("members.set_role", { id, role: b.dataset.role });
        hapticN("success"); closeSheet(); toast("Peran diperbarui"); await reloadAll("team");
      })));
      const off = $("#m-off", el);
      if (off) off.onclick = async () => {
        if (!(await confirmBox(`Nonaktifkan ${m.name}? Dia tidak bisa membuka app dan tidak dapat pengingat. Tagihan & riwayatnya tetap tersimpan.`))) return;
        act(async () => { await api("members.set_status", { id, status: "inactive" }); closeSheet(); toast("Dinonaktifkan"); await reloadAll("team"); });
      };
      const on = $("#m-on", el);
      if (on) on.onclick = () => act(async () => { await api("members.set_status", { id, status: "active" }); closeSheet(); toast("Aktif lagi"); await reloadAll("team"); });
    });
  }

  // =====================================================================
  // EVENT DELEGATION
  // =====================================================================
  document.addEventListener("click", async (e) => {
    const fxEl = e.target.closest(".btn, .tab, .chip, .metric, [data-fx]");
    if (fxEl && !fxEl.disabled) playFx(fxEl, e);

    if (e.target.closest("#menu-btn")) { haptic(); return toggleMenu(); }
    const tabBtn = e.target.closest(".tab");
    if (tabBtn) { haptic(); return show(tabBtn.dataset.tab); }
    const go = e.target.closest("[data-goto]");
    if (go) { if (go.dataset.segTo) state.moneySeg = go.dataset.segTo; return show(go.dataset.goto); }
    const seg = e.target.closest("[data-seg]");
    if (seg) { state.moneySeg = seg.dataset.seg; return rerender(); }
    const rseg = e.target.closest("[data-rseg]");
    if (rseg) { state.resSeg = rseg.dataset.rseg; return rerender(); }

    if (e.target.closest("a.lnk")) e.preventDefault();
    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT" || (el.tagName === "LABEL")) return;
    if (act.busy) return;
    const { act: a, id } = el.dataset;
    switch (a) {
      case "copy": return copy(el.dataset.text);
      case "absen": return openLink(el.dataset.url);
      case "theme":
        applyTheme(el.dataset.key);
        $$("#menu [data-act=theme]").forEach((c) => c.setAttribute("aria-pressed", c === el));
        return act(() => api("profile.update", { theme: el.dataset.key }), () => { me().theme = el.dataset.key; });
      case "enable-notif":
        return act(async () => {
          await new Promise((res) => { try { TG.requestWriteAccess(() => res()); } catch (_) { res(); } });
          const r = await api("bot.ping");
          toast(r.ok ? "Notifikasi aktif. Cek chat bot." : "Belum bisa kirim. Buka chat bot lalu ketik /start.");
          await reloadAll("home"); closeMenu();
        });
      case "birthdays": return act(birthdaySheet);
      case "edit-bank": return profileSheet();
      case "rsvp": {
        let reason = null;
        if (el.dataset.status === "tidak" && el.dataset.ask) {
          reason = await promptBox("Alasan tidak bisa hadir (opsional, hanya terlihat DL/CT):", { title: "Tidak bisa hadir", ok: "Kirim" });
          if (reason === null) return;
        }
        return act(async () => {
          const r = await api("rsvp.set", { event_id: id, status: el.dataset.status, reason });
          hapticN("success");
          await reloadAll("home", ...(state.tab === "events" ? ["events"] : []));
          const link = r.absen_url || CFG.myjpccUrl;
          if (el.dataset.status === "hadir" && link && (await confirmBox("Tercatat hadir ✅\nLanjut isi absen di myJPCC sekarang?"))) openLink(link);
          else toast(el.dataset.status === "hadir" ? "Tercatat hadir ✅" : "Tercatat tidak hadir");
        });
      }
      case "duty-yes":
        return act(async () => {
          await api("duties.respond", { duty_id: id, status: "confirmed" });
          hapticN("success"); toast("Siap, tugas dikonfirmasi 👍");
          await reloadAll("home", "duties");
        });
      case "duty-no": {
        const reason = await promptBox("Kenapa tidak bisa? (opsional, untuk DL/CT supaya bisa cari pengganti)", { title: "Tidak bisa bertugas", ok: "Kirim" });
        if (reason === null) return;
        return act(async () => {
          await api("duties.respond", { duty_id: id, status: "declined", reason });
          toast("Tercatat. DL/CT dikabari untuk cari pengganti."); await reloadAll("home", "duties");
        });
      }
      case "chat": return act(() => chatSheet(id));
      case "swap": return act(() => swapSheet(id));
      case "swap-cancel":
        if (!(await confirmBox("Batalkan permintaan pengganti ini?"))) return;
        return act(async () => { const r = await api("duties.swap_cancel", { id }); toast(r.changed ? "Permintaan dibatalkan" : "Permintaan sudah diproses"); await reloadAll("duties", "home"); });
      case "faq": return faqSheet();
      case "event-notes": return act(() => eventNotesSheet(id));
      case "enote-edit": return act(() => eventNotesSheet(el.dataset.event, id));
      case "enote-del":
        if (!(await confirmBox("Hapus notes ini?"))) return;
        return act(async () => { await api("event_notes.delete", { id }); toast("Notes dihapus"); await eventNotesSheet(el.dataset.event); });
      case "new-duty": return act(() => dutySheet(null, el.dataset.event));
      case "edit-duty": return act(() => dutySheet(state.duties.duties.find((d) => d.id === id)));
      case "delete-duty":
        if (!(await confirmBox("Hapus jadwal tugas ini beserta chat-nya?"))) return;
        return act(async () => { await api("duties.delete", { id }); await reloadAll("duties", "home"); });
      case "pay-toggle": {
        if (!state.paySel) state.paySel = new Set();
        state.paySel.has(id) ? state.paySel.delete(id) : state.paySel.add(id);
        return rerender();
      }
      case "pay": return paySheet(el.dataset.creditor);
      case "proof": return act(() => proofSheet({ pay: el.dataset.pay, item: el.dataset.item }));
      case "bill-detail": return act(() => billDetailSheet(id));
      case "decide": {
        const accept = el.dataset.accept === "1";
        if (!accept && !(await confirmBox("Tandai belum masuk? Hutangnya dibuka lagi dan pengirim diminta cek ulang."))) return;
        return act(async () => {
          await api("payments.decide", { id, accept });
          hapticN(accept ? "success" : "warning");
          closeSheet(); toast(accept ? "Approved. Hutangnya selesai." : "Hutang dibuka lagi");
          await reloadAll("home", "bills");
        });
      }
      case "mark-paid":
        if (!(await confirmBox("Tandai lunas karena dibayar tunai (tanpa bukti transfer)?"))) return;
        return act(async () => { await api("items.mark_paid", { id }); hapticN("success"); toast("Tercatat lunas (tunai)"); await reloadAll("home", "bills"); });
      case "new-receipt": closeSheet(); return act(receiptSheet);
      case "delete-bill":
        if (!(await confirmBox("Hapus tagihan ini? Semua yang ditagih akan hilang dari daftar."))) return;
        return act(async () => { await api("bills.delete", { id }); await reloadAll("bills", "home"); });
      case "new-bill": closeSheet(); return act(newBillSheet);
      case "new-split": closeSheet(); return act(() => splitSheet());
      case "draft-review": return act(async () => draftReviewSheet((await api("drafts.get", { id })).draft));
      case "draft-answer": return act(() => answerSheet(id));
      case "draft-cancel":
        if (!(await confirmBox("Batalkan tagihan ini?"))) return;
        return act(async () => { await api("drafts.cancel", { id }); toast("Dibatalkan"); await reloadAll("bills", "home"); });
      case "add": return addSheet();
      case "add-pay": closeSheet(); state.moneySeg = "pay"; return show("money");
      case "claim-new": return claimSheet();
      case "claim-edit": return claimSheet(state.kas.claims.find((c) => c.id === id));
      case "claim-review": return act(async () => claimReviewSheet(await api("claims.review", { id })));
      case "claim-pay": return payClaimSheet(state.kas.claims.find((c) => c.id === id));
      case "claim-img": return act(() => claimImage(id, el.dataset.which));
      case "kas-report": return act(() => reportSheet(el.dataset.month));
      case "claim-ok": return act(async () => { await api("claims.confirm", { id, accept: true }); hapticN("success"); toast("Klaim selesai"); await reloadAll("bills", "home"); });
      case "claim-no":
        if (!(await confirmBox("Uangnya belum masuk? Pemegang kas akan diminta mengecek ulang."))) return;
        return act(async () => { await api("claims.confirm", { id, accept: false }); toast("Pemegang kas dikabari"); await reloadAll("bills", "home"); });
      case "claim-cancel":
        if (!(await confirmBox("Batalkan klaim ini?"))) return;
        return act(async () => { await api("claims.cancel", { id }); toast("Klaim dibatalkan"); await reloadAll("bills", "home"); });
      case "toggle-att": state.openEvent = state.openEvent === id ? null : id; return rerender();
      case "toggle-past": state.showPast = !state.showPast; return rerender();
      case "new-event": return eventSheet(null, el.dataset.date);
      case "settings": return settingsSheet();
      case "plan-skip":
        if (!(await confirmBox("Tandai acara minggu ini libur? Pengingat perencanaan berhenti sampai minggu depan."))) return;
        return act(async () => { await api("plan.skip", { target: el.dataset.date }); toast("Ditandai libur"); await reloadAll("home"); });
      case "event-more": return eventMoreSheet(state.events.events.find((x) => x.id === id));
      case "edit-event": return eventSheet(state.events.events.find((x) => x.id === id));
      case "cancel-event": {
        if (!(await confirmBox("Batalkan acara ini? Yang hadir dan yang bertugas akan dikabari."))) return;
        const reason = await promptBox("Alasan pembatalan (opsional, ikut dikirim ke yang hadir & bertugas):", { title: "Batalkan acara", ok: "Batalkan acara" });
        if (reason === null) return;
        return act(async () => { await api("events.cancel", { id, reason }); await reloadAll("events", "home"); });
      }
      case "delete-event":
        if (!(await confirmBox("Hapus acara ini permanen? Jadwal tugasnya ikut terhapus."))) return;
        return act(async () => { await api("events.delete", { id }); await reloadAll("events", "home"); });
      case "res-add": {
        const input = view.querySelector(`[data-newres="${el.dataset.cat}"]`);
        if (!input.value.trim()) return input.focus();
        return act(async () => { await api("resolutions.save", { year: state.resYear, category: el.dataset.cat, content: input.value }); await reloadAll("resolutions"); });
      }
      case "res-edit": {
        const r = state.resolutions.mine.find((x) => x.id === id);
        return openSheet("Ubah resolusi", `<label class="field"><textarea id="r-text" maxlength="500" aria-label="Resolusi">${esc(r.content)}</textarea></label>
          <button class="btn primary block" id="r-save">Simpan</button><button class="btn danger block" id="r-del" style="margin-top:10px">Hapus</button>`, (s) => {
          $("#r-save", s).onclick = () => act(async () => { await api("resolutions.save", { id, content: $("#r-text", s).value }); closeSheet(); await reloadAll("resolutions"); });
          $("#r-del", s).onclick = () => act(async () => { await api("resolutions.delete", { id }); closeSheet(); await reloadAll("resolutions"); });
        });
      }
      case "res-adopt":
        return act(async () => { await api("resolutions.adopt", { id }); hapticN("success"); toast("Ditambahkan ke resolusimu"); await reloadAll("resolutions"); });
      case "res-submit":
        if (!(await confirmBox("Submit resolusimu? Setelah submit kamu bisa melihat pool resolusi teman-teman. Resolusimu masih bisa diubah sampai ditetapkan."))) return;
        return act(async () => { await api("resolutions.submit", { year: state.resYear }); hapticN("success"); toast("Tersubmit. Pool terbuka 🎉"); state.resSeg = "pool"; await reloadAll("resolutions"); });
      case "res-final":
        if (!(await confirmBox(`Tetapkan ${state.resolutions.mine.length} resolusi ini untuk ${state.resYear}? Setelah ditetapkan, daftar dikunci (bisa dibuka lagi lewat 'Ubah lagi').`))) return;
        return act(async () => { await api("resolutions.finalize", { year: state.resYear }); hapticN("success"); toast("Resolusi ditetapkan & disalin ke Notes 🙌"); state.resSeg = "mine"; await reloadAll("resolutions"); });
      case "res-reopen":
        if (!(await confirmBox("Buka lagi resolusimu untuk diubah? Statusmu di papan kembali menjadi 'Sudah submit' sampai kamu tetapkan lagi."))) return;
        return act(async () => { await api("resolutions.reopen", { year: state.resYear }); await reloadAll("resolutions"); });
      case "res-nudge":
        return act(async () => { const r = await api("resolutions.nudge", { year: state.resYear }); toast(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`); });
      case "open-note": return noteSheet(id ? state.notes.find((n) => n.id === id) : null);
      case "member": return act(() => memberSheet(id));
      case "approve":
        return act(async () => {
          const accept = el.dataset.accept === "1";
          await api("members.approve", { id, accept });
          hapticN(accept ? "success" : "warning"); toast(accept ? "Diterima sebagai Probation" : "Ditolak");
          await reloadAll("team", "home");
        });
      case "send-reminders":
        return openSheet("Kirim pengingat sekarang", `
          <div class="meta" style="margin-bottom:12px">Dikirim ke semua anggota aktif yang punya hal untuk ditindaklanjuti: acara belum dikonfirmasi, tugas belum dijawab, dan acara hari ini. Anggota yang sudah beres tidak dikirimi apa pun. Jeda minimal 5 menit antar pengiriman.</div>
          <label class="mi check"><span>Sertakan hutang &amp; bukti transfer</span><input type="checkbox" id="rm-money"/></label>
          <button class="btn primary block" id="rm-go" style="margin-top:14px">Kirim sekarang</button>`, (sh) => {
          $("#rm-go", sh).onclick = () => act(async () => {
            const r = await api("reminders.send", { money: $("#rm-money", sh).checked });
            hapticN("success"); closeSheet();
            toast(`Terkirim ke ${r.sent} orang · ${r.nothing_pending} sudah beres${r.failed ? ` · ${r.failed} gagal` : ""}${r.muted ? ` · ${r.muted} mute` : ""}`);
          });
        });
      case "nudge-event":
        if (!(await confirmBox(`Kirim pengingat sekarang ke ${el.dataset.n} orang yang belum konfirmasi?`))) return;
        return act(async () => { const r = await api("events.nudge", { id }); toast(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`); });
      case "nudge-bill":
        return act(async () => { const r = await api("bills.nudge", { id }); toast(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`); });
      case "dup-bill": {
        const b = state.bills.managed.find((x) => x.id === id);
        state.billDraft = { ...b, items: b.items };
        return act(newBillSheet);
      }
    }
  });

  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "res-year") { state.resYear = Number(t.value); return act(async () => { await reloadAll("resolutions"); }); }
    if (t.dataset.act === "toggle-notif") {
      return act(async () => {
        try { await api("profile.update", { notify_enabled: t.checked }); me().notify_enabled = t.checked; toast(t.checked ? "Pengingat aktif" : "Pengingat dimatikan"); }
        catch (err) { t.checked = !t.checked; throw err; }
      });
    }
    if (t.dataset.act === "res-done") {
      if (t.checked) fx.confetti(t);
      return act(async () => {
        try { await api("resolutions.toggle", { id: t.dataset.id, done: t.checked }); if (t.checked) hapticN("success"); await reloadAll("resolutions"); }
        catch (err) { t.checked = !t.checked; throw err; }
      });
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "note-q") {
      state.noteQuery = e.target.value;
      const pos = e.target.selectionStart;
      view.innerHTML = RENDER.notes();
      const q = $("#note-q"); q.focus(); q.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset && e.target.dataset.newres) view.querySelector(`[data-act="res-add"][data-cat="${e.target.dataset.newres}"]`).click();
    if (e.key === "Escape") { closeMenu(); if (!$("#sheet").hidden) closeSheet(); }
  });
  // tab bar mendapat garis bawah saat menempel di atas
  new IntersectionObserver(([en]) => $("#tabs").classList.toggle("stuck", !en.isIntersecting), { threshold: 0 }).observe($(".hdr"));

  // =====================================================================
  // BOOT
  // =====================================================================
  async function boot() {
    applyTheme("professional");
    if (!TG || !TG.initData) {
      $("#who-name").textContent = "DATE-ssistant";
      $("#menu-btn").hidden = true;
      view.innerHTML = `<div class="card empty"><div class="big">🔒</div><b>Buka lewat Telegram</b><br>
        DATE-ssistant hanya bisa dibuka dari bot Telegram komunitas (tombol <i>Buka App</i>), supaya login otomatis pakai akun Telegram-mu.</div>`;
      return;
    }
    TG.ready(); TG.expand();
    try { TG.BackButton.onClick(() => { if (!$("#sheet").hidden) closeSheet(); }); } catch (_) { /* noop */ }
    if (!CFG.apiUrl || CFG.apiUrl.includes("<PROJECT_REF>")) { view.innerHTML = `<div class="card empty">config.js belum diisi (apiUrl).</div>`; return; }
    try {
      await load.home();
      applyTheme(me().theme);
      if (state.home.gate) { // belum disetujui / nonaktif: tidak ada data yang ditampilkan
        $("#tabs").hidden = true; $("#menu-btn").hidden = true;
        $("#who-name").textContent = me().name; $("#who-role").textContent = "";
        view.innerHTML = state.home.gate === "pending"
          ? `<div class="card empty"><div class="big">⏳</div><b>Menunggu persetujuan</b><br>Pendaftaranmu sudah masuk. Date Leader / Core Team akan menyetujui, lalu kamu dapat pesan di bot. Setelah itu buka app lagi.</div>`
          : `<div class="card empty"><div class="big">🔒</div><b>Akun tidak aktif</b><br>Hubungi Date Leader kalau ini keliru.</div>`;
        return;
      }
      const start = TG.initDataUnsafe && TG.initDataUnsafe.start_param;
      await show(VIEWS.includes(start) ? start : "home", { reload: false });
    } catch (e) {
      view.innerHTML = `<div class="card empty">${esc(e.message)}</div>`;
    }
  }
  boot();
})();
