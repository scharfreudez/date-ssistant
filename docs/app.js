/* DATE-ssistant — Telegram Mini App (vanilla JS, tanpa build step) */
(() => {
  "use strict";
  const CFG = Object.assign({ version: 18 }, window.DATE_CONFIG || {});
  const TG = window.Telegram && window.Telegram.WebApp;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const view = $("#view");
  // =====================================================================
  // BAHASA: T("Indonesia", "English"). Dipilih sekali saat app dibuka; ganti bahasa = muat ulang.
  // Pesan dari server diterjemahkan di lang.js. Isi yang ditulis anggota tidak pernah diterjemahkan.
  // =====================================================================
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* noop */ } } };
  const LANG = store.get("date_lang") === "en" ? "en" : "id", EN = LANG === "en";
  const T = (id, en) => (EN ? en : id);
  const LOC = EN ? "en-GB" : "id-ID"; // hanya tanggal & jam; angka Rupiah tetap format Indonesia
  const SV = (s) => (EN && window.DATE_LANG ? window.DATE_LANG.server(s) : s);
  /** Nama tugas baku ditampilkan dalam bahasa pilihan, tetapi disimpan dalam bahasa Indonesia. */
  const DUTY_EN = { "Konsumsi": "Snacks", "Firman / Sharing": "Word / Sharing", "Fasilitator / Coach": "Facilitator / Coach", "Doa pembuka": "Opening prayer" };
  const dutyName = (r) => (EN && DUTY_EN[r]) || r;
  const dutyKey = (r) => (EN && Object.keys(DUTY_EN).find((k) => DUTY_EN[k].toLowerCase() === r.trim().toLowerCase())) || r;
  function setLang(v) {
    if (v === LANG) return;
    store.set("date_lang", v);
    const go = () => (window.DEMO_LANG ? window.DEMO_LANG() : location.reload());
    let gone = false; const once = () => { if (!gone) { gone = true; go(); } };
    try { TG.CloudStorage.setItem("lang", v, once); setTimeout(once, 1200); } catch (_) { once(); }
  }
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
    // Gaya "UI motion": kartu putih lembut di latar hangat, satu blok gelap untuk kontras, bayangan halus, tanpa garis tinta.
    motion: { name: "Motion / Halus", font: "Inter", hfont: "Inter", hw: 700, r: 22, motion: true,
      c: ["#EFEDEA", "#FFFFFF", "#F7F6F3", "#161616", "#5E5B55", "#2F4FD8", "#161616", "#FFFFFF", "#E3E0DA", "#ECE9E4", "rgba(22,22,22,.16)",
        "#161616", "#FFFFFF", "#B5B1A9", "#3A3833", "#FFFFFF", "#161616", "#FFFFFF", "#3E3B36", "#F3F1ED", "#161616", "#FFFFFF", "#C2261C"],
      p: ["#E3F4EA", "#11573A", "#FDF0D5", "#6E4500", "#FCE4E1", "#8E1E14", "#E5E9FB", "#22389E", "#F0EEEA", "#3E3B36"] },
    // Gaya Apple (skill apple-design, Emil Kowalski): font sistem, daftar berkelompok tanpa garis, bahan tembus pandang, sheet bisa ditarik.
    // font kosong = pakai font bawaan HP (San Francisco di iPhone, Roboto/One UI di Android).
    // 3 warna di atas putih, diambil dari video acuan Fer: teal = tindakan utama, peach = perlu perhatian, mint = beres / terpilih.
    apple: { name: "Apple", font: "", hfont: "", hw: 700, r: 16,
      c: ["#FFFFFF", "#FFFFFF", "#F4F8F6", "#14292C", "#55696A", "#1A3E42", "#1A3E42", "#FFFFFF", "#D3DFDA", "#E4ECE8", "rgba(26,62,66,.22)",
        "#FFFFFF", "#14292C", "#55696A", "#D3DFDA", "#E1EFE7", "#1A3E42", "#EDF3F0", "#4C6162", "#DCE8E2", "#FFFFFF", "#1A3E42", "#8A4315"],
      p: ["#E1EFE7", "#23593F", "#FBE8D6", "#8A4315", "#FBE8D6", "#8A4315", "#EDF3F0", "#3F5557", "#EDF3F0", "#3F5557"] },
  };
  function applyTheme(key) {
    const t = THEMES[key] || THEMES.professional;
    const s = document.documentElement.style;
    VARS.forEach((v, i) => s.setProperty("--" + v, t.c[i]));
    PILLS.forEach((v, i) => s.setProperty("--" + v, t.p[i]));
    const fam = (...f) => [...f.filter(Boolean).map((x) => `"${x}"`), "system-ui", "-apple-system", "sans-serif"].join(", ");
    s.setProperty("--font", fam(t.font));
    s.setProperty("--hfont", fam(t.hfont, t.font));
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
    { key: "karier", ico: "💼", label: T("Karier & Profesional", "Career & Work") },
    { key: "keuangan", ico: "💰", label: T("Keuangan & Investasi", "Money & Investing") },
    { key: "kesehatan", ico: "🩺", label: T("Kesehatan", "Health") },
    { key: "pengembangan", ico: "🌱", label: T("Pengembangan Diri & Hobi", "Personal Growth & Hobbies") },
    { key: "relasi", ico: "🤝", label: T("Relasi & Keluarga", "Relationships & Family") },
    { key: "gaya_hidup", ico: "✨", label: T("Gaya Hidup & Pengalaman", "Lifestyle & Experiences") },
  ];
  const KIND = { bill: T("Bill struk", "Receipt bill"), patungan: T("Patungan", "Split cost"), kas: T("Uang Kas", "Group fund"), piutang: T("Piutang", "Owed to me"), date: "DATE offline", date_online: "DATE online", hangout: "Hangout", other: T("Acara lain", "Other event") };
  const EVENT_KINDS = [
    { k: "date", label: "DATE offline", title: "DATE Mingguan" },
    { k: "date_online", label: "DATE online", title: "DATE Online" },
    { k: "hangout", label: "Hangout", title: "Hangout" },
    { k: "other", label: T("Acara lain", "Other event"), title: "" },
  ];
  const HARI = [T("Minggu", "Sunday"), T("Senin", "Monday"), T("Selasa", "Tuesday"), T("Rabu", "Wednesday"), T("Kamis", "Thursday"), T("Jumat", "Friday"), T("Sabtu", "Saturday")];
  const conf = () => (state.home && state.home.config) || {};
  /** Lokasi atau tanda online untuk baris meta acara. */
  const where = (e) => e.kind === "date_online" ? " · 💻 Online" : e.location ? " · " + esc(e.location) : "";
  const joinBtn = (e) => e.kind === "date_online" && e.online_url
    ? `<button class="btn sm" data-act="absen" data-url="${esc(e.online_url)}">🔗 ${T("Gabung online", "Join online")}</button>` : "";
  const ROLE = { dl: "Date Leader (DL)", ct: "Core Team (CT)", dm: "Date Member (DM)", probation: "Probation" };
  const DUTY_PRESETS = ["Konsumsi", "Firman / Sharing", "Fasilitator / Coach", "Worship", "Doa pembuka", "Ice breaking", "MC"];
  const thisYear = new Date().getFullYear();

  const state = {
    theme: "professional", tab: "home", home: null, members: null, bills: null, events: null, duties: null,
    resolutions: null, moneySeg: "pay", resSeg: "mine", resPool: null,
    resYear: new Date().getMonth() >= 10 ? thisYear + 1 : thisYear,
    showPast: false, openEvent: null, chatTimer: null,
  };
  const me = () => state.home && state.home.me;
  const lead = () => !!(me() && me().is_lead);

  const ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    duties: '<path d="M9 5h11M9 12h11M9 19h11"/><path d="M3.5 5l1.5 1.5L7.5 4M3.5 12l1.5 1.5L7.5 11M3.5 19l1.5 1.5L7.5 18"/>',
    money: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
    resolutions: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  };
  const TABS = [
    { key: "home", label: T("Beranda", "Home") },
    { key: "events", label: T("Acara", "Events") },
    { key: "duties", label: T("Jadwal", "Duties") },
    { key: "money", label: "Outstanding" },
  ];
  const VIEWS = TABS.map((t) => t.key).concat("team", "resolutions"); // "team" (DL/CT) dan "resolutions" (fitur tambahan) dibuka dari menu ⋯

  // =====================================================================
  // UTIL
  // =====================================================================
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
  function fmt(iso, withTime = true) {
    const d = new Date(iso);
    const day = d.toLocaleDateString(LOC, { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short" });
    if (!withTime) return day;
    const t = d.toLocaleTimeString(LOC, { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day}, ${t} WIB`;
  }
  const fmtD = (ymd) => ymd ? new Date(ymd + "T12:00:00+07:00").toLocaleDateString(LOC, { day: "numeric", month: "short", year: "numeric" }) : "";
  const todayYMD = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const overdue = (ymd) => ymd && ymd < todayYMD();
  const wibParts = (iso) => { const d = new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString(); return { date: d.slice(0, 10), time: d.slice(11, 16) }; };
  const isPast = (e) => new Date(e.starts_at).getTime() + 6 * 3600e3 < Date.now();
  const apple = () => state.theme === "apple";

  // ---------- avatar: foto diri, avatar buatan, atau inisial ----------
  // Kode avatar = rambut-mata-kacamata-mulut-baju-latar (angka pilihan). Harus cocok dengan pemeriksaan di avatar.ts.
  const INK = "var(--av-ink, #1D1D1F)", CAP = `<path d="M13 21.5C12 12 17.5 8 24 8s12 4 11 13.500c-1.500-4-3.500-6-6-7-4 1.800-8.500 1.800-11.500 1-2 1.200-3.300 3-4.500 6z" fill="${INK}"/>`;
  const FRINGE = `<path d="M13.500 21c0-8 4.500-11 10.500-11s10.500 3 10.500 11c-4-1-7-3-9-6-2 3-6 5.500-12 6z" fill="${INK}"/>`;
  const FACE = {
    hair: [["", CAP], ["", `<path d="M12.800 22C11 12 17 7.500 25 8c7 .4 11 5 10.200 14-1-3.600-2.700-5.600-4.700-6.600-5 .8-9.300-.2-12.300-2.400-.2 3.600-3.700 5-5.400 9z" fill="${INK}"/>`],
      ["", `<g fill="${INK}"><circle cx="15" cy="16" r="4"/><circle cx="19" cy="11" r="4.500"/><circle cx="25" cy="9.500" r="4.700"/><circle cx="31" cy="12" r="4.300"/><circle cx="34" cy="17" r="3.600"/></g>`],
      [`<path d="M11.500 21C11.500 12 16.500 7 24 7s12.500 5 12.500 14v15h-25z" fill="${INK}"/>`, FRINGE], [`<path d="M12 21C12 12 17 7.500 24 7.500S36 12 36 21v9H12z" fill="${INK}"/>`, FRINGE],
      [`<circle cx="24" cy="6.500" r="4.500" fill="${INK}"/>`, CAP], [`<path d="M33 12c7 1 8 8 5.500 17-1.500-4-4.500-5-6-9z" fill="${INK}"/>`, FRINGE],
      ["", `<path d="M13.600 23c0 8 4.600 11.500 10.400 11.500S34.400 31 34.400 23c-1.700 3.200-4.400 4-10.400 4s-8.700-.8-10.400-4z" fill="${INK}"/>`]],
    eyes: [`<circle cx="20" cy="22" r="1.300"/><circle cx="28" cy="22" r="1.300"/>`, `<path d="M18.300 22.500q1.700-2 3.400 0M26.300 22.500q1.700-2 3.400 0" fill="none" stroke="${INK}" stroke-width="1.300" stroke-linecap="round"/>`,
      `<circle cx="20" cy="22.500" r="1.300"/><circle cx="28" cy="22.500" r="1.300"/><path d="M18 19.300q2-1.200 3.800-.2M26.200 19.100q2-1 3.800.2" fill="none" stroke="${INK}" stroke-width="1.100" stroke-linecap="round"/>`,
      `<circle cx="20" cy="22" r="1.300"/><path d="M26.300 22.300h3.400" stroke="${INK}" stroke-width="1.400" stroke-linecap="round"/>`],
    glass: ["", `<g fill="none" stroke="${INK}" stroke-width="1.100"><circle cx="19.700" cy="22" r="3.400"/><circle cx="28.300" cy="22" r="3.400"/><path d="M23.100 21.700h1.800"/></g>`,
      `<g fill="none" stroke="${INK}" stroke-width="1.200"><rect x="16" y="19.300" width="7" height="5.200" rx="1.200"/><rect x="25" y="19.300" width="7" height="5.200" rx="1.200"/><path d="M23 21.300h2"/></g>`],
    mouth: ["M21 27.500q3 2.600 6 0", "M20.500 27q3.500 5 7 0z", "M21.700 28.200h4.600", "M22.300 27.500a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0z"],
    body: [`<path d="M7 50c0-10 7-14 17-14s17 4 17 14z" fill="${INK}"/>`, `<path d="M7 50c0-10 7-14 17-14s17 4 17 14z" fill="#FFF"/>`,
      `<path d="M7 50c0-10 7-14 17-14s17 4 17 14z" fill="#FFF"/><path d="M9 42.500h30M7.500 46.500h33" stroke="${INK}" stroke-width="1.800"/>`,
      `<path d="M7 50c0-10 7-14 17-14s17 4 17 14z" fill="${INK}"/><path d="M18.500 36.500L24 43l5.500-6.500" fill="#FFF"/>`],
    bg: ["var(--av-1, #D9D9D9)", "var(--av-2, #BDBDBD)", "var(--av-3, #EDEDED)", "var(--av-4, #8E8E8E)"],
  };
  const FACE_PARTS = [["hair", T("Rambut", "Hair")], ["eyes", T("Mata", "Eyes")], ["glass", T("Kacamata", "Glasses")], ["mouth", T("Mulut", "Mouth")], ["body", T("Baju", "Clothes")], ["bg", T("Latar", "Background")]];
  function faceSvg(code) {
    const c = String(code).split("-").map(Number), of = (k, i) => FACE[k][c[i]] ?? FACE[k][0], hair = of("hair", 0), m = of("mouth", 3);
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${of("bg", 5)}"/>${hair[0]}${of("body", 4)}<path d="M20.500 30h7v6q-3.500 3.500-7 0z" fill="#E9E9E9"/><ellipse cx="24" cy="22.500" rx="10.300" ry="11.200" fill="#FFF"/>${hair[1]}<g fill="${INK}">${of("eyes", 1)}</g>${of("glass", 2)}<path d="${m}" fill="${/z$/.test(m) ? (c[0] === 7 ? "#FFF" : INK) : "none"}" stroke="${c[0] === 7 ? "#FFF" : INK}" stroke-width="1.300" stroke-linecap="round"/></svg>`;
  }
  const initials = (n) => String(n || "?").replace(/^@/, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
  const shade = (n) => ["var(--av-1, #E0E0E0)", "var(--av-5, #D0D0D0)", "var(--av-3, #EAEAEA)"][[...String(n)].reduce((a, c) => a + c.codePointAt(0), 0) % 3];
  const faceText = (n) => `<span style="background:${shade(n)}">${esc(initials(n))}</span>`;
  /** Nama yang sama persis dimiliki dua orang → inisial saja, supaya wajahnya tidak tertukar. */
  function avOf(name) {
    const hit = ((state.home && state.home.people) || []).filter((p) => p.name === name);
    return hit.length === 1 ? hit[0] : null;
  }
  const avInner = (p, name) => p && p.url ? `<img src="${esc(p.url)}" alt="" data-n="${esc(name)}" referrerpolicy="no-referrer"/>` : p && p.gen ? faceSvg(p.gen) : faceText(name);
  const av = (name, cls = "", attrs = "") => `<span class="av ${cls}" aria-hidden="true" ${attrs}>${avInner(avOf(name), name)}</span>`;
  const avStack = (names, max = 5) => names.length ? `<span class="av-stack">${names.slice(0, max).map((n) => av(n, "sm")).join("")}${names.length > max ? `<span class="av sm more" aria-hidden="true"><span>+${names.length - max}</span></span>` : ""}</span>` : "";
  document.addEventListener("error", (e) => { const i = e.target; if (i.tagName === "IMG" && i.dataset.n) i.outerHTML = faceText(i.dataset.n); }, true); // foto gagal dimuat → inisial
  const haptic = (t = "light") => { try { TG.HapticFeedback.impactOccurred(t); } catch (_) { /* noop */ } };
  const hapticN = (t) => { try { TG.HapticFeedback.notificationOccurred(t); } catch (_) { /* noop */ } };

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2800);
  }
  const confirmBox = (msg) => new Promise((res) => { try { TG.showConfirm(msg, (ok) => res(!!ok)); } catch (_) { res(window.confirm(msg)); } });
  /** Pengganti window.prompt (tidak selalu didukung di webview Telegram). Resolve null bila dibatalkan. */
  function promptBox(msg, opts = {}) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; resolve(v); };
      openSheet(opts.title || T("Konfirmasi", "Confirm"), `<label class="field"><span>${esc(msg)}</span>
        <textarea id="pb-in" maxlength="300" style="min-height:70px" placeholder="${esc(opts.placeholder || T("Boleh dikosongkan", "Optional"))}"></textarea></label>
        <button class="btn primary block" id="pb-ok">${esc(opts.ok || T("Lanjut", "Continue"))}</button>
        <button class="btn block" id="pb-cancel" style="margin-top:10px">${T("Batal", "Cancel")}</button>`, (el) => {
        $("#pb-ok", el).onclick = () => { const v = $("#pb-in", el).value.trim(); closeSheet(); finish(v); };
        $("#pb-cancel", el).onclick = () => { closeSheet(); finish(null); };
      });
      state.onSheetClose = () => finish(null);
    });
  }
  function openLink(url) { try { TG.openLink(url); } catch (_) { window.open(url, "_blank"); } }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast(T("Disalin", "Copied")); } catch (_) { toast(text); } }

  // =====================================================================
  // ANIMASI KLIK
  // =====================================================================
  const fx = {
    ripple(el, e) {
      if (reduceMotion || !el || !e) return;
      const r = el.getBoundingClientRect(); const s = Math.max(r.width, r.height);
      const d = document.createElement("span"); d.className = "fx-ripple";
      d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      el.appendChild(d); setTimeout(() => d.remove(), 320);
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
  // GERAK (semua tema): ease-out, 200-300 ms; tekan = skala .96 lewat CSS (tanpa pegas).
  // =====================================================================
  const EASE_OUT = "cubic-bezier(.23,1,.32,1)";
  /** Masuk bertahap: isi yang terlihat naik 8 px + muncul, jeda 50 ms per item; item ke-10 dst. bersamaan. */
  function enter(root) {
    if (reduceMotion || !root || !root.animate) return;
    const picked = [];
    for (const el of $$(":scope > *, .metric, .li", root)) {
      if (el.querySelector(".li, .metric")) continue; // wadah: isinya yang bergerak
      if (picked.some((p) => p.contains(el))) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > 0 && r.top < innerHeight) picked.push(el);
    }
    picked.forEach((el, i) => el.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
      { duration: 240, delay: Math.min(i, 9) * 50, easing: EASE_OUT, fill: "backwards" }));
  }
  // --- tema Apple (acuan: video Fer, 30 Des 2026). Hanya transform & opacity, sedikit animasi serentak: blur per tulisan terbukti membekukan frame. ---
  const GLIDE = "cubic-bezier(.32,.72,0,1)"; // kurva sheet iOS: berangkat halus, mendarat pelan
  const up = (el, delay, px = 12, ms = 300) => el.animate([{ opacity: 0, transform: `translateY(${px}px)` }, { opacity: 1, transform: "none" }], { duration: ms, delay, easing: GLIDE, fill: "backwards" });
  /** Kartu masuk satu per satu; hanya kartu utama yang isinya ikut menyusul. */
  function enterApple(root, base = 0, max = 7) {
    if (reduceMotion || !root || !root.animate) return;
    const vis = [...root.children].flatMap((el) => el.matches(".q-minis") ? [...el.children] : [el]).map((el) => [el, el.getBoundingClientRect()])
      .filter(([, b]) => b.height > 0 && b.bottom > 0 && b.top < innerHeight).slice(0, max);
    vis.forEach(([el], i) => { up(el, base + i * 50); if (el.matches(".hero")) [...el.children].forEach((x, j) => up(x, base + i * 50 + 90 + j * 50, 8)); });
  }
  /** Nama naik per kata dari balik garis. */
  function rise(el) {
    if (reduceMotion || !el.animate) return;
    const full = el.textContent;
    el.innerHTML = full.split(" ").map((w) => `<span class="rise"><span>${esc(w)}</span></span>`).join(" ");
    const a = $$(".rise > span", el).map((w, i) => w.animate([{ translate: "0 110%" }, { translate: "0 0" }], { duration: 300, delay: i * 50, easing: GLIDE, fill: "backwards" }));
    if (a.length) a[a.length - 1].onfinish = () => { if (el.textContent === full) el.textContent = full; };
  }
  /** Pindah tab: layar lama bergeser keluar, layar baru masuk dari arah tab yang diketuk. Isi lama dipindah, bukan disalin. */
  function pushFrom(dir, y) {
    if (reduceMotion || !view.animate || !view.childElementCount) return null;
    $$(".view-ghost").forEach((x) => x.remove());
    const g = document.createElement("div"); g.className = "view-ghost"; g.inert = true; g.setAttribute("aria-hidden", "true");
    g.style.top = view.offsetTop - y + "px"; g.append(...view.childNodes); $$("[id]", g).forEach((x) => x.removeAttribute("id"));
    return () => {
      $("#app").appendChild(g);
      const o = { duration: 380, easing: GLIDE };
      g.animate([{ transform: "none" }, { transform: `translateX(${-dir * 100}%)` }], { ...o, fill: "forwards" }).onfinish = () => g.remove();
      view.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: "none" }], o);
    };
  }
  /** Emoji dibungkus satu per satu supaya hanya emoji yang diberi nada teal, bukan seluruh layar di tiap frame. */
  const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
  function monoEmoji(root) {
    if (!apple()) return;
    const list = [];
    if (root.nodeType === 3) list.push(root); else if (root.nodeType === 1) { const w = document.createTreeWalker(root, 4); while (w.nextNode()) list.push(w.currentNode); }
    for (const t of list) {
      if (t.data.search(EMOJI) < 0 || !t.parentElement || t.parentElement.closest(".emo, script, style, option, textarea")) continue;
      const box = document.createElement("span"); let at = 0;
      for (const m of t.data.matchAll(EMOJI)) { const e = document.createElement("span"); e.className = "emo"; e.textContent = m[0]; box.append(t.data.slice(at, m.index), e); at = m.index + m[0].length; }
      box.append(t.data.slice(at)); t.replaceWith(box);
    }
  }
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.isConnected && monoEmoji(n)))).observe(document.body, { childList: true, subtree: true });
  // iOS (termasuk webview Telegram) baru menerapkan :active kalau ada listener sentuh.
  document.addEventListener("touchstart", () => {}, { passive: true });
  function playFx(el, e) {
    const kind = el.dataset.fx || (el.classList.contains("btn") ? "ripple" : "");
    if (kind === "ripple") fx.ripple(el, e);
    else if (kind === "shake") fx.cls(el, "fx-shake", 300);
    else if (kind === "shine") fx.cls(el, "fx-shine", 300);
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
    }).catch(() => { throw new Error(T("Tidak ada koneksi. Cek internet lalu coba lagi.", "No connection. Check your internet and try again.")); });
    const j = await r.json().catch(() => ({ error: T("Server sedang bermasalah. Coba lagi sebentar.", "The server is having trouble. Try again shortly.") }));
    if (!r.ok) throw Object.assign(new Error(SV(j.error) || T("Gagal memproses. Coba lagi.", "That didn't go through. Try again.")), { status: r.status });
    return j;
  }
  const api = (action, data = {}) => request({ action, ...data });
  const apiForm = (fd) => request(fd, true);

  /** Semua aksi yang memanggil API lewat act(): hanya satu request berjalan, tombol lain diredupkan. */
  async function act(fn, onDone) {
    if (act.busy) return;
    act.busy = true; document.body.classList.add("busy"); const hit = act.hit; if (hit) hit.classList.add("wait");
    try { await state.quiet; const r = await fn(); if (onDone) onDone(r); return r; } catch (e) { hapticN("error"); toast(e.message); } finally { act.busy = false; document.body.classList.remove("busy"); if (hit) hit.classList.remove("wait"); }
  }
  document.addEventListener("click", (e) => { act.hit = e.target.closest ? e.target.closest(".btn, .metric") : null; }, true);

  // =====================================================================
  // SHEET & MENU
  // =====================================================================
  function openSheet(title, html, mount, face) {
    closeMenu(); drag.reset();
    $("#sheet-title").textContent = title;
    const box = document.createElement("div"); box.innerHTML = html; $("#sheet-body").replaceChildren(box); // wadah baru tiap kali: listener form lama tidak ikut jalan di form berikutnya
    $("#sheet").hidden = false;
    state.onSheetClose = null;
    try { TG.BackButton.show(); } catch (_) { /* noop */ }
    if (mount) mount(box);
    const f = $("#sheet-face"); f.hidden = !face; f.innerHTML = face ? av(face) : "";
    if (apple()) enterApple(box, 120, 6);
  }
  function closeSheet() {
    drag.leave();
    $("#sheet").hidden = true; $("#sheet-body").innerHTML = ""; clearInterval(state.chatTimer);
    try { TG.BackButton.hide(); } catch (_) { /* noop */ }
    const cb = state.onSheetClose; state.onSheetClose = null; if (cb) cb();
  }
  $("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });

  // Tema Apple: sheet ditarik lewat kepalanya. 1:1 dengan jari, bisa ditangkap lagi di tengah gerak, dilepas dengan kecepatan jari.
  // Form yang sudah diisi tidak bisa ditutup dengan tarikan (hanya ✕ / latar), supaya isian tidak hilang karena tersenggol.
  const drag = (() => {
    const panel = $(".sheet-panel"), scrim = $(".sheet-backdrop"), head = $(".sheet-head");
    let raf = 0, d = null, dirty = false;
    const on = () => state.theme === "apple";
    const live = () => panel.getBoundingClientRect().bottom - innerHeight; // posisi di layar sekarang, bukan targetnya
    const band = (over, dim) => (over * dim * .55) / (dim + .55 * Math.abs(over));
    const project = (v) => (v / 1000) * .998 / (1 - .998); // px/dtk -> jarak meluncur
    const put = (y) => { panel.style.translate = `0 ${y}px`; scrim.style.opacity = String(Math.max(0, 1 - Math.max(0, y) / panel.offsetHeight)); };
    const swipes = (ok) => { try { ok ? TG.enableVerticalSwipes() : TG.disableVerticalSwipes(); } catch (_) { /* Telegram lama */ } };
    /** Pegas teredam kritis (tanpa pantulan): mulai dari posisi & kecepatan sekarang. */
    function settle(y0, v0) {
      cancelAnimationFrame(raf);
      if (reduceMotion) { put(0); return; }
      const w = 2 * Math.PI / .3, b = v0 + w * y0; let t0 = 0;
      const step = (now) => { t0 = t0 || now; const t = (now - t0) / 1000, y = (y0 + b * t) * Math.exp(-w * t);
        if (t > .7 || (t > .1 && Math.abs(y) < .3)) return put(0);
        put(y); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }
    function reset() {
      cancelAnimationFrame(raf); d = null; dirty = false;
      for (const el of [panel, scrim]) { el.style.translate = ""; el.style.opacity = ""; el.style.animation = ""; }
      swipes(!on());
    }
    /** Keluar lewat jalan masuknya: salinan panel turun, sedangkan layar langsung bisa dipakai lagi. */
    function leave() {
      cancelAnimationFrame(raf); swipes(true);
      if (!on() || reduceMotion || $("#sheet").hidden || !panel.animate) return;
      const y = Math.max(0, live()), h = panel.offsetHeight, top = panel.scrollTop, g = document.createElement("div");
      g.className = "sheet sheet-ghost"; g.inert = true; g.setAttribute("aria-hidden", "true");
      g.append(scrim.cloneNode(false), panel.cloneNode(true));
      g.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
      const src = panel.querySelectorAll("input, select, textarea");
      g.querySelectorAll("input, select, textarea").forEach((x, i) => { if (x.type !== "file") x.value = src[i].value; });
      document.body.appendChild(g);
      const p = g.lastChild, s = g.firstChild; p.style.animation = s.style.animation = "none"; p.scrollTop = top;
      const ms = Math.max(180, 320 * (1 - y / h));
      p.animate([{ translate: `0 ${y}px` }, { translate: `0 ${h}px` }], { duration: ms, easing: GLIDE, fill: "forwards" });
      s.animate([{ opacity: s.style.opacity || 1 }, { opacity: 0 }], { duration: ms, easing: GLIDE, fill: "forwards" });
      setTimeout(() => g.remove(), ms);
    }
    head.addEventListener("pointerdown", (e) => {
      if (!on() || d || e.button > 0 || e.target.closest("button")) return;
      const y = live(); cancelAnimationFrame(raf); // tangkap di mana pun panel sedang berada
      panel.style.animation = scrim.style.animation = "none"; put(y);
      d = { id: e.pointerId, from: e.clientY - y, hist: [[e.timeStamp, e.clientY]] };
      try { head.setPointerCapture(e.pointerId); } catch (_) { /* pointer sudah lepas */ }
    });
    head.addEventListener("pointermove", (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.hist.push([e.timeStamp, e.clientY]); if (d.hist.length > 6) d.hist.shift();
      const y = e.clientY - d.from, h = panel.offsetHeight;
      put(y < 0 ? band(y, h) : dirty ? band(y, h) * .5 : y);
    });
    const end = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const [t0, a] = d.hist[0], [t1, b] = d.hist[d.hist.length - 1];
      const still = e.timeStamp - t1 > 80; // jari sempat berhenti = tanpa lemparan
      const v = still || t1 === t0 ? 0 : (b - a) / (t1 - t0) * 1000, y = live(); d = null;
      if (e.type === "pointerup" && !dirty && y > 0 && y + project(v) > panel.offsetHeight / 2) { haptic(); return closeSheet(); }
      settle(y, dirty ? 0 : v);
    };
    head.addEventListener("pointerup", end); head.addEventListener("pointercancel", end);
    $("#sheet-body").addEventListener("input", (e) => { if (e.target.type !== "search") dirty = true; });
    return { reset, leave };
  })();

  function renderMenu() {
    const m = me();
    return `<div class="mh">${T("Tema", "Theme")}</div><div class="chips">${Object.entries(THEMES).map(([k, t]) =>
      `<button class="chip" data-act="theme" data-key="${k}" aria-pressed="${state.theme === k}">${esc(t.name)}</button>`).join("")}</div>
      <div class="mh">Bahasa / Language</div><div class="chips">${[["id", "Indonesia"], ["en", "English"]].map(([k, l]) =>
      `<button class="chip" data-act="lang" data-key="${k}" lang="${k}" aria-pressed="${LANG === k}">${l}</button>`).join("")}</div>
      <hr><button class="mi" data-act="avatar">${T("Foto &amp; avatar", "Photo &amp; avatar")} ${av(m.name, "sm")}</button>
      <button class="mi" data-act="edit-bank">${T("Data diri &amp; rekening", "Profile &amp; bank account")} <span class="meta">${m.bank ? T("Ubah", "Edit") : T("Belum diisi", "Not filled in")}</span></button>
      <label class="mi check"><span>${T("Pengingat 08.00, 12.00 &amp; 18.00", "Reminders at 08.00, 12.00 &amp; 18.00")}</span><input type="checkbox" data-act="toggle-notif" ${m.notify_enabled ? "checked" : ""}/></label>
      ${!m.bot_started ? `<button class="mi" data-act="enable-notif">${T("Aktifkan notifikasi bot", "Turn on bot notifications")} <span class="pill warn">${T("Belum aktif", "Off")}</span></button>` : ""}
      <hr><button class="mi" data-act="faq">${T("❓ FAQ &amp; bantuan", "❓ FAQ &amp; help")}</button>
      <button class="mi" data-act="birthdays">${T("🎂 Ulang tahun", "🎂 Birthdays")} <span class="meta">${T("Semua anggota", "Everyone")}</span></button>
      <button class="mi" data-goto="resolutions">${T("✨ Resolusi tahunan", "✨ Yearly resolutions")} <span class="meta">${T("Fitur tambahan", "Extra feature")}</span></button>
      <hr><button class="mi" data-act="copy" data-text="${m.telegram_id}">Telegram ID <span class="meta">${m.telegram_id}</span></button>
      <div class="mi" style="cursor:default">${T(`Peran <span`, `Role <span`)} class="meta">${esc(ROLE[m.role])}</span></div>
      ${m.is_lead ? `<hr><button class="mi" data-goto="team">${T("Kelola tim &amp; peran", "Manage team &amp; roles")} <span class="meta">DL/CT</span></button>
        <button class="mi" data-act="settings">${T(`Pengaturan acara <span`, `Event settings <span`)} class="meta">${esc(HARI[conf().weekly_day] || T("Kamis", "Thursday"))} ${esc(conf().weekly_time || "")}</span></button>` : ""}`;
  }
  function toggleMenu() {
    const el = $("#menu");
    if (!el.hidden) return closeMenu();
    el.innerHTML = renderMenu(); el.hidden = false;
  }
  function closeMenu() { $("#menu").hidden = true; }
  document.addEventListener("click", (e) => { if (!$("#menu").hidden && !e.target.closest("#menu, #menu-btn")) closeMenu(); }, true);

  // =====================================================================
  // DATA & NAVIGASI
  // =====================================================================
  const load = {
    kas: async () => (state.kas = await api("kas.home")),
    home: async () => {
      const lama = new Map(((state.home && state.home.people) || []).filter((p) => p.url).map((p) => [p.url.split("?")[0], p.url]));
      [state.home] = await Promise.all([api("home"), api("kas.home").then((k) => { state.kas = k; }).catch(() => { state.kas ||= null; })]); if (state.home.config && state.home.config.myjpcc_url) CFG.myjpccUrl = state.home.config.myjpcc_url;
      for (const p of state.home.people || []) if (p.url) p.url = lama.get(p.url.split("?")[0]) || p.url; // foto yang sama: link lama, tidak berkedip
      return state.home;
    },
    members: async () => (state.members = await api("members.list")),
    bills: async () => {
      const [b] = await Promise.all([api("bills.list"), load.kas().catch(() => {})]);
      const ids = (x) => x ? x.toPay.filter((i) => i.status === "unpaid").map((i) => i.id).join() : null;
      if (ids(b) !== ids(state.bills)) state.paySel = null; // pilihan bayar dipertahankan selama daftarnya sama
      return (state.bills = b);
    },
    events: async () => (state.events = await api("events.list")),
    duties: async () => (state.duties = await api("duties.list")),
    resolutions: async () => {
      const d = await api("resolutions.list", { year: state.resYear });
      state.resPool = d.stage === "draft" ? null : await api("resolutions.pool", { year: state.resYear });
      return (state.resolutions = d);
    },
    team: async () => (state.members = await api("members.list")),
  };
  const DATA_KEY = { home: "home", events: "events", duties: "duties", money: "bills", resolutions: "resolutions", team: "members" };
  const LOADER = { home: "home", events: "events", duties: "duties", money: "bills", resolutions: "resolutions", team: "team" };
  const RENDER = {};

  /** Permintaan pengganti untukku; daftar tugas kosong (DL/CT). Kosong bila server lama. */
  const asks = () => (state.home && state.home.pending.swapAsks) || [];
  const openDuties = () => (state.home && state.home.lead && state.home.lead.open_duties) || [];
  const openWhy = (d) => [d.declined.length ? T(`${d.declined.join(", ")} tidak bisa`, `${d.declined.join(", ")} can't make it`) : "", d.pending.length ? T(`${d.pending.join(", ")} belum menjawab`, `${d.pending.join(", ")} hasn't replied`) : "",
    d.asked.length ? T(`menunggu jawaban ${d.asked.join(", ")}`, `waiting for ${d.asked.join(", ")}`) : ""].filter(Boolean).join("; ");
  const openName = (d) => d.role ? dutyName(d.role) : T("Belum ada petugas", "Nobody on duty");
  const askCard = (w) => `<div class="card need"><div class="pills"><span class="pill warn">${T("Diminta menggantikan", "Asked to take over")}</span></div>
      <div class="title">${esc(dutyName(w.role))}</div><div class="meta">${esc(w.event.title)} · ${fmt(w.event.starts_at)}</div><div class="meta">${T(`Menggantikan ${esc(w.from_name)}`, `Replacing ${esc(w.from_name)}`)}</div>
      ${w.notes ? `<div class="meta pre" style="margin-top:6px">${esc(w.notes)}</div>` : ""}
      <div class="actions"><button class="btn primary sm" data-act="ask-yes" data-id="${w.id}" data-fx="stamp">${T("Saya ambil", "I'll take it")}</button><button class="btn sm" data-act="ask-no" data-id="${w.id}">${T("Tidak bisa", "Can't make it")}</button></div></div>`;

  function badgeCounts() {
    const p = state.home ? state.home.pending : null;
    if (!p) return {};
    return {
      home: 0,
      events: p.unconfirmed.length,
      duties: p.dutiesPending.length + asks().length,
      money: p.outstanding.filter((i) => i.status === "unpaid").length + p.toVerify.length + kasTodoCount(),
    };
  }
  function renderTabs() {
    const b = badgeCounts();
    $("#tabs").innerHTML = `<div class="seg-wrap">${TABS.map((t) =>
      `<button class="tab" role="tab" data-tab="${t.key}" aria-selected="${state.tab === t.key}" title="${t.label}" aria-label="${t.label}${b[t.key] ? T(`, ${b[t.key]} perlu tindakan`, `, ${b[t.key]} need action`) : ""}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[t.key]}</svg><span class="lbl">${t.label}</span>${b[t.key] ? `<span class="badge">${b[t.key]}</span>` : ""}</button>`).join("")}</div>`;
    const sel = $(`#tabs [data-tab="${state.tab}"]`);
    if (sel) sel.scrollIntoView({ block: "nearest", inline: "center" });
  }
  /** Tombol + di kanan bawah: Acara (DL/CT) paling atas, lalu Keuangan yang membuka tiga pilihan. Anggota biasa langsung ke tiga pilihan itu. */
  const addList = (it) => `<div class="menu-list add-list">${it.filter(Boolean).map(([a, ico, t, d]) => `<button class="mi" data-act="${a}"><span class="ico" aria-hidden="true">${ico}</span><span class="grow">${t}</span><span class="meta">${d}</span></button>`).join("")}</div>`;
  function addSheet() {
    if (!lead()) return moneySheet();
    openSheet(T("Tambah", "Add"), addList([
      ["new-event", "📅", T("Acara", "Event"), "DATE, hangout"],
      ["add-money", "💰", T("Keuangan", "Money"), T("Klaim, tagihan, bayar", "Claim, bill, pay")],
    ]));
  }
  function moneySheet() {
    openSheet(T("Keuangan", "Money"), addList([
      state.kas && ["claim-new", "🧾", T("Klaim", "Claim"), T("Ganti uangmu", "Get paid back")],
      ["add-bill", "💸", T("Tagihan", "Bill"), T("Tagih teman", "Charge friends")],
      ["add-pay", "✅", T("Bayar", "Pay"), T("Kirim bukti", "Send proof")],
    ]));
  }
  function billSheet() {
    openSheet(T("Buat tagihan", "New bill"), addList([
      ["new-split", "📋", T("Dari teks", "From text"), T("Nama dan nominal", "Names and amounts")],
      ["new-receipt", "🧾", T("Dari struk", "From receipt"), T("Isi per item", "Item by item")],
      ["new-bill", "👥", T("Per orang", "Per person"), T("Kado, piutang", "Gifts, debts")],
    ]));
  }
  function renderHeader() {
    const m = me();
    const put = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
    const jam = new Date(Date.now() + 7 * 3600e3).getUTCHours();
    put("#who-hi", !apple() || !m ? "DATE · JPCC" : jam < 11 && jam > 3 ? T("Selamat pagi,", "Good morning,") : jam < 15 && jam > 3 ? T("Selamat siang,", "Good afternoon,") : jam < 18 && jam > 3 ? T("Selamat sore,", "Good afternoon,") : T("Selamat malam,", "Good evening,"));
    put("#who-name", m ? m.name : "");
    put("#who-role", m ? (apple() ? new Date().toLocaleDateString(LOC, { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" }) + " · " : "") + ROLE[m.role] : "");
    const f = $("#me-face"); if (m) { const h = avInner(avOf(m.name), m.name); if (f.dataset.h !== h) { f.dataset.h = h; f.innerHTML = h; } }
    $("#fab").hidden = !m || !!(state.home && state.home.gate);
  }

  async function show(tab, { reload = true } = {}) {
    if (tab === "team" && !lead()) tab = "home";
    const from = state.tab, y0 = window.scrollY, dir = VIEWS.indexOf(tab) < VIEWS.indexOf(from) ? -1 : 1;
    state.tab = tab; state.justDone = null; closeMenu();
    renderTabs(); renderHeader();
    const key = DATA_KEY[tab], instan = apple() && reload && !!state[key];
    if (!instan && (reload || !state[key])) {
      if (!state[key]) view.innerHTML = `<div class="loading">${T("Memuat…", "Loading…")}</div>`;
      try { await load[LOADER[tab]](); } catch (e) { view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    }
    if (state.tab !== tab) return;
    const html = RENDER[tab](), push = apple() && from !== tab && !$(".loading", view) ? pushFrom(dir, y0) : null;
    view.innerHTML = state.html = html;
    window.scrollTo({ top: 0 });
    if (push) push(); else if (apple()) { enterApple(view); if (tab === "home") rise($("#who-name")); } else enter(view);
    if (instan) refresh([LOADER[tab]]); else if (apple()) prefetch();
  }
  function rerender() {
    const y = window.scrollY;
    renderTabs(); renderHeader();
    view.innerHTML = state.html = RENDER[state.tab]();
    window.scrollTo({ top: y });
  }
  const jeda = (ms) => new Promise((ok) => setTimeout(ok, ms));
  /** Tema Apple: layar tampil dulu dari data terakhir, data baru menyusul di belakang; digambar ulang hanya kalau isinya berubah. */
  function refresh(keys) {
    const t = performance.now(), tab = state.tab;
    state.quiet = Promise.all(keys.map((k) => load[k]())).then(() => null, (e) => e).then(async (e) => {
      if (e) return toast(e.message);
      await jeda(Math.max(0, 460 - (performance.now() - t))); // jangan mengganti isi di tengah gerakan
      if (state.tab !== tab || (!$("#sheet").hidden && tab !== "home")) return;
      if (RENDER[tab]() !== state.html) rerender(); else renderTabs();
    });
    return state.quiet;
  }
  /** Siapkan tab lain setelah layar pertama tenang, supaya perpindahan pertama pun langsung. */
  function prefetch() {
    clearTimeout(prefetch.t);
    prefetch.t = setTimeout(() => { if (!act.busy) state.quiet = Promise.all(["events", "duties", "bills"].filter((k) => !state[k]).map((k) => load[k]().catch(() => {}))); }, 900);
  }
  /** Tugas/kehadiran di antrean sudah dijawab server: langsung pindahkan kartunya, data lengkap menyusul. */
  async function settled(list, id, ...keys) {
    if (!apple() || state.tab !== "home") return reloadAll(...keys);
    const before = todo(), P = state.home.pending; P[list] = P[list].filter((x) => x.id !== id);
    const left = todo(), gone = before.find((q) => !left.some((x) => x.key === q.key));
    if (!gone) return reloadAll(...keys);
    state.justDone = gone; state.events = null; if (keys.includes("duties")) state.duties = null;
    await swapHome(before.length, left.length);
    setTimeout(() => { if (!act.busy) refresh(["home"]).then(prefetch); }, 0);
  }
  async function reloadAll(...keys) {
    const before = apple() && state.tab === "home" && state.home ? todo() : null;
    await Promise.all(keys.map((k) => load[k]().catch(() => {})));
    const left = before && state.tab === "home" ? todo() : null, gone = left && before.slice(0, 3).find((q) => !left.some((x) => x.key === q.key));
    if (!gone) return rerender();
    state.justDone = gone;
    await swapHome(before.length, left.length);
  }

  // =====================================================================
  // BERANDA
  // =====================================================================
  const statusPill = (s) => s === "paid" ? `<span class="pill ok">${T("Lunas", "Paid")}</span>` : s === "submitted" ? `<span class="pill warn wait">${T("Menunggu approve", "Awaiting approval")}</span>` : `<span class="pill danger">${T("Belum ditransfer", "Not paid yet")}</span>`;
  const dutyPill = (s) => s === "confirmed" ? `<span class="pill ok">${T("Siap", "Ready")}</span>` : s === "declined" ? `<span class="pill danger">${T("Tidak bisa", "Can't make it")}</span>` : `<span class="pill warn">${T("Belum konfirmasi", "Not confirmed")}</span>`;
  const planLabel = (p) => EN ? new Date(p.target + "T12:00:00+07:00").toLocaleDateString(LOC, { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "short" }) : p.label;
  const absenUrl = (e) => e.absen_url || CFG.myjpccUrl || "";

  const svgIco = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const BELL = '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>', PEOPLE = '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M17.500 14.500c2.300.6 3.500 2.500 3.500 5.500"/>';
  /** Tema Apple: semua yang menunggu tindakanku dalam satu antrean. who = orangnya (wajah), ico = tanpa orang. b = [label, atribut]. */
  function todo() {
    const p = state.home.pending, L = state.home.lead, k = kasTodo(), q = [], money = (seg) => `data-goto="money" data-seg-to="${seg}"`;
    if (L && L.plan) q.push({ key: "plan", ico: ICON.events, name: planLabel(L.plan), sub: T("Acara belum ditentukan", "No event set yet"), text: T("DL/CT diingatkan tiap 08.00 sampai acara dibuat atau ditandai libur.", "DL/CT are reminded at 08.00 daily until an event is created or the week is marked off."),
      b: [T("Buat acara", "Create event"), `data-act="new-event" data-date="${L.plan.target}"`], b2: [T("Libur", "No event"), `data-act="plan-skip" data-date="${L.plan.target}"`] });
    if (L && L.pending_members) q.push({ key: "members", ico: PEOPLE, name: T(`${L.pending_members} pendaftar baru`, `${L.pending_members} new sign-ups`), sub: T("Menunggu persetujuan", "Awaiting approval"), text: T("Mereka belum bisa membuka app sebelum diterima.", "They can't open the app until accepted."), b: [T("Lihat", "Review"), 'data-goto="team"'] });
    if (!me().bot_started) q.push({ key: "notif", ico: BELL, name: T("Notifikasi", "Notifications"), sub: T("Belum aktif", "Off"), text: T("Izinkan bot mengirim pesan supaya pengingatnya masuk.", "Allow the bot to message you so reminders arrive."), b: [T("Aktifkan", "Turn on"), 'data-act="enable-notif"'] });
    openDuties().forEach((d) => q.push({ key: "g" + d.event.id + d.role, ico: ICON.duties, name: openName(d), sub: d.role ? T("Tugas belum ada orangnya", "Duty not covered") : d.event.title, text: `${d.event.title}, ${fmt(d.event.starts_at)}${openWhy(d) ? `. ${openWhy(d)}` : ""}`, b: [T("Atur tugas", "Sort out duties"), 'data-goto="duties"'] }));
    asks().forEach((w) => q.push({ key: "s" + w.id, who: w.from_name, name: dutyName(w.role), sub: T(`Menggantikan ${w.from_name}`, `Replacing ${w.from_name}`), text: `${w.event.title}, ${fmt(w.event.starts_at)}`,
      b: [T("Saya ambil", "I'll take it"), `data-act="ask-yes" data-id="${w.id}"`], b2: [T("Tidak bisa", "Can't make it"), `data-act="ask-no" data-id="${w.id}"`] }));
    p.dutiesPending.forEach((d) => q.push({ key: "t" + d.id, who: d.partners[0], ico: ICON.duties, name: dutyName(d.role), sub: d.partners.length ? T(`Bareng ${d.partners.join(", ")}`, `With ${d.partners.join(", ")}`) : T("Tugasmu", "Your duty"), text: `${d.event.title}, ${fmt(d.event.starts_at)}`,
      b: [T("Siap", "I'm in"), `data-act="duty-yes" data-id="${d.id}"`], b2: [T("Tidak bisa", "Can't make it"), `data-act="duty-no" data-id="${d.id}"`] }));
    p.unconfirmed.forEach((e) => q.push({ key: "e" + e.id, ico: ICON.events, name: e.title, sub: T("Kamu hadir?", "Are you going?"), text: `${fmt(e.starts_at)}${e.kind === "date_online" ? " · Online" : e.location ? " · " + e.location : ""}`,
      b: [T("Hadir", "Going"), `data-act="rsvp" data-id="${e.id}" data-status="hadir"`], b2: [T("Tidak bisa", "Can't make it"), `data-act="rsvp" data-id="${e.id}" data-status="tidak"`] }));
    p.toVerify.forEach((i) => q.push({ key: "v" + i.id, who: i.debtor_name, name: i.debtor_name, sub: T(`Sudah transfer ${rp(i.amount)}`, `Sent ${rp(i.amount)}`), text: i.for_name ? T(`Untuk ${i.title}, penerimanya ${i.for_name} (nonaktif). Kamu yang memutuskan.`, `For ${i.title}, owed to ${i.for_name} (inactive). You decide.`) : T(`Untuk ${i.title}. Cek buktinya, lalu approve.`, `For ${i.title}. Check the proof, then approve.`), b: [T("Cek bukti", "Check proof"), money("approve")] }));
    k.pay.forEach((c) => q.push({ key: "c" + c.id, who: c.claimant_name, name: c.mine ? T("Klaimmu", "Your claim") : c.claimant_name, sub: T(`Klaim ${rp(c.amount)}`, `Claim ${rp(c.amount)}`), text: c.title, b: [T("Cek dan bayar", "Check and pay"), `data-act="claim-pay" data-id="${c.id}"`] }));
    k.approvals.forEach((d) => q.push({ key: "a" + d.id, who: d.by, name: d.by, sub: T("Perlu persetujuanmu", "Needs your approval"), text: `${d.title}, ${rp(d.total)}`, b: [T("Cek dan setujui", "Check and approve"), `data-act="draft-answer" data-id="${d.id}"`] }));
    k.mine.filter((c) => !k.pay.includes(c)).forEach((c) => q.push({ key: "m" + c.id, who: me().name, name: c.title, sub: `${CLAIM_ST[c.status][0]} · ${rp(c.amount)}`, text: c.reason || T("Klaim ini menunggu langkahmu berikutnya.", "This claim is waiting for your next step."), b: [T("Buka klaim", "Open claim"), money("claims")] }));
    k.drafts.forEach((d) => q.push({ key: "d" + d.id, who: me().name, name: d.title, sub: T(`Ditahan · ${rp(d.total)}`, `On hold · ${rp(d.total)}`), text: T("Belum ada yang dikabari sampai kamu jalankan.", "Nobody is notified until you send it."), b: [T("Cek dan jalankan", "Check and send"), `data-act="draft-review" data-id="${d.id}"`] }));
    p.outstanding.filter((i) => i.status === "unpaid").forEach((i) => q.push({ key: "o" + i.id, who: i.creditor_name, name: T(`Transfer ke ${i.creditor_name}`, `Pay ${i.creditor_name}`), sub: rp(i.amount), text: i.title + (i.due_date ? T(`, sebelum ${fmtD(i.due_date)}`, `, by ${fmtD(i.due_date)}`) + (overdue(i.due_date) ? " " + T("(lewat)", "(overdue)") : "") : ""), b: [T("Bayar", "Pay"), money("pay")] }));
    return q;
  }
  const tok = (q) => q.who ? av(q.who, "", `data-tok="${esc(q.key)}"`) : `<span class="av ico" aria-hidden="true" data-tok="${esc(q.key)}">${svgIco(q.ico)}</span>`;
  const qHead = (q) => `<div class="row q-head">${tok(q)}<div class="grow"><div class="title q-t ellipsis">${esc(q.name)}</div><div class="meta q-t ellipsis">${esc(q.sub)}</div></div></div>`;
  function queueHtml() {
    const q = todo(), done = state.justDone, [top, ...rest] = q, mini = rest.slice(0, done ? 1 : 2), more = rest.slice(mini.length);
    const doneCard = done ? `<div class="card mini">${qHead({ ...done, sub: T("Baru saja", "Just now") })}<div class="q-done q-t">✓ ${T("Beres", "Done")}</div></div>` : "";
    if (!top) return `<div class="q-count">${T("Tidak ada yang perlu kamu tindak", "Nothing needs you")}</div>${doneCard ? `<div class="q-minis">${doneCard}</div>` : `<div class="card empty q-t">${T("Semua beres. Tidak ada yang perlu ditindaklanjuti.", "All done. Nothing needs your attention.")}</div>`}`;
    const btn = (b, c) => `<button class="btn ${c}" ${b[1]}><span class="q-t">${b[0]}</span></button>`;
    return `<h2 class="q-count"><span class="q-n">${q.length}</span> ${T("hal perlu kamu tindak", q.length === 1 ? "thing needs you" : "things need you")}</h2>
      <div class="card need hero">${qHead(top)}<div class="q-text q-t">${esc(top.text)}</div><div class="q-btns">${btn(top.b, "primary")}${top.b2 ? btn(top.b2, "") : ""}</div></div>
      ${mini.length || done ? `<div class="q-minis">${mini.map((m) => `<div class="card mini">${qHead(m)}${btn(m.b, "")}</div>`).join("")}${doneCard}</div>` : ""}
      ${more.length ? `<div class="group-title">${T("Berikutnya", "Next")}</div><div class="card flat">${more.map((m) => `<div class="li row">${tok(m)}<div class="grow"><div class="title ellipsis">${esc(m.name)}</div><div class="meta ellipsis">${esc(m.sub)}</div></div>${btn(m.b, "sm")}</div>`).join("")}</div>` : ""}`;
  }
  /** Satu hal beres: tulisan memudar, wajah berpindah ke kartu berikutnya, angka berganti, tulisan baru menajam. */
  async function swapHome(n0, n1) {
    if (reduceMotion || !view.animate) return rerender();
    const at = (el) => { const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, bg: getComputedStyle(el).backgroundColor }; };
    const old = new Map($$("[data-tok]", view).map((el) => [el.dataset.tok, at(el)]));
    const pudar = $$(".hero, .mini", view).flatMap((c) => $$(".q-t", c));
    pudar.forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: "ease-out", fill: "forwards" }));
    await jeda(130);
    if (state.tab !== "home") return;
    rerender();
    const D = 460, baru = $$("[data-tok]", view).map((el) => [el, old.get(el.dataset.tok), at(el)]);
    for (const [el, a, b] of baru) {
      if (!a || (Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2) || Math.min(a.y, b.y) > scrollY + innerHeight) continue;
      // dua lapis: mendatar & tegak punya kurva sendiri, jadi lintasannya melengkung tanpa patah di tengah
      const f = document.createElement("span"), w = el.cloneNode(true); w.removeAttribute("data-tok"); f.className = "fly";
      f.style.cssText = `left:${b.x}px;top:${b.y}px`; w.style.cssText = `width:${b.w}px;height:${b.w}px;background:${b.bg};transform-origin:0 0`; f.append(w);
      document.body.appendChild(f); el.style.visibility = "hidden";
      if (a.bg !== b.bg) w.animate([{ backgroundColor: a.bg }, { backgroundColor: b.bg }], { duration: D });
      f.animate([{ transform: `translateX(${a.x - b.x}px)` }, { transform: "none" }], { duration: D, easing: "cubic-bezier(.45,.05,.2,1)", fill: "both" });
      w.animate([{ transform: `translateY(${a.y - b.y}px) scale(${a.w / b.w})` }, { transform: "none" }], { duration: D, easing: GLIDE, fill: "both" }).onfinish = () => { el.style.visibility = ""; f.remove(); };
    }
    $$(".hero .q-t, .mini .q-t", view).forEach((el, i) => up(el, 140 + Math.min(i, 6) * 40, 6, 260));
    const n = $(".q-n", view);
    if (n && n0 !== n1) {
      n.innerHTML = `<span class="q-old" aria-hidden="true">${n0}</span><span>${n1}</span>`;
      n.firstChild.animate([{ translate: "0 0", opacity: 1 }, { translate: "0 -100%", opacity: 0 }], { duration: 300, easing: EASE_OUT, fill: "forwards" });
      n.lastChild.animate([{ translate: "0 100%", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 300, easing: EASE_OUT });
      setTimeout(() => { if (n.isConnected) n.textContent = n1; }, 300);
    }
    await jeda(D + 40); // aksi berikutnya (mis. dialog myJPCC) menunggu kartu mendarat
  }
  /** Satu baris tugasku di beranda. status null = masih rencana di Google Sheet. */
  const myDutyRow = (d) => `<div class="li row between"><div class="grow"><b>${esc(d.roles.map(dutyName).join(" + "))}</b><div class="meta">${fmt(d.date + "T12:00:00+07:00", false)} · ${KIND[d.kind] || esc(d.kind)}</div></div>${d.status ? dutyPill(d.status) : `<span class="pill">${T("Rencana", "Planned")}</span>`}</div>`;

  RENDER.home = () => {
    const p = state.home.pending;
    const unpaid = p.outstanding.filter((i) => i.status === "unpaid");
    const nothing = !kasTodoCount() && !asks().length && !openDuties().length && !unpaid.length && !p.unconfirmed.length && !p.toVerify.length && !p.todayHadir.length && !p.dutiesPending.length && !p.dutiesToday.length;
    let h = "";
    const L = state.home.lead, Q = apple();
    if (Q) h += queueHtml();
    if (!Q && L && L.plan) {
      h += `<div class="card need" style="background:var(--warnbg);color:var(--warnfg)"><b>🗓 ${T(`Acara ${esc(planLabel(L.plan))} belum ditentukan.`, `No event set for ${esc(planLabel(L.plan))} yet.`)}</b> ${T("DL/CT diingatkan tiap 08.00 sampai acara dibuat atau ditandai libur.", "DL/CT are reminded at 08.00 daily until an event is created or the week is marked off.")}
        <div class="actions"><button class="btn primary sm" data-act="new-event" data-date="${L.plan.target}">${T("Buat acara", "Create event")}</button>
          <button class="btn sm" data-act="plan-skip" data-date="${L.plan.target}">${T("Libur minggu ini", "No event this week")}</button></div></div>`;
    }
    if (!Q && L && L.pending_members) {
      h += `<div class="card clickable need" data-goto="team" style="background:var(--accbg);color:var(--accfg)"><b>${T(`${L.pending_members} orang menunggu persetujuan.`, `${L.pending_members} waiting for approval.`)}</b> ${T("Ketuk untuk terima atau tolak.", "Tap to accept or decline.")}</div>`;
    }
    if (!Q && !me().bot_started) {
      h += `<div class="card need" style="background:var(--warnbg);color:var(--warnfg)"><b>${T("Notifikasi belum aktif.", "Notifications are off.")}</b> ${T("Izinkan bot mengirim pesan supaya pengingat 08.00, 12.00 &amp; 18.00 masuk.", "Allow the bot to message you so the 08.00, 12.00 &amp; 18.00 reminders arrive.")}
        <div class="actions"><button class="btn primary sm" data-act="enable-notif">${T("Aktifkan", "Turn on")}</button></div></div>`;
    }
    if (!Q) h += `<div class="metrics">
      <button class="metric ${p.unconfirmed.length ? "hot" : ""}" data-goto="events"><div class="k">${T("Belum konfirmasi hadir", "Attendance to confirm")}</div><div class="v">${p.unconfirmed.length}</div></button>
      <button class="metric ${p.dutiesPending.length ? "hot" : ""}" data-goto="duties"><div class="k">${T("Tugas belum dikonfirmasi", "Duties to confirm")}</div><div class="v">${p.dutiesPending.length}</div></button>
      <button class="metric ${unpaid.length ? "hot" : ""}" data-goto="money"><div class="k">Outstanding</div><div class="v">${rp(p.outstandingUnpaidTotal)}</div></button>
      <button class="metric ${p.toVerify.length ? "hot" : ""}" data-goto="money" data-seg-to="approve"><div class="k">${T("Bukti menunggu approve-ku", "Proofs for me to approve")}</div><div class="v">${p.toVerify.length}</div></button>
    </div>`;
    if (L && L.attendance && L.attendance.length) {
      h += `<div class="group-title">${T("Siapa sudah absen", "Who has replied")}</div>` + L.attendance.map((e) => `<div class="card"><div class="title">${esc(e.title)}</div><div class="meta">${fmt(e.starts_at)}</div>${avStack(e.hadir.map((x) => x.name))}
        <div class="actions">${Object.keys(ATT).map((k) => `<button class="btn sm" data-act="attendance" data-id="${e.id}" data-group="${k}">${ATT[k]}: ${e[k].length}</button>`).join("")}</div></div>`).join("");
    }
    if (nothing && !Q) h += `<div class="card empty"><div class="big">🎉</div>${T("Semua beres. Tidak ada yang perlu ditindaklanjuti.", "All done. Nothing needs your attention.")}</div>`;

    if (p.todayHadir.length || p.dutiesToday.length) {
      h += `<div class="group-title">${T("Hari ini", "Today")}</div>`;
      h += p.todayHadir.map((e) => `<div class="card"><div class="title">${esc(e.title)}</div>
        <div class="meta">${fmt(e.starts_at)}${where(e)}</div>
        <div class="actions">${joinBtn(e)}${absenUrl(e) ? `<button class="btn primary sm" data-act="absen" data-url="${esc(absenUrl(e))}">${T("📝 Absen di myJPCC", "📝 Check in on myJPCC")}</button><button class="btn sm" data-act="copy" data-text="${esc(absenUrl(e))}">${T("📋 Salin link", "📋 Copy link")}</button>` : ""}</div></div>`).join("");
      h += p.dutiesToday.map((d) => `<div class="card"><div class="pills"><span class="pill accent">${T("Tugasmu", "Your duty")}</span></div>
        <div class="title">${esc(dutyName(d.role))}</div><div class="meta">${esc(d.event.title)}${d.partners.length ? " " + T("· bareng", "· with") + " " + esc(d.partners.join(", ")) : ""}</div>
        <div class="actions"><button class="btn sm" data-act="chat" data-id="${d.id}">${T("💬 Chat tugas", "💬 Duty chat")}</button></div></div>`).join("");
    }
    if (!Q && openDuties().length) {
      h += `<div class="group-title">${T("Tugas belum ada orangnya", "Duties not covered")}</div><div class="card flat need">` + openDuties().map((d) => `<div class="li row between"><div class="grow"><div class="title">${esc(openName(d))}</div><div class="meta">${esc(d.event.title)} · ${fmt(d.event.starts_at)}</div>${openWhy(d) ? `<div class="meta">${esc(openWhy(d))}</div>` : ""}</div><button class="btn sm" data-goto="duties">${T("Atur", "Sort out")}</button></div>`).join("") + "</div>";
    }
    if (!Q && asks().length) h += `<div class="group-title">${T("Permintaan menggantikan tugas", "Requests to take over a duty")}</div>` + asks().map(askCard).join("");
    if (!Q && p.dutiesPending.length) {
      h += `<div class="group-title">${T("Jadwal tugas perlu konfirmasi", "Duties to confirm")}</div>`;
      h += p.dutiesPending.map((d) => dutyMineCard({ ...d, status: "pending", assignees: d.partners.map((n) => ({ name: n })) }, d.event)).join("");
    }
    if (!Q && p.unconfirmed.length) {
      h += `<div class="group-title">${T("Konfirmasi kehadiran", "Confirm attendance")}</div>`;
      h += p.unconfirmed.map((e) => `<div class="card"><div class="pills"><span class="pill accent">${KIND[e.kind]}</span></div>
        <div class="title">${esc(e.title)}</div><div class="meta">${fmt(e.starts_at)}${where(e)}</div>
        <div class="actions"><button class="btn primary sm" data-act="rsvp" data-id="${e.id}" data-status="hadir" data-fx="stamp">${T("✅ Hadir", "✅ Going")}</button>
          <button class="btn sm" data-act="rsvp" data-id="${e.id}" data-status="tidak" data-fx="shake">${T("Tidak bisa", "Can't make it")}</button></div></div>`).join("");
    }
    if (state.kas && !Q) h += kasTodoHtml();
    const owe = Q ? p.outstanding.filter((i) => i.status !== "unpaid") : p.outstanding;
    if (owe.length) {
      h += `<div class="group-title">${Q ? T("Menunggu approve", "Awaiting approval") : T("Outstanding yang perlu ditransfer", "Outstanding to transfer")} <button class="btn link" data-goto="money">${T("Lihat semua", "See all")}</button></div><div class="card flat">`;
      h += owe.map((i) => `<div class="li row">${av(i.creditor_name)}<div class="grow"><div class="title ellipsis">${esc(i.title)}</div>
          <div class="meta">${T(`ke ${esc(i.creditor_name)}`, `to ${esc(i.creditor_name)}`)}${i.due_date ? ` · <span class="${overdue(i.due_date) ? "late" : ""}">${T(`sebelum ${fmtD(i.due_date)}`, `by ${fmtD(i.due_date)}`)}${overdue(i.due_date) ? " " + T("(lewat)", "(overdue)") : ""}</span>` : ""}</div></div>
        <div style="text-align:right"><div class="amount">${rp(i.amount)}</div>
          ${i.status === "submitted" ? `<span class="pill warn wait">${T("Menunggu approve", "Awaiting approval")}</span>` : `<button class="btn sm" data-goto="money" data-seg-to="pay">${T("Bayar", "Pay")}</button>`}</div></div>`).join("");
      h += `</div>`;
    }
    if (!Q && p.toVerify.length) {
      h += `<div class="group-title">${T("Bukti transfer menunggu approve-ku", "Transfer proofs for me to approve")}</div><div class="card flat">`;
      h += p.toVerify.map((i) => `<div class="li row">${av(i.debtor_name)}<div class="grow"><div class="title">${esc(i.debtor_name)}</div>
        <div class="meta ellipsis">${esc(i.title)}${i.for_name ? T(`, untuk ${esc(i.for_name)} (nonaktif)`, `, for ${esc(i.for_name)} (inactive)`) : ""}</div></div><div class="amount">${rp(i.amount)}</div>
        <button class="btn sm" data-goto="money" data-seg-to="approve">${T("Cek", "Check")}</button></div>`).join("");
      h += `</div>`;
    }
    const md = state.home.my_duties || [];
    h += `<div class="group-title">${T("Tugasku", "My duties")} ${md.length > 3 ? `<button class="btn link" data-act="my-duties">${T(`Lihat semua (${md.length})`, `See all (${md.length})`)}</button>` : ""}</div>
      <div class="card flat">${md.slice(0, 3).map(myDutyRow).join("") || `<div class="li meta">${T("Belum ada jadwal tugas untukmu.", "You have no duties yet.")}</div>`}</div>`;
    const bd = state.home.birthdays || [];
    h += `<div class="group-title">${T("Ulang tahun 30 hari ke depan", "Birthdays in the next 30 days")} <button class="btn link" data-act="birthdays">${T("Lihat semua", "See all")}</button></div>
      <div class="card flat">${bd.map(bdayRow).join("") || `<div class="li meta">${T("Tidak ada yang berulang tahun.", "No birthdays.")}</div>`}</div>`;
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
    const moreBtn = `<button class="btn sm" data-act="event-more" data-id="${e.id}" aria-label="${T(`Opsi lain untuk ${esc(e.title)}`, `More options for ${esc(e.title)}`)}" title="${T("Opsi lain", "More options")}">⋯</button>`;
    return `<div class="card">
      <div class="pills"><span class="pill accent">${KIND[e.kind]}</span>${cancelled ? '<span class="pill danger wait">' + T("Dibatalkan", "Cancelled") + '</span>' : ""}
        ${e.my_status === "hadir" ? '<span class="pill ok">' + T("Kamu hadir", "You're going") + '</span>' : e.my_status === "tidak" ? '<span class="pill">' + T("Kamu tidak hadir", "You're not going") + '</span>' : (!cancelled && !past ? '<span class="pill warn">' + T("Belum konfirmasi", "Not confirmed") + '</span>' : "")}</div>
      <div class="title ${cancelled ? "strike" : ""}">${esc(e.title)}</div>
      <div class="meta">${fmt(e.starts_at)}${where(e)}</div>
      ${e.description ? `<div class="meta pre" style="margin-top:6px">${esc(e.description)}</div>` : ""}
      ${lead() ? `<button class="btn link" style="padding-left:0;margin-top:4px;white-space:normal;text-align:left;height:auto;line-height:1.4;display:block;width:100%;border-radius:6px" data-act="toggle-att" data-id="${e.id}">${T(`${c.hadir} hadir · ${c.tidak} tidak · ${c.belum} belum`, `${c.hadir} going · ${c.tidak} not going · ${c.belum} no reply`)}${c.belum && !open ? ` (${e.belum.slice(0, 3).map(esc).join(", ")}${c.belum > 3 ? ` +${c.belum - 3}` : ""})` : ""} ${open ? "▴" : "▾"}</button>${avStack(e.hadir)}
        ${open ? `<div class="names"><b>${T("Hadir:", "Going:")}</b> ${e.hadir.map(esc).join(", ") || "-"}<br>
          <b>${T("Tidak:", "Not going:")}</b> ${e.tidak.map((t) => esc(t.name) + (t.reason ? ` (${esc(t.reason)})` : "")).join(", ") || "-"}<br>
          <b>${T("Belum:", "No reply:")}</b> ${e.belum.map(esc).join(", ") || "-"}</div>` : ""}`
        : `<div class="meta" style="margin-top:6px">${T(`${c.hadir} orang sudah konfirmasi hadir`, `${c.hadir} confirmed going`)}</div>`}
      <div class="actions">${!cancelled && !past ? `
        <button class="btn sm ${e.my_status === "hadir" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="hadir" data-fx="stamp">${T("✅ Hadir", "✅ Going")}</button>
        <button class="btn sm ${e.my_status === "tidak" ? "on" : ""}" data-act="rsvp" data-id="${e.id}" data-status="tidak" data-ask="1" data-fx="shake">${T("Tidak bisa", "Can't make it")}</button>
        ${e.my_status === "hadir" && link ? `<button class="btn primary sm" data-act="absen" data-url="${esc(link)}">${T("📝 Absen myJPCC", "📝 myJPCC check-in")}</button>` : ""}
        ${joinBtn(e)}` : ""}
        ${lead() || (link && !cancelled) ? moreBtn : ""}</div>
    </div>`;
  }
  /** Opsi sekunder kartu acara (salin link, aksi DL/CT) dikumpulkan di tombol ⋯ supaya kartu tetap sederhana. */
  function eventMoreSheet(e) {
    const cancelled = e.status === "cancelled", past = isPast(e), link = absenUrl(e), c = e.count;
    const it = (act, label, extra = "", cls = "") => `<button class="mi ${cls}" data-close data-act="${act}" data-id="${e.id}" ${extra}>${label}</button>`;
    let h = `<div class="menu-list">`;
    if (link && !cancelled) h += `<button class="mi" data-close data-act="copy" data-text="${esc(link)}">${T("📋 Salin link absen myJPCC", "📋 Copy myJPCC check-in link")}</button>`;
    if (lead()) {
      if (link && !cancelled) h += `<hr>`;
      if (!cancelled) h += it("edit-event", T("✏️ Edit acara", "✏️ Edit event")) + it("new-duty", T("＋ Jadwal tugas", "＋ Duty"), `data-event="${e.id}"`);
      if (!cancelled && !past && c.belum) h += it("nudge-event", T(`🔔 Ingatkan ${c.belum} yang belum`, `🔔 Remind ${c.belum} who haven't replied`), `data-n="${c.belum}"`);
      if (!cancelled && !past) h += it("cancel-event", T("Batalkan acara", "Cancel event"), "", "danger-text");
      h += it("delete-event", T("Hapus acara", "Delete event"), "", "danger-text");
    }
    openSheet(e.title, h + `</div>`);
  }
  /** Rencana dari Google Sheet (hanya tampilan). people = tab Jadwal: baris yang punya petugas; tanpa itu = tab Acara: semua tanggal. */
  const SHEET_KIND = { offline: ["DATE offline", "accent"], online: ["DATE online", "ok"], hangout: ["Hangout", "warn"], libur: [T("Libur", "Off"), "danger"] };
  function planHtml(d, people) {
    if (d.plan_error) return `<div class="group-title">${T("Rencana dari Google Sheet", "Plan from Google Sheet")}</div><div class="card empty">${T("Google Sheet tidak bisa dibaca. Cek link di Pengaturan acara.", "Can't read the Google Sheet. Check the link in Event settings.")}</div>`;
    const rows = (d.plan || []).filter((r) => !people || (lead() ? r.firman.length + r.makan.length : r.mine.length));
    if (!rows.length) return "";
    let h = `<div class="group-title">${T("Rencana dari Google Sheet", "Plan from Google Sheet")} (${rows.length})</div>
      <div class="meta" style="margin:0 2px 8px">${T("Otomatis mengikuti sheet. Konfirmasi hadir dan tugas dibuka setelah acaranya dibuat.", "Follows the sheet automatically. Attendance and duties open once the event is created.")}</div>`, last = "";
    for (const r of rows) {
      const m = r.date.slice(0, 7), [name, tone] = SHEET_KIND[r.kind] || [r.raw || T("Belum diisi", "Not filled in"), ""];
      if (m !== last) h += `${last ? "</div>" : ""}<div class="group-title">${BULAN[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</div><div class="card flat">`;
      last = m;
      const who = lead() ? [["Firman / Sharing", r.firman], ["Konsumsi", r.makan]].filter((x) => x[1].length).map(([k, v]) => `${esc(dutyName(k))}: <b>${v.map(esc).join(", ")}</b>`) : r.mine.map((k) => `<b>${esc(dutyName(k))}</b>`);
      h += `<div class="li row between"><div class="grow"><b>${fmt(r.date + "T12:00:00+07:00", false)}</b>${people ? who.map((w) => `<div class="meta">${w}</div>`).join("") : ""}</div><span class="pill ${tone}">${esc(name)}</span></div>`;
    }
    return h + "</div>";
  }
  RENDER.events = () => {
    const evs = state.events.events;
    const upcoming = evs.filter((e) => !isPast(e));
    const past = evs.filter(isPast).reverse();
    let h = `<div class="group-title">${T("Akan datang", "Upcoming")}</div>`;
    h += upcoming.length ? upcoming.map(eventCard).join("") : `<div class="card empty">${T("Belum ada acara terjadwal.", "No events scheduled.")}${lead() ? T(" Buat lewat tombol + di kanan bawah.", " Create one with the + button at the bottom right.") : ""}</div>`;
    h += planHtml(state.events, false);
    if (past.length) {
      h += `<div class="group-title">${T("30 hari terakhir", "Last 30 days")} <button class="btn link" data-act="toggle-past">${state.showPast ? T("Sembunyikan", "Hide") : T("Tampilkan", "Show")}</button></div>`;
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
    openSheet(ev ? T("Edit acara", "Edit event") : T("Buat acara", "Create event"), `
      <div class="chips" id="e-kind" style="margin-bottom:18px">${EVENT_KINDS.map((x) =>
        `<button class="chip" data-k="${x.k}" aria-pressed="${x.k === kind}">${x.label}</button>`).join("")}</div>
      <label class="field"><span>${T("Judul", "Title")}</span><input type="text" id="e-title" maxlength="120" value="${esc(ev ? ev.title : defTitle(kind))}" placeholder="${T("mis. Natal bersama", "e.g. Christmas together")}"/></label>
      <div class="two"><label class="field"><span>${T("Tanggal", "Date")}</span><input type="date" id="e-date" value="${p.date}"/></label>
        <label class="field"><span>${T("Jam (WIB)", "Time (WIB)")}</span><input type="time" id="e-time" value="${p.time}"/></label></div>
      <label class="field" id="f-loc"><span id="l-loc">${T("Lokasi", "Location")}</span><input type="text" id="e-loc" maxlength="200" value="${esc(ev ? ev.location || "" : "")}"/></label>
      <label class="field" id="f-url"><span>${T("Link online", "Online link")}</span><input type="url" id="e-url" maxlength="500" value="${esc(ev ? ev.online_url || "" : "")}"/></label>
      <label class="field"><span>${T("Keterangan (opsional)", "Description (optional)")}</span><textarea id="e-desc" maxlength="1000" style="min-height:60px">${esc(ev ? ev.description || "" : "")}</textarea></label>
      <label class="field"><span>${T(`Link absen myJPCC ${CFG.myjpccUrl ? "(kosongkan = link default)" : ""}`, `myJPCC check-in link ${CFG.myjpccUrl ? "(empty = default link)" : ""}`)}</span><input type="url" id="e-absen" maxlength="500" placeholder="https://…" value="${esc(ev ? ev.absen_url || "" : "")}"/></label>
      <div class="card" id="e-moved" style="box-shadow:none;background:var(--warnbg);color:var(--warnfg)" role="status" hidden>${T("Tanggal atau jamnya berubah. Semua anggota dikabari, jawaban hadir yang lama dikosongkan, dan petugas diminta konfirmasi ulang.", "The date or time has changed. Everyone is told, earlier replies are cleared, and people on duty are asked to confirm again.")}</div>
      <label class="check"><input type="checkbox" id="e-bc" ${ev ? "" : "checked"}/><span>${ev ? T("Kabari ulang semua anggota soal perubahan ini", "Tell everyone about this change") : T("Kirim undangan ke semua anggota sekarang", "Send the invitation to everyone now")}</span></label>
      <button class="btn primary block" id="e-save">${ev ? T("Simpan perubahan", "Save changes") : T("Buat acara", "Create event")}</button>`, (el) => {
      const sync = () => {
        $("#f-loc", el).hidden = kind === "date_online";
        $("#f-url", el).hidden = kind !== "date_online";
        $("#l-loc", el).textContent = kind === "date" ? T(`Lokasi (kosong = ${c.default_location || "lokasi default"})`, `Location (empty = ${c.default_location || "default location"})`) : kind === "hangout" ? T("Lokasi (wajib)", "Location (required)") : T("Lokasi (opsional)", "Location (optional)");
        $("#e-loc", el).placeholder = kind === "date" ? (c.default_location || "") : "";
        $("#e-url", el).placeholder = c.discord_url || "https://…";
      };
      sync();
      const isMoved = () => ev && ev.status !== "cancelled" && ($("#e-date", el).value !== p.date || $("#e-time", el).value !== p.time);
      if (ev) ["e-date", "e-time"].forEach((k) => $("#" + k, el).addEventListener("input", () => { const m = isMoved(); $("#e-moved", el).hidden = !m; $("#e-bc", el).closest(".check").hidden = !!m; }));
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
        if (!date || !time) throw new Error(T("Tanggal dan jam wajib diisi.", "Date and time are required."));
        if (!$("#e-title", el).value.trim()) throw new Error(T("Judul acara wajib diisi.", "The event needs a title."));
        if (kind === "hangout" && !$("#e-loc", el).value.trim()) throw new Error(T("Lokasi hangout wajib diisi.", "A hangout needs a location."));
        const payload = {
          kind, title: $("#e-title", el).value, starts_at: `${date}T${time}:00+07:00`,
          location: kind === "date_online" ? "" : $("#e-loc", el).value, online_url: kind === "date_online" ? $("#e-url", el).value : "",
          description: $("#e-desc", el).value, absen_url: $("#e-absen", el).value, broadcast: $("#e-bc", el).checked,
        };
        if ((!ev || isMoved()) && new Date(payload.starts_at) < new Date()) throw new Error(T("Tanggal dan jamnya sudah lewat. Cek lagi tanggalnya.", "That date and time have passed. Check the date."));
        const send = (more) => api(ev ? "events.update" : "events.create", { ...payload, ...(ev ? { id: ev.id } : {}), ...more });
        let r;
        try { r = await send(); } catch (e) {
          if (e.status !== 409) throw e;
          if (!(await confirmBox(T(`${e.message}. Tetap simpan acara ini?`, `${e.message}. Save this one anyway?`)))) return;
          r = await send({ allow_same_day: true });
        }
        hapticN("success"); closeSheet();
        toast(r.moved ? T(`Tersimpan · ${r.sent} orang dikabari dan diminta menjawab ulang`, `Saved · ${r.sent} people told and asked to reply again`) : r.sent ? T(`Tersimpan · undangan terkirim ke ${r.sent} orang`, `Saved · invitation sent to ${r.sent}`) : T("Tersimpan", "Saved"));
        state.duties = null; await reloadAll("events", "home");
      });
    });
  }

  function settingsSheet() {
    const c = conf();
    openSheet(T("Pengaturan acara", "Event settings"), `
      <div class="meta" style="margin-bottom:12px">${T("Setiap Minggu 08.00 DL &amp; CT diingatkan mengonfirmasi acara hari itu, lalu diingatkan jam 08.00 dan 18.00 setiap hari sampai ada yang konfirmasi atau menandai libur.", "Every Sunday at 08.00, DL &amp; CT are asked to confirm the week's event, then reminded at 08.00 and 18.00 daily until someone confirms it or marks the week off.")}</div>
      <label class="field"><span>${T("Hari acara mingguan", "Weekly event day")}</span><select id="s-day">${HARI.map((h, i) => `<option value="${i}" ${i === c.weekly_day ? "selected" : ""}>${h}</option>`).join("")}</select></label>
      <div class="two"><label class="field"><span>${T("Jam DATE offline &amp; hangout (WIB)", "DATE offline &amp; hangout time (WIB)")}</span><input type="time" id="s-time" value="${esc(c.weekly_time || "19:00")}"/></label>
        <label class="field"><span>${T("Jam DATE online (WIB)", "DATE online time (WIB)")}</span><input type="time" id="s-otime" value="${esc(c.online_time || "19:30")}"/></label></div>
      <label class="field"><span>${T("Link Google Sheet jadwal (opsional)", "Schedule Google Sheet link (optional)")}</span><input type="url" id="s-sheet" maxlength="500" placeholder="https://docs.google.com/spreadsheets/d/…" value="${esc(c.schedule_sheet_url || "")}"/></label>
      <div class="meta" style="margin:-6px 0 12px">${T(`Dibagikan sebagai "siapa pun dengan link bisa melihat". Isinya jadi saran jenis acara + yang bertugas di pengingat DL/CT.`, `Share it as "anyone with the link can view". It supplies the event type and duty suggestions in DL/CT reminders.`)}</div>
      <label class="field"><span>${T("Lokasi default DATE offline", "Default DATE offline location")}</span><input type="text" id="s-loc" maxlength="200" value="${esc(c.default_location || "")}"/></label>
      <label class="field"><span>${T("Link default DATE online", "Default DATE online link")}</span><input type="url" id="s-url" maxlength="500" value="${esc(c.discord_url || "")}"/></label>
      <label class="field"><span>${T("Link absen myJPCC default", "Default myJPCC check-in link")}</span><input type="url" id="s-absen" maxlength="500" placeholder="https://…" value="${esc(c.myjpcc_url || "")}"/></label>
      <button class="btn primary block" id="s-save">${T("Simpan", "Save")}</button>`, (el) => {
      $("#s-save", el).onclick = () => act(async () => {
        await api("settings.update", {
          weekly_day: Number($("#s-day", el).value), weekly_time: $("#s-time", el).value, online_time: $("#s-otime", el).value, schedule_sheet_url: $("#s-sheet", el).value,
          default_location: $("#s-loc", el).value, discord_url: $("#s-url", el).value, myjpcc_url: $("#s-absen", el).value,
        });
        hapticN("success"); closeSheet(); toast(T("Pengaturan disimpan", "Settings saved")); await reloadAll("home");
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
      <div class="pills"><span class="pill accent">${T("Tugas", "Duty")}</span>${dutyPill(d.status)}</div>
      <div class="title">${esc(dutyName(d.role))}</div>
      <div class="meta">${esc(ev.title)} · ${fmt(ev.starts_at)}</div>
      ${partners.length ? `<div class="meta">${T(`Bareng ${esc(partners.join(", "))}`, `With ${esc(partners.join(", "))}`)}</div>` : ""}
      ${d.notes ? `<div class="meta pre" style="margin-top:6px">${esc(d.notes)}</div>` : ""}
      ${swapMine(d) ? `<div class="pills" style="margin-top:6px"><span class="pill warn wait">${T(`🔄 Menunggu ${esc(swapMine(d).to_name)} menggantikan kamu`, `🔄 Waiting for ${esc(swapMine(d).to_name)} to take over`)}</span></div>` : ""}
      <div class="actions">
        ${d.status !== "confirmed" ? `<button class="btn primary sm" data-act="duty-yes" data-id="${d.id}" data-fx="stamp">${T("👍 Siap", "👍 I'm in")}</button>` : ""}
        ${d.status !== "declined" ? `<button class="btn sm" data-act="duty-no" data-id="${d.id}" data-fx="shake">${T("Tidak bisa", "Can't make it")}</button>` : ""}
        <button class="btn sm" data-act="chat" data-id="${d.id}">${T("💬 Chat tugas", "💬 Duty chat")}${d.message_count ? ` (${d.message_count})` : ""}</button>
        ${swapMine(d) ? `<button class="btn sm" data-act="swap-cancel" data-id="${swapMine(d).id}">${T("Batalkan permintaan", "Cancel request")}</button>` : `<button class="btn sm" data-act="swap" data-id="${d.id}">${T("🔄 Cari pengganti", "🔄 Find a replacement")}</button>`}
      </div></div>`;
  }
  function dutyLeadRow(d) {
    return `<div class="li">
      <div class="row between"><div class="grow"><div class="title">${esc(dutyName(d.role))}</div>
        ${d.notes ? `<div class="meta pre">${esc(d.notes)}</div>` : ""}</div>
        <button class="btn sm" data-act="chat" data-id="${d.id}">💬${d.message_count ? " " + d.message_count : ""}</button></div>
      ${(d.swaps || []).map((w) => `<div class="pills" style="margin-top:6px"><span class="pill warn wait">${T(`🔄 Menunggu ${esc(w.to_name)} menggantikan ${esc(w.from_name)}`, `🔄 Waiting for ${esc(w.to_name)} to replace ${esc(w.from_name)}`)}</span>
        <button class="btn link" data-act="swap-cancel" data-id="${w.id}">${T("Batalkan", "Cancel")}</button></div>`).join("")}
      <div class="pills" style="margin-top:6px">${d.assignees.map((a) =>
        `<span class="pill ${a.status === "confirmed" ? "ok" : a.status === "declined" ? "danger" : "warn"}" title="${esc(a.reason || "")}">${av(a.name, "xs")}${esc(a.name)}${a.status === "declined" ? " ✕" : a.status === "confirmed" ? " ✓" : " ?"}</span>`).join("")}</div>
      <div class="row" style="gap:4px 10px;flex-wrap:wrap;margin-top:4px"><button class="btn link" data-act="edit-duty" data-id="${d.id}">${T("Ubah", "Edit")}</button>
        <button class="btn link danger-text" data-act="delete-duty" data-id="${d.id}">${T("Hapus", "Delete")}</button>
        <button class="btn link" data-act="swap" data-id="${d.id}">${T("Cari pengganti", "Find a replacement")}</button>
        ${d.assignees.some((a) => a.me) ? `<button class="btn link" data-act="${d.assignees.find((a) => a.me).status === "confirmed" ? "duty-no" : "duty-yes"}" data-id="${d.id}">${d.assignees.find((a) => a.me).status === "confirmed" ? T("Saya tidak bisa", "I can't make it") : T("Saya siap", "I'm in")}</button>` : ""}</div>
    </div>`;
  }
  RENDER.duties = () => {
    const { events, duties } = state.duties;
    const upcoming = events.filter((e) => !isPast(e) && e.status !== "cancelled");
    const past = events.filter((e) => isPast(e)).reverse();
    let h = asks().length ? `<div class="group-title">${T("Permintaan menggantikan tugas", "Requests to take over a duty")}</div>` + asks().map(askCard).join("") : "";
    if (lead()) {
      h += `<div class="meta" style="margin:2px 2px 8px">${T("Semua jadwal tugas. Anggota hanya melihat tugas miliknya.", "All duties. Members only see their own.")}</div>`;
      if (!upcoming.length) h += `<div class="card empty">${T("Belum ada acara mendatang. Buat acara dulu di tab Acara.", "No upcoming events. Create one first with the + button.")}</div>`;
      h += upcoming.map((e) => {
        const ds = duties.filter((d) => d.event_id === e.id);
        const open = ds.reduce((a, d) => a + d.assignees.filter((x) => x.status !== "confirmed").length, 0);
        return `<div class="group-title"><span>${esc(e.title)} · ${fmt(e.starts_at, false)}</span>${open ? `<span class="pill warn">${T(`${open} belum siap`, `${open} not ready`)}</span>` : ds.length ? `<span class="pill ok">${T("Lengkap", "All set")}</span>` : ""}</div>
          <div class="card flat">${ds.map(dutyLeadRow).join("") || `<div class="li meta">${T("Belum ada tugas.", "No duties yet.")}</div>`}
          <div class="li"><button class="btn sm" data-act="new-duty" data-event="${e.id}">${T("+ Tambah tugas", "+ Add duty")}</button></div></div>`;
      }).join("");
    } else {
      const mine = duties.map((d) => ({ d, e: events.find((x) => x.id === d.event_id) })).filter((x) => x.e);
      const up = mine.filter((x) => !isPast(x.e)).sort((a, b) => a.e.starts_at.localeCompare(b.e.starts_at));
      const done = mine.filter((x) => isPast(x.e));
      h += `<div class="group-title">${T("Tugasku", "My duties")}</div>`;
      h += up.length ? up.map((x) => dutyMineCard({ ...x.d, status: (x.d.assignees.find((a) => a.me) || {}).status }, x.e)).join("")
        : `<div class="card empty">${T("Belum ada jadwal tugas untukmu.", "You have no duties yet.")}</div>`;
      if (done.length) h += `<div class="group-title">${T("Sudah lewat", "Past")}</div>` + done.map((x) => `<div class="card"><div class="title">${esc(dutyName(x.d.role))}</div><div class="meta">${esc(x.e.title)} · ${fmt(x.e.starts_at)}</div></div>`).join("");
    }
    h += planHtml(state.duties, true);
    if (lead() && past.length) h += `<div class="meta" style="text-align:center;margin-top:8px">${T(`${past.length} acara 14 hari terakhir disembunyikan.`, `${past.length} events from the last 14 days are hidden.`)}</div>`;
    return h;
  };

  /** Cari pengganti: tampilkan SEMUA anggota aktif yang belum bertugas; hanya yang dipilih yang dikirimi permintaan. */
  async function swapSheet(dutyId) {
    const o = await api("duties.swap_options", { duty_id: dutyId });
    if (!state.duties || !state.duties.duties.some((d) => d.id === dutyId)) await load.duties(); // dibuka dari Beranda: tab Tugas belum tentu sudah dimuat
    const duty = state.duties.duties.find((d) => d.id === dutyId);
    const ev = state.duties.events.find((e) => e.id === duty.event_id);
    const mine = o.assignees.find((a) => a.me);
    const defFrom = mine ? mine.id : o.assignees.length === 1 ? o.assignees[0].id : "";
    const pickFrom = lead() && o.assignees.length > 1;
    openSheet(T("Cari pengganti", "Find a replacement"), `
      <div class="meta" style="margin-bottom:10px"><b>${esc(dutyName(duty.role))}</b> · ${esc(ev.title)} · ${fmt(ev.starts_at)}</div>
      ${pickFrom ? `<label class="field"><span>${T("Siapa yang digantikan?", "Who is being replaced?")}</span><select id="sw-from">${defFrom ? "" : '<option value="">' + T("Pilih…", "Choose…") + '</option>'}${o.assignees.map((a) =>
        `<option value="${a.id}" ${a.id === defFrom ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : ""}
      <div class="field"><span>${T("Pilih pengganti (yang sudah kamu mintai tolong)", "Choose a replacement (someone you've already asked)")}</span></div>
      <div id="sw-list">${o.candidates.map((c) => `<label class="member-pick"><input type="radio" name="sw-to" value="${c.id}"/><span class="row">${av(c.name, "sm")}${esc(c.name)}</span></label>`).join("")
        || `<div class="meta">${T("Tidak ada anggota lain yang bisa dipilih.", "No other members available.")}</div>`}</div>
      <div class="meta" style="margin:10px 0">${T(`Hanya orang yang kamu pilih yang dikirimi permintaan lewat bot. Tugasnya baru pindah setelah dia menekan "Saya ambil".`, `Only the person you choose gets a request from the bot. The duty moves once they tap "Saya ambil" (I'll take it).`)}</div>
      <button class="btn primary block" id="sw-go" disabled>${T("Kirim permintaan", "Send request")}</button>`, (el) => {
      const go = $("#sw-go", el);
      el.addEventListener("change", () => { go.disabled = !$('input[name="sw-to"]:checked', el); });
      go.onclick = () => act(async () => {
        const to = $('input[name="sw-to"]:checked', el);
        const from = pickFrom ? $("#sw-from", el).value : defFrom;
        if (!to) throw new Error(T("Pilih satu orang pengganti.", "Choose one replacement."));
        if (!from) throw new Error(T("Pilih siapa yang digantikan.", "Choose who is being replaced."));
        const r = await api("duties.swap_request", { duty_id: dutyId, to_member_id: to.value, from_member_id: from });
        hapticN("success"); closeSheet(); toast(T(`Permintaan terkirim ke ${r.to}`, `Request sent to ${r.to}`)); await reloadAll("duties", "home");
      });
    });
  }

  const BULAN = T("Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember", "January February March April May June July August September October November December").split(" ");
  const bdayRow = (b) => `<div class="li row between">${av(b.me ? me().name : b.name)}<div class="grow"><b>${esc(b.name)}</b>${b.me ? ` <span class="pill accent">${T("Kamu", "You")}</span>` : ""}<div class="meta">${b.day} ${BULAN[b.month - 1]}</div></div>${
    b.in_days === 0 ? `<span class="pill ok">${T("Hari ini 🎉", "Today 🎉")}</span>` : b.in_days === 1 ? `<span class="pill warn">${T("Besok", "Tomorrow")}</span>` : `<span class="meta">${b.in_days} ${T("hari lagi", "days left")}</span>`}</div>`;
  /** Daftar ulang tahun lengkap, mulai dari yang terdekat. */
  async function birthdaySheet() {
    const { items } = await api("birthdays.list");
    let h = "", last = 0;
    for (const b of items) {
      if (b.month !== last) h += `${last ? "</div>" : ""}<div class="group-title">${BULAN[b.month - 1]}</div><div class="card flat">`;
      last = b.month; h += bdayRow(b);
    }
    openSheet(T("Ulang tahun", "Birthdays"), items.length ? h + "</div>" : `<div class="card empty">${T("Belum ada data ulang tahun.", "No birthdays yet.")}</div>`);
  }
  /** DL/CT: siapa yang hadir, tidak bisa, dan belum menjawab. Kelompok yang diketuk tampil paling atas. */
  const ATT = { belum: T("Belum menjawab", "No reply"), hadir: T("Hadir", "Going"), tidak: T("Tidak bisa", "Can't make it") };
  function attendanceSheet(id, first) {
    const e = state.home.lead.attendance.find((x) => x.id === id);
    openSheet(e.title, `<div class="meta">${fmt(e.starts_at)}</div>` + [first, ...Object.keys(ATT).filter((k) => k !== first)].map((k) =>
      `<div class="group-title">${ATT[k]} (${e[k].length})</div><div class="card flat">${e[k].map((p) => `<div class="li row">${av(p.name)}<div class="grow"><b>${esc(p.name)}</b>${p.reason ? `<div class="meta">${esc(p.reason)}</div>` : ""}</div></div>`).join("") || `<div class="li meta">${T("Tidak ada", "None")}</div>`}</div>`).join(""));
  }

  function faqSheet() {
    const Q = [
      [T("Tombol Absen myJPCC cuma membuka myjpcc.org, bukan aplikasinya", "The myJPCC check-in button opens myjpcc.org instead of the app"), T(`Nyalakan <b>In-App Browser</b> di pengaturan Telegram, lalu ketuk tombol Absen lagi: link akan langsung membuka aplikasi myJPCC. Kalau tetap tidak, ketuk <b>📋 Salin link</b>, tempel di WhatsApp atau browser, lalu buka dari sana.`, `Turn on <b>In-App Browser</b> in Telegram's settings, then tap the check-in button again: the link will open the myJPCC app. If it still doesn't, tap <b>📋 Copy link</b>, paste it into WhatsApp or a browser, and open it from there.`)],
      [T("Bagaimana cara absen?", "How do I check in?"), T(`Di tab Acara, tekan <b>✅ Hadir</b> dulu. Setelah itu muncul tombol <b>📝 Absen myJPCC</b> yang membuka halaman absen acara itu di aplikasi myJPCC.`, `In the Events tab, tap <b>✅ Going</b> first. A <b>📝 myJPCC check-in</b> button then appears and opens that event's check-in page in the myJPCC app.`)],
      [T("Saya mau ubah kehadiran", "I want to change my attendance"), T(`Tekan lagi <b>✅ Hadir</b> atau <b>Tidak bisa</b> di kartu acara. Bisa diubah kapan saja sebelum acara.`, `Tap <b>✅ Going</b> or <b>Can't make it</b> again on the event card. You can change it any time before the event.`)],
      [T("Saya tidak bisa bertugas", "I can't do my duty"), T(`Buka tab Jadwal → <b>🔄 Cari pengganti</b> → pilih orang yang sudah kamu mintai tolong. Dia dapat pesan di bot dan tugasnya pindah setelah dia menekan <b>Saya ambil</b>. Kalau cuma mau memberi tahu DL/CT, tekan <b>Tidak bisa</b>.`, `Open the Duties tab → <b>🔄 Find a replacement</b> → choose someone you've already asked. They get a bot message, and the duty moves once they tap <b>Saya ambil</b> (I'll take it). To only let DL/CT know, tap <b>Can't make it</b>.`)],
      [T("Bot tidak mengirim pesan ke saya", "The bot isn't messaging me"), T(`Buka bot DATE-ssistant di Telegram dan tekan <b>Start</b>, lalu di menu ⋯ pastikan <b>Pengingat</b> menyala dan notifikasi bot sudah aktif. Cek juga chat bot tidak di-mute.`, `Open the DATE-ssistant bot in Telegram and tap <b>Start</b>, then check in the ⋯ menu that <b>Reminders</b> and bot notifications are on. Also check that the bot chat isn't muted.`)],
      [T("Bisa lewat chat bot saja?", "Can I just use the bot chat?"), T(`Bisa. Di chat bot ketik <b>/</b> untuk melihat daftar command, misalnya /hadir, /jadwal, /bayar, /klaim, dan /tagihan. Ketik /bantuan untuk caranya.`, `Yes. Type <b>/</b> in the bot chat to see the commands, such as /hadir (attendance), /jadwal (duties), /bayar (pay), /klaim (claim) and /tagihan (bill). Type /bantuan for help. Bot messages are in Indonesian.`)],
      [T("Kapan saya dapat pengingat?", "When do I get reminders?"), T("Jam 08.00, 12.00 dan 18.00 WIB, tetapi hanya kalau ada yang perlu kamu tindak lanjuti (konfirmasi hadir, tugas, outstanding). Pengingat tagihan hanya tanggal 25 dan 1. Klaim kas dan yang masih menunggu keputusanmu diingatkan tiap 08.00.", "At 08.00, 12.00 and 18.00 WIB, but only when something needs you (attendance, duties, outstanding). Bill reminders go out only on the 25th and the 1st. Fund claims and anything awaiting your decision are reminded at 08.00 daily.")],
      [T("Nama saya tidak dikenali di jadwal", "The schedule doesn't recognise my name"), T("Nama di Google Sheet dicocokkan dengan nama Telegram-mu. Kalau salah atau tidak cocok, kabari DL/CT supaya alias namanya ditambahkan.", "Names in the Google Sheet are matched to your Telegram name. If yours is wrong or unmatched, tell DL/CT so they can add an alias.")],
      [T("Resolusi tahunan itu apa?", "What are yearly resolutions?"), T("Fitur tambahan di menu ⋯. Tulis resolusimu, lihat inspirasi teman-teman tanpa nama, lalu tetapkan.", "An extra feature in the ⋯ menu. Write your own, browse friends' anonymous ones for inspiration, then finalise.")],
    ];
    openSheet(T("FAQ & bantuan", "FAQ & help"), `<div class="faq">${Q.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join("")}</div>`);
  }

  async function dutySheet(duty, eventId) {
    if (!state.members) await load.members();
    if (!state.duties) await load.duties();
    const events = state.duties.events.filter((e) => !isPast(e) && e.status !== "cancelled");
    const chosen = new Set(duty ? duty.assignees.map((a) => a.member_id) : []);
    const evId = duty ? duty.event_id : eventId || (events[0] && events[0].id);
    if (!evId) return toast(T("Buat acara dulu di tab Acara.", "Create an event first."));
    const role = duty ? duty.role : "Konsumsi";
    openSheet(duty ? T("Ubah jadwal tugas", "Edit duty") : T("Jadwal tugas baru", "New duty"), `
      <label class="field">${T(`<span>Acara</span>`, `<span>Event</span>`)}<select id="d-event" ${duty ? "disabled" : ""}>${(duty ? state.duties.events : events).map((e) =>
        `<option value="${e.id}" ${e.id === evId ? "selected" : ""}>${esc(e.title)} · ${fmt(e.starts_at, false)}</option>`).join("")}</select></label>
      <label class="field"><span>${T("Tugas", "Duty")}</span><div class="chips" id="d-presets" style="margin-bottom:12px">${DUTY_PRESETS.map((p) =>
        `<button class="chip" data-preset="${esc(p)}" aria-pressed="${p === role}">${esc(dutyName(p))}</button>`).join("")}</div>
        <input type="text" id="d-role" maxlength="60" value="${esc(dutyName(role))}"/></label>
      <label class="field"><span>${T("Catatan untuk yang bertugas (opsional)", "Note for those on duty (optional)")}</span><textarea id="d-notes" maxlength="500" style="min-height:60px" placeholder="${T("mis. untuk 15 orang, budget dari kas Rp300.000", "e.g. for 15 people, Rp300.000 from the fund")}">${esc(duty ? duty.notes || "" : "")}</textarea></label>
      <div class="group-title" style="margin-top:4px">${T("Yang bertugas", "On duty")} <span class="meta" id="d-count"></span></div>
      <div id="d-members">${state.members.filter((m) => !m.status || m.status === "active").map((m) => `<label class="member-pick"><input type="checkbox" value="${m.id}" ${chosen.has(m.id) ? "checked" : ""}/><span class="row">${av(m.name, "sm")}${esc(m.name)} <span class="meta">${m.role ? esc(ROLE[m.role].replace(/ \(.+\)/, "")) : ""}</span></span></label>`).join("")}</div>
      <label class="check"><input type="checkbox" id="d-notify" checked/><span>${T("Kabari yang bertugas lewat bot (minta konfirmasi)", "Tell them through the bot (asks them to confirm)")}</span></label>
      <button class="btn primary block" id="d-save">${duty ? T("Simpan", "Save") : T("Buat jadwal", "Create duty")}</button>`, (el) => {
      const count = () => {
        const n = $$("#d-members input:checked", el).length;
        const hint = /konsumsi/i.test(dutyKey($("#d-role", el).value)) ? T(" · konsumsi biasanya 1 orang", " · snacks usually need 1 person") : "";
        $("#d-count", el).textContent = `${T(`${n} dipilih`, `${n} selected`)}${hint}`;
      };
      count();
      el.addEventListener("change", count);
      $("#d-role", el).addEventListener("input", count);
      $$("[data-preset]", el).forEach((b) => (b.onclick = () => {
        $("#d-role", el).value = dutyName(b.dataset.preset);
        $$("[data-preset]", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
        count();
      }));
      $("#d-save", el).onclick = () => act(async () => {
        const r = await api("duties.save", {
          id: duty && duty.id, event_id: $("#d-event", el).value, role: dutyKey($("#d-role", el).value), notes: $("#d-notes", el).value,
          member_ids: $$("#d-members input:checked", el).map((c) => c.value), notify: $("#d-notify", el).checked,
        });
        hapticN("success"); closeSheet();
        toast(r.sent ? T(`Tersimpan · ${r.sent} orang dikabari`, `Saved · ${r.sent} notified`) : T("Tersimpan", "Saved"));
        await reloadAll("duties", "home");
      });
    });
  }

  async function chatSheet(dutyId) {
    const data = await api("duties.messages", { duty_id: dutyId });
    const isKonsumsi = /konsumsi/i.test(data.duty.role);
    const bubbles = (msgs) => msgs.length ? msgs.map((m) => `<div class="bubble ${m.mine ? "mine" : ""}">
        ${m.mine ? "" : `<div class="who">${av(m.name, "xs")}${esc(m.name)}</div>`}<div class="pre">${esc(m.body)}</div>
        <div class="t">${new Date(m.created_at).toLocaleString(LOC, { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div></div>`).join("")
      : `<div class="meta" style="text-align:center;padding:16px">${isKonsumsi ? T("Tulis kamu bawa apa, supaya partnermu tidak bawa yang sama.", "Say what you're bringing so your partner doesn't bring the same.") : T("Belum ada pesan. Mulai koordinasi di sini.", "No messages yet. Start coordinating here.")}</div>`;
    openSheet(`💬 ${dutyName(data.duty.role)}`, `
      <div class="meta">${esc(data.event.title)} · ${fmt(data.event.starts_at)}</div>
      <div class="pills" style="margin:6px 0 10px">${data.assignees.map((a) => `<span class="pill ${a.status === "confirmed" ? "ok" : a.status === "declined" ? "danger" : "warn"}">${a.me ? T("Kamu", "You") : esc(a.name)}</span>`).join("")}</div>
      <div class="chat" id="chat">${bubbles(data.messages)}</div>
      <div class="chat-input"><input type="text" id="chat-in" maxlength="1000" placeholder="${isKonsumsi ? T("Aku bawa…", "I'm bringing…") : T("Tulis pesan…", "Write a message…")}"/>
        <button class="btn primary" id="chat-send">${T("Kirim", "Send")}</button></div>`, (el) => {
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
  // UANG KAS: klaim, tagihan dari teks (ditahan untuk cek akhir), laporan
  // =====================================================================
  const CLAIM_ST = {
    review: [T("Ditahan, belum dijalankan", "On hold, not sent"), "warn"], submitted: [T("Menunggu dibayar", "Awaiting payment"), "warn"], needs_fix: [T("Perlu diperbaiki", "Needs fixing"), "danger"],
    paid: [T("Sudah ditransfer, cek rekening", "Transferred, check your account"), "accent"], not_received: [T("Belum masuk, dicek ulang", "Not received, being checked"), "danger"], done: [T("Selesai", "Done"), "ok"],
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
    if (c.mine && c.status === "review") a = `<button class="btn primary" data-act="claim-review" data-id="${c.id}">${T("Cek dan jalankan", "Check and send")}</button>`;
    else if (c.mine && c.status === "needs_fix") a = `<button class="btn primary" data-act="claim-edit" data-id="${c.id}">${T("Perbaiki klaim", "Fix claim")}</button>`;
    else if (c.to_confirm) a = `<button class="btn primary" data-act="claim-ok" data-id="${c.id}" data-fx="stamp">${T("Sudah masuk", "Received")}</button><button class="btn" data-act="claim-no" data-id="${c.id}" data-fx="shake">${T("Belum masuk", "Not received")}</button>`;
    if (todoPay) a = `<button class="btn primary" data-act="claim-pay" data-id="${c.id}">${T("Cek dan bayar", "Check and pay")}</button>`;
    return `<div class="card"><div class="row between" style="align-items:flex-start">${c.mine ? "" : av(c.claimant_name)}<div class="grow"><div class="pills">${claimPill(c.status)}</div>
        <div class="title">${c.mine ? "" : esc(c.claimant_name) + ": "}${esc(c.title)}</div>
        ${c.payee_self ? "" : `<div class="meta">${T(`Dibayarkan ke ${esc(c.payee_label)}`, `Paid to ${esc(c.payee_label)}`)}</div>`}
        ${c.status === "needs_fix" && c.reason ? `<div class="meta late">“${esc(c.reason)}”</div>` : ""}</div><div class="amount">${rp(c.amount)}</div></div>
      <div class="actions">${a}<button class="btn link" data-act="claim-img" data-id="${c.id}">${T("Struk", "Receipt")}</button>${c.has_payout ? `<button class="btn link" data-act="claim-img" data-id="${c.id}" data-which="payout">${T("Bukti transfer", "Transfer proof")}</button>` : ""}
        ${c.mine && ["review", "needs_fix", "submitted"].includes(c.status) ? `<button class="btn link danger-text" data-act="claim-cancel" data-id="${c.id}">${T("Batalkan", "Cancel")}</button>` : ""}</div></div>`;
  }
  const draftCard = (d) => `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill warn wait">${d.status === "waiting" ? T("Menunggu persetujuan penerima", "Awaiting the recipient's approval") : T("Ditahan, belum dijalankan", "On hold, not sent")}</span></div>
      <div class="title">${esc(d.title)}</div><div class="meta">${KIND[d.kind]}${d.status === "waiting" ? T(`, menunggu ${esc(d.creditor_name)}`, `, waiting for ${esc(d.creditor_name)}`) : ""}</div>${d.reason && d.status !== "waiting" ? `<div class="meta late">“${esc(d.reason)}”</div>` : ""}</div><div class="amount">${rp(d.total)}</div></div>
    <div class="actions">${d.status === "waiting" ? `<button class="btn link danger-text" data-act="draft-cancel" data-id="${d.id}">${T("Batalkan", "Cancel")}</button>` : `<button class="btn primary" data-act="draft-review" data-id="${d.id}">${T("Cek dan jalankan", "Check and send")}</button>`}</div></div>`;
  const approvalCard = (d) => `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill accent need">${T("Perlu persetujuanmu", "Needs your approval")}</span></div>
      <div class="title">${esc(d.title)}</div><div class="meta">${T(`Dihitungkan ${esc(d.by)}, ditransfer ke kamu`, `Worked out by ${esc(d.by)}, paid to you`)}</div></div><div class="amount">${rp(d.total)}</div></div>
    <div class="actions"><button class="btn primary" data-act="draft-answer" data-id="${d.id}">${T("Cek dan setujui", "Check and approve")}</button></div></div>`;
  function kasTodoHtml() {
    const t = kasTodo();
    return (t.pay.length ? `<div class="group-title">${T("Klaim perlu kamu bayar", "Claims for you to pay")}</div>` + t.pay.map(claimCard).join("") : "")
      + (t.approvals.length || t.mine.length || t.drafts.length ? `<div class="group-title">${T("Perlu kamu selesaikan", "Needs your action")}</div>` + t.approvals.map(approvalCard).join("") + t.mine.map(claimCard).join("") + t.drafts.map(draftCard).join("") : "");
  }
  function claimsHtml() {
    const k = state.kas, t = new Set([...kasTodo().pay, ...kasTodo().mine].map((c) => c.id)), rest = k.claims.filter((c) => !t.has(c.id));
    return `<button class="btn primary block" style="margin:0 0 18px" data-act="claim-new">${T("Klaim ke kas", "Claim from the fund")}</button>${kasTodoHtml()}
      ${rest.length ? `<div class="group-title">${T("Riwayat klaim", "Claim history")}</div>` + rest.slice(0, 30).map(claimCard).join("") : ""}
      ${k.claims.length || k.drafts.length ? "" : `<div class="card empty">${T("Belum ada klaim. Belanja snack atau kue pakai uangmu dulu, lalu klaim di sini.", "No claims yet. Pay for snacks or a cake first, then claim it here.")}</div>`}`;
  }

  const issuesHtml = (r) => r.issues.length
    ? r.issues.map((i) => `<div class="issue ${i.level}"><b>${i.level === "error" ? T("Harus diperbaiki", "Must be fixed") : T("Perlu dicek", "Please check")}</b>${esc(SV(i.text))}</div>`).join("")
    : `<div class="issue ok"><b>${T("Tidak ada masalah", "No problems")}</b>${T("Tidak ditemukan yang dobel atau salah.", "No duplicates or mistakes found.")}</div>`;
  /** Cek akhir: tidak ada yang terkirim sebelum pengunggah menekan Jalankan. */
  function reviewSheet(title, body, r, runLabel, { run, edit, cancel }) {
    const warn = r.can_run && r.issues.length > 0;
    openSheet(title, `<div class="meta" style="margin-bottom:12px">${T("Masih ditahan. Belum ada yang dikabari.", "Still on hold. Nobody has been notified.")}</div>${issuesHtml(r)}${body}
      ${warn ? `<label class="check"><input type="checkbox" id="rv-ok"/><span>${T("Sudah saya cek, tetap lanjutkan", "I've checked, continue anyway")}</span></label>` : ""}
      <button class="btn primary block" id="rv-run" ${r.can_run && !warn ? "" : "disabled"}>${runLabel}</button>
      <div class="actions"><button class="btn" id="rv-edit">${T("Ubah", "Edit")}</button><button class="btn link danger-text" id="rv-cancel">${T("Batalkan", "Cancel")}</button></div>`, (el) => {
      const ok = $("#rv-ok", el);
      if (ok) ok.onchange = () => { $("#rv-run", el).disabled = !ok.checked; };
      $("#rv-run", el).onclick = () => act(async () => { const m = await run(!!(ok && ok.checked)); hapticN("success"); closeSheet(); toast(m); await reloadAll("bills", "home"); });
      $("#rv-edit", el).onclick = () => edit();
      $("#rv-cancel", el).onclick = async () => {
        if (!(await confirmBox(T("Batalkan dan buang yang ditahan ini?", "Cancel and discard this?")))) return;
        act(async () => { await cancel(); closeSheet(); toast(T("Dibatalkan", "Cancelled")); await reloadAll("bills", "home"); });
      };
    });
  }
  function claimReviewSheet({ claim: c, review: r }) {
    const self = state.kas.holder.me;
    reviewSheet(T("Cek akhir klaim", "Final claim check"), `<div class="card" style="box-shadow:none;background:var(--surface2)"><div class="row between"><b>${esc(c.title)}</b><b>${rp(c.amount)}</b></div>
        ${c.budget ? `<div class="meta">Budget ${rp(c.budget)}</div>` : ""}<div class="meta">${T("Dibayarkan ke", "Paid to")} ${c.payee_self ? esc(state.kas.my_bank || T("rekening belum diisi", "bank account not filled in")) : `${esc(c.payee_label)}${c.bank ? ` (${esc(c.bank)})` : ""}`}</div>
        <button class="btn link" data-act="claim-img" data-id="${c.id}">${T("Lihat struk", "View receipt")}</button></div>`, r, T(`Jalankan klaim ${rp(c.amount)}`, `Send claim ${rp(c.amount)}`), {
      run: async (checked) => { await api("claims.run", { id: c.id, checked }); state.moneySeg = "claims"; return self ? T("Klaim masuk ke daftar bayarmu", "Claim added to your payment list") : T(`Terkirim ke ${state.kas.holder.name}`, `Sent to ${state.kas.holder.name}`); },
      edit: () => claimSheet(c), cancel: () => api("claims.cancel", { id: c.id }),
    });
  }
  function claimSheet(c) {
    const ev = state.kas.events, evs = c && c.event_id && !ev.some((e) => e.id === c.event_id) ? [{ id: c.event_id, title: c.title }, ...ev] : ev;
    let cat = c ? c.category : evs.length ? "snack" : "kue", file = null;
    const LB = { kue: T("Siapa yang ulang tahun?", "Whose birthday is it?"), lain: T("Untuk keperluan apa?", "What was it for?") };
    openSheet(c ? T("Ubah klaim", "Edit claim") : T("Klaim ke kas", "Claim from the fund"), `
      <div class="field"><span class="flabel">${T("Untuk apa?", "What for?")}</span><div class="chips">${[["snack", T("Snack DATE", "DATE snacks")], ["kue", T("Kue ulang tahun", "Birthday cake")], ["lain", T("Lainnya", "Other")]].map(([k, l]) =>
        `<button class="chip" data-cat="${k}" aria-pressed="${k === cat}">${l}</button>`).join("")}</div></div>
      <label class="field" id="cl-ev">${T(`<span>Acara</span>`, `<span>Event</span>`)}<select id="cl-event">${evs.map((e) => `<option value="${e.id}" ${c && c.event_id === e.id ? "selected" : ""}>${esc(e.title)}${e.starts_at ? `, ${fmt(e.starts_at, false)}` : ""}</option>`).join("")}</select></label>
      <label class="field" id="cl-ti"><span id="cl-tl"></span><input type="text" id="cl-title" maxlength="100" value="${c && c.category !== "snack" ? esc(c.title.replace(/^Kue ulang tahun /, "")) : ""}"/></label>
      <label class="field"><span>${T("Total di struk (Rp)", "Receipt total (Rp)")}</span><input type="text" inputmode="numeric" id="cl-amt" value="${c ? Number(c.amount).toLocaleString("id-ID") : ""}" placeholder="0"/></label>
      <label class="field">${T(`<span>Dibayarkan ke</span>`, `<span>Pay to</span>`)}<select id="cl-payee"><option value="self">${T("Rekening saya", "My account")}</option>
        ${(state.kas.payees || []).filter((p) => p.id !== me().id).map((p) => `<option value="${p.id}" ${c && !c.payee_self && c.payee_id === p.id ? "selected" : ""}>${esc(p.name)}${p.has_bank ? "" : T(" (rekening belum diisi)", " (no bank account)")}</option>`).join("")}
        <option value="other" ${c && c.payee_other ? "selected" : ""}>${T("Rekening lain, ketik sendiri", "Another account, type it in")}</option></select></label>
      <div id="cl-other"><div class="two"><label class="field"><span>Bank</span><input type="text" id="cl-bank" maxlength="60" value="${c ? esc(c.payee_bank || "") : ""}"/></label>
        <label class="field"><span>${T("No. rekening", "Account number")}</span><input type="text" inputmode="numeric" id="cl-acc" maxlength="40" value="${c ? esc(c.payee_account || "") : ""}"/></label></div>
        <label class="field"><span>${T("Atas nama", "Account holder")}</span><input type="text" id="cl-hold" maxlength="120" value="${c ? esc(c.payee_name || "") : ""}"/></label></div>
      ${imagePicker(null, c ? T("Foto struk (kosongkan kalau tidak diganti)", "Receipt photo (leave empty to keep the current one)") : T("Foto atau screenshot struk", "Receipt photo or screenshot"))}
      <label class="field" style="margin-top:12px"><span>${T("Catatan (opsional)", "Note (optional)")}</span><input type="text" id="cl-note" maxlength="300" value="${c ? esc(c.note || "") : ""}"/></label>
      <button class="btn primary block" id="cl-go">${T("Cek dulu", "Review")}</button>`, (el) => {
      const draw = () => {
        $$("[data-cat]", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.cat === cat));
        $("#cl-ev", el).hidden = cat !== "snack"; $("#cl-ti", el).hidden = cat === "snack"; $("#cl-tl", el).textContent = LB[cat] || ""; $("#cl-other", el).hidden = $("#cl-payee", el).value !== "other";
      };
      $("#cl-payee", el).onchange = draw;
      draw(); bindPicker(el, (f) => { file = f; }); bindMoney($("#cl-amt", el));
      el.querySelector(".chips").onclick = (e) => { const b = e.target.closest("[data-cat]"); if (b) { cat = b.dataset.cat; draw(); } };
      $("#cl-go", el).onclick = () => act(async () => {
        if (cat === "snack" && !evs.length) throw new Error(T("Belum ada acara yang bisa dipilih. Pakai pilihan Lainnya.", "No events to choose from. Use Other instead."));
        if (!file && !c) throw new Error(T("Lampirkan foto atau screenshot struk.", "Attach a photo or screenshot of the receipt."));
        const fd = new FormData();
        Object.entries({ action: "claims.save", id: c ? c.id : "", category: cat, event_id: $("#cl-event", el).value, title: $("#cl-title", el).value, amount: num($("#cl-amt", el)), payee: $("#cl-payee", el).value, payee_bank: $("#cl-bank", el).value, payee_account: $("#cl-acc", el).value, payee_name: $("#cl-hold", el).value, note: $("#cl-note", el).value })
          .forEach(([k, v]) => fd.append(k, v));
        if (file) { fd.append("file", file); fd.append("hash", file.srcHash || ""); }
        claimReviewSheet(await apiForm(fd)); load.kas().then(rerender).catch(() => {});
      });
    });
  }
  function payClaimSheet(c) {
    openSheet(T("Bayar klaim", "Pay claim"), `<div class="card" style="box-shadow:none;background:var(--surface2)"><div class="meta">${esc(c.claimant_name)}</div><div class="title">${esc(c.title)}</div>
        ${c.budget && c.amount > c.budget ? `<div class="meta late">${T(`${rp(c.amount - c.budget)} di atas budget`, `${rp(c.amount - c.budget)} over budget`)}</div>` : ""}${c.note ? `<div class="meta">“${esc(c.note)}”</div>` : ""}
        <button class="btn link" data-act="claim-img" data-id="${c.id}">${T("Lihat struk", "View receipt")}</button>
        <div class="row between" style="margin-top:8px"><span class="big-number">${rp(c.amount)}</span><button class="btn sm" data-act="copy" data-text="${c.amount}">${T("Salin", "Copy")}</button></div>
        <div class="row between" style="margin-top:10px"><span class="grow">${esc(c.bank || T("Rekening belum diisi", "Bank account not filled in"))}${c.payee_self ? "" : `<br><span class="pill ${c.payee_other ? "warn" : "accent"}">${c.payee_other ? T("Rekening diketik sendiri, cek nomornya", "Typed-in account, check the number") : T("Bukan rekening pengaju", "Not the claimant's account")}</span>`}</span>${c.bank ? `<button class="btn sm" data-act="copy" data-text="${esc(c.bank)}">${T("Salin", "Copy")}</button>` : ""}</div></div>
      ${imagePicker(null, T("Bukti transfer", "Transfer proof"))}
      <button class="btn primary block" id="pc-go" disabled>${T("Setujui dan kirim bukti", "Approve and send proof")}</button>
      ${c.status === "submitted" ? `<label class="field" style="margin-top:20px"><span>${T("Ada yang salah? Tulis alasannya", "Something wrong? Say why")}</span><input type="text" id="pc-why" maxlength="300" placeholder="${T("mis. struk tidak jelas", "e.g. receipt is unclear")}"/></label>
        <button class="btn" id="pc-back">${T(`Kembalikan ke ${c.mine ? "klaimku" : esc(c.claimant_name)}`, `Return to ${c.mine ? "my claims" : esc(c.claimant_name)}`)}</button>` : ""}`, (el) => {
      let file = null;
      bindPicker(el, (f) => { file = f; $("#pc-go", el).disabled = false; });
      $("#pc-go", el).onclick = () => act(async () => {
        const fd = new FormData(); fd.append("action", "claims.pay"); fd.append("id", c.id); fd.append("file", file);
        await apiForm(fd); hapticN("success"); closeSheet(); toast(c.mine ? T("Tercatat di laporan kas", "Added to the fund report") : T(`Bukti terkirim ke ${c.payee_other ? c.claimant_name : c.payee_label}`, `Proof sent to ${c.payee_other ? c.claimant_name : c.payee_label}`)); await reloadAll("bills", "home");
      });
      const back = $("#pc-back", el);
      if (back) back.onclick = () => act(async () => { await api("claims.return", { id: c.id, reason: $("#pc-why", el).value }); closeSheet(); toast(T("Dikembalikan untuk diperbaiki", "Returned for fixing")); await reloadAll("bills", "home"); });
    });
  }
  async function claimImage(id, which) {
    const r = await api("claims.image", { id, which });
    const old = document.querySelector(".img-over"); if (old) old.remove();
    const d = document.createElement("div"); d.className = "img-over"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", T("Gambar", "Image"));
    d.innerHTML = `<button class="btn">${T("Tutup", "Close")}</button><img src="${esc(r.url)}" alt="${which === "payout" ? T("Bukti transfer", "Transfer proof") : T("Struk", "Receipt")}"/>`;
    d.onclick = () => d.remove(); document.body.appendChild(d); d.firstChild.focus();
  }

  // ---------- tagihan dari teks ----------
  const AI_PROMPT = T("Hitung pembagian dari struk atau catatan yang saya kirim. Bagi diskon, service, dan pajak sebanding dengan pesanan tiap orang. Bulatkan ke rupiah penuh, dan pastikan jumlah semua orang sama persis dengan total yang dibayar. Kalau ada pesanan yang tidak jelas milik siapa, tanya dulu. Jawab hanya dengan teks polos tanpa penjelasan, satu orang satu baris, persis seperti format ini:\nNama: nominal (pesanan 1, pesanan 2)\n\nContoh:\nDewi: 85.000 (Bakmi ayam, es teh)\nAndi: 92.500 (Bakmi bakso, jus jeruk)\nTotal: 177.500", "Work out the split from the receipt or notes I send. Share the discount, service charge and tax in proportion to each person's order. Round to whole rupiah and make sure everyone's amounts add up exactly to the total paid. If it is unclear whose an order is, ask first. Reply with plain text only and no explanation, one person per line, exactly in this format:\nName: amount (order 1, order 2)\n\nExample:\nDewi: 85.000 (Chicken noodles, iced tea)\nAndi: 92.500 (Meatball noodles, orange juice)\nTotal: 177.500");
  function bindMoney(i) { i.addEventListener("input", () => { const n = i.value.replace(/\D/g, ""); i.value = n ? Number(n).toLocaleString("id-ID") : ""; }); }
  const num = (i) => Number(i.value.replace(/\D/g, "")) || 0;
  async function splitSheet(d) {
    const members = (state.members || await load.members()).filter((x) => !x.status || x.status === "active");
    let kind = d ? d.kind : "patungan", shot = null;
    const { toText, fromText } = window.DATE_SPLIT;
    const m = me(), today = new Date(Date.now() + 7 * 3600e3), q = Math.floor(today.getUTCMonth() / 3), Q = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Okt–Des"];
    openSheet(d ? T("Ubah tagihan", "Edit bill") : T("Tagihan dari teks", "Bill from text"), `
      ${lead() ? `<div class="chips" id="sp-kind" style="margin-bottom:14px"><button class="chip" data-k="patungan">${T("Patungan", "Split cost")}</button><button class="chip" data-k="kas">${T("Uang kas", "Group fund")}</button></div>` : ""}
      <label class="field"><span>${T("Judul", "Title")}</span><input type="text" id="sp-title" maxlength="120" value="${d ? esc(d.title) : ""}" placeholder="${T("mis. Makan malam Bakmi GM", "e.g. Dinner at Bakmi GM")}"/></label>
      <div id="sp-kas" hidden><div class="two" style="margin-bottom:14px"><input type="text" inputmode="numeric" id="sp-each" placeholder="${T("Iuran per orang", "Dues per person")}" aria-label="${T("Iuran per orang", "Dues per person")}"/><button class="btn" id="sp-fill">${T("Isi semua anggota", "Fill in everyone")}</button></div></div>
      <label class="field"><span>${T("Satu orang satu baris. Tulis pesanannya di dalam kurung.", "One person per line, with their order in brackets.")}</span><textarea id="sp-text" style="min-height:170px" placeholder="${T("Dewi: 85.000 (Bakmi ayam, es teh)&#10;Andi: 92.500 (Bakmi bakso, jus jeruk)&#10;Total: 177.500", "Dewi: 85.000 (Chicken noodles, iced tea)&#10;Andi: 92.500 (Meatball noodles, orange juice)&#10;Total: 177.500")}">${d ? esc(toText(d.rows)) : ""}</textarea></label>
      <div class="actions" id="sp-tools" style="margin:0 0 14px"><button class="btn sm" id="sp-names">${T("Isi nama anggota", "Fill in names")}</button><button class="btn sm" id="sp-ai">${T("Salin perintah untuk AI", "Copy AI prompt")}</button></div>
      <div class="two"><label class="field"><span>${T("Total seharusnya (Rp)", "Expected total (Rp)")}</span><input type="text" inputmode="numeric" id="sp-total" value="${d && d.total ? Number(d.total).toLocaleString("id-ID") : ""}"/></label>
        <label class="field"><span>${T("Transfer sebelum", "Transfer by")}</span><input type="date" id="sp-due" value="${d ? d.due_date || "" : ""}"/></label></div>
      <label class="field" id="sp-crw">${T(`<span>Transfer ke</span>`, `<span>Transfer to</span>`)}<select id="sp-cr">${members.map((x) => `<option value="${x.id}" ${x.id === (d ? d.creditor_id : m.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      ${imagePicker(null, T("Struk atau screenshot hitungan (opsional)", "Receipt or screenshot of the split (optional)"))}
      <button class="btn primary block" id="sp-go" style="margin-top:12px">${T("Cek dulu", "Review")}</button>`, (el) => {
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
        const v = num($("#sp-each", el)); if (!v) return toast(T("Isi iuran per orang dulu.", "Fill in the dues per person first."));
        t.value = toText(members.map((x) => ({ name: x.name, amount: v }))); total.value = (v * members.length).toLocaleString("id-ID");
      };
      $("#sp-names", el).onclick = async () => {
        if (t.value.trim() && !(await confirmBox(T("Ganti isi kotak dengan daftar nama anggota?", "Replace the text with the list of members?")))) return;
        t.value = members.map((x) => `${x.name}: `).join("\n"); t.focus();
      };
      $("#sp-ai", el).onclick = () => copy(AI_PROMPT);
      t.addEventListener("paste", () => setTimeout(() => { const r = fromText(t.value); if (r.total && !num(total)) total.value = r.total.toLocaleString("id-ID"); }));
      $("#sp-go", el).onclick = () => act(async () => {
        const r = fromText(t.value), fd = new FormData();
        if (r.total && !num(total)) total.value = r.total.toLocaleString("id-ID");
        if (r.bad.length) throw new Error(T(`Baris ini tidak terbaca: “${r.bad[0].slice(0, 60)}”. Tulis nama, lalu nominal.`, `Couldn't read this line: “${r.bad[0].slice(0, 60)}”. Write a name, then an amount.`));
        Object.entries({ action: "drafts.save", id: d ? d.id : "", kind, title: $("#sp-title", el).value, total: num(total), due_date: $("#sp-due", el).value, creditor_id: $("#sp-cr", el) ? $("#sp-cr", el).value : "", rows: JSON.stringify(r.rows) })
          .forEach(([k, v]) => fd.append(k, v));
        if (shot) { fd.append("file", shot); fd.append("hash", shot.srcHash || ""); }
        draftReviewSheet((await apiForm(fd)).draft); load.kas().then(rerender).catch(() => {});
      });
    });
  }
  const splitCard = (d, r) => `<div class="card" style="box-shadow:none;background:var(--surface2)"><b>${esc(d.title)}</b><div class="meta">${T(`Transfer ke ${esc(d.creditor_name)}${d.due_date ? `, sebelum ${fmtD(d.due_date)}` : ""}`, `Transfer to ${esc(d.creditor_name)}${d.due_date ? `, by ${fmtD(d.due_date)}` : ""}`)}</div>
      ${r.rows.map((x) => `<div class="row between split-row"><span class="grow">${esc(x.member || x.name)}${x.member && x.member.toLowerCase() !== x.name.toLowerCase() ? ` <span class="meta">${T(`(tertulis ${esc(x.name)})`, `(written as ${esc(x.name)})`)}</span>` : ""}
        ${x.flag ? `<span class="pill danger">${esc(SV(x.flag))}</span>` : x.own ? `<span class="meta">${T("tidak ditagih", "not charged")}</span>` : ""}${x.detail ? `<div class="meta">${esc(x.detail)}</div>` : ""}</span><b>${rp(x.amount)}</b></div>`).join("")}
      <div class="row between split-row"><b>${T("Jumlah", "Total")}</b><b>${rp(r.sum)}</b></div></div>`;
  function draftReviewSheet(d) {
    const r = d.review, n = r.rows.filter((x) => !x.own).length;
    reviewSheet(T("Cek akhir tagihan", "Final bill check"), splitCard(d, r), r, !lead() && d.creditor_id !== me().id ? T(`Minta persetujuan ${esc(d.creditor_name)}`, `Ask ${esc(d.creditor_name)} to approve`) : T(`Jalankan, tagih ${n} orang`, `Send, charge ${n} people`), {
      run: async (checked) => { const x = await api("drafts.run", { id: d.id, checked }); state.moneySeg = "managed"; return x.waiting ? T(`Menunggu persetujuan ${x.creditor_name}`, `Waiting for ${x.creditor_name} to approve`) : T(`${x.count} tagihan dibuat`, `${x.count} bills created`); },
      edit: () => act(() => splitSheet(d)), cancel: () => api("drafts.cancel", { id: d.id }),
    });
  }

  /** Penerima menyetujui tagihan yang dihitungkan orang lain. */
  async function answerSheet(id) {
    const { draft: d } = await api("drafts.peek", { id }), r = d.review;
    openSheet(T("Setujui tagihan", "Approve bill"), `<div class="meta" style="margin-bottom:12px">${T(`Dihitungkan ${esc(d.by)}. Yang lain baru ditagih setelah kamu setuju.`, `Worked out by ${esc(d.by)}. Others are charged only after you approve.`)}</div>${issuesHtml(r)}${splitCard(d, r)}
      <button class="btn primary block" id="an-ok" ${r.can_run ? "" : "disabled"}>${T("Setuju, kirim tagihannya", "Approve and send")}</button>
      <label class="field" style="margin-top:20px"><span>${T("Belum benar? Tulis apa yang perlu diubah", "Not right? Say what needs changing")}</span><input type="text" id="an-why" maxlength="300"/></label><button class="btn" id="an-no">${T(`Kembalikan ke ${esc(d.by)}`, `Return to ${esc(d.by)}`)}</button>`, (el) => {
      const go = (accept) => act(async () => { const x = await api("drafts.answer", { id, accept, reason: $("#an-why", el).value }); hapticN("success"); closeSheet(); toast(accept ? T(`${x.count} tagihan dibuat`, `${x.count} bills created`) : T("Dikembalikan", "Returned")); await reloadAll("bills", "home"); });
      $("#an-ok", el).onclick = () => go(true); $("#an-no", el).onclick = () => go(false);
    });
  }

  async function reportSheet(month) {
    const r = await api("kas.report", { month }), [y, mo] = r.month.split("-").map(Number);
    const step = (n) => { const x = new Date(Date.UTC(y, mo - 1 + n, 1)); return x.toISOString().slice(0, 7); };
    const line = (a, b, c = "") => `<div class="row between split-row"><span class="grow">${a}</span><b class="${c}">${b}</b></div>`;
    openSheet(T("Laporan kas", "Fund report"), `<div class="row between" style="margin-bottom:12px"><button class="btn sm" data-act="kas-report" data-month="${step(-1)}" aria-label="${T("Bulan sebelumnya", "Previous month")}">‹</button>
        <b>${new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString(LOC, { month: "long", year: "numeric", timeZone: "UTC" })}</b>
        <button class="btn sm" data-act="kas-report" data-month="${step(1)}" aria-label="${T("Bulan berikutnya", "Next month")}" ${r.month >= todayYMD().slice(0, 7) ? "disabled" : ""}>›</button></div>
      <div class="card"><div class="meta">${T("Saldo akhir", "Closing balance")}</div><div class="big-number">${rp(r.closing)}</div>${line(T("Saldo awal", "Opening balance"), rp(r.opening))}${line(T("Uang masuk", "Money in"), "+ " + rp(r.in))}${line(T("Uang keluar", "Money out"), "− " + rp(r.out))}</div>
      <div class="group-title">${T("Uang masuk", "Money in")}</div><div class="card">${r.income.map((i) => line(`${esc(i.title)}<div class="meta">${T(`${i.count} orang`, `${i.count} people`)}</div>`, rp(i.amount))).join("") || `<span class="meta">${T("Belum ada.", "None yet.")}</span>`}</div>
      <div class="group-title">${T("Uang keluar", "Money out")}</div><div class="card">${r.expenses.map((x) => `${line(`${esc(x.title)}<div class="meta">${fmtD(x.day)}, ${esc(x.who)}${x.payee ? T(`, dibayarkan ke ${esc(x.payee)}`, `, paid to ${esc(x.payee)}`) : ""}${x.over ? ` · <span class="late">${T(`${rp(x.over)} di atas budget`, `${rp(x.over)} over budget`)}</span>` : ""}</div>`, rp(x.amount))}
        <button class="btn link" data-act="claim-img" data-id="${x.id}">${T("Lihat struk", "View receipt")}</button>`).join("") || `<span class="meta">${T("Belum ada.", "None yet.")}</span>`}</div>
      ${r.dues.length ? `<div class="group-title">${T("Iuran, status saat ini", "Dues, current status")}</div><div class="card">${r.dues.map((x) => line(`${esc(x.title)}${x.unpaid && x.unpaid.length ? `<div class="meta">${T(`Belum: ${esc(x.unpaid.join(", "))}`, `Unpaid: ${esc(x.unpaid.join(", "))}`)}</div>` : ""}`, T(`${x.paid} dari ${x.total}`, `${x.paid} of ${x.total}`))).join("")}</div>` : ""}
      <div class="meta">${T(`Dipegang ${esc(r.holder)}. Struk pengeluaran bisa dibuka semua anggota.`, `Held by ${esc(r.holder)}. Everyone can open the expense receipts.`)}</div>`);
  }

  // =====================================================================
  // UANG: bill struk, bayar beberapa hutang sekaligus, approve penalang
  // =====================================================================
  const breakdown = (items, disc, extra) => T(`item ${rp(items)}${disc ? ` − diskon ${rp(disc)}` : ""}${extra ? ` ${extra < 0 ? "−" : "+"} service/pajak ${rp(Math.abs(extra))}` : ""}`, `items ${rp(items)}${disc ? ` − discount ${rp(disc)}` : ""}${extra ? ` ${extra < 0 ? "−" : "+"} service/tax ${rp(Math.abs(extra))}` : ""}`);
  const payStatus = (s) => s === "paid" ? `<span class="pill ok">${T("Lunas", "Paid")}</span>` : s === "submitted" ? `<span class="pill warn wait">${T("Menunggu approve", "Awaiting approval")}</span>` : `<span class="pill danger">${T("Belum ditransfer", "Not paid yet")}</span>`;
  const billName = (b) => esc(b.place || b.title) + (b.bill_date ? ` <span class="meta">· ${fmtD(b.bill_date)}</span>` : "");
  RENDER.money = () => {
    const b = state.bills;
    const unpaid = b.toPay.filter((i) => i.status === "unpaid");
    const waiting = b.toPay.filter((i) => i.status === "submitted");
    const paid = b.toPay.filter((i) => i.status === "paid");
    const openManaged = b.managed.filter((x) => !x.closed).length;
    if (!state.paySel) state.paySel = new Set(unpaid.map((i) => i.id));
    const seg = state.moneySeg === "managed" && !b.managed.length && b.toApprove.length ? "approve" : state.moneySeg;
    let h = `<div class="seg"><button data-seg="pay" class="${seg === "pay" ? "active" : ""}">${T(`Bayar (${unpaid.length})`, `Pay (${unpaid.length})`)}</button>
      <button data-seg="approve" class="${seg === "approve" ? "active" : ""}">Approve (${b.toApprove.length})</button>
      <button data-seg="managed" class="${seg === "managed" ? "active" : ""}">${T(`Tagihan (${openManaged})`, `Bills (${openManaged})`)}</button>
      ${state.kas ? `<button data-seg="claims" class="${seg === "claims" ? "active" : ""}">${T(`Klaim (${kasTodoCount()})`, `Claims (${kasTodoCount()})`)}</button>` : ""}</div>`;
    if (state.kas) h += `<button class="card clickable row between kas-bar" data-act="kas-report"><span><span class="meta">${T("Saldo kas", "Fund balance")}</span><br><b>${rp(state.kas.saldo)}</b></span><span class="lnk">${T("Laporan kas", "Fund report")}</span></button>`;
    if (seg === "claims" && state.kas) return h + claimsHtml();
    if (seg === "managed" && state.kas) h += state.kas.drafts.map(draftCard).join("");

    if (seg === "pay") {
      if (!b.toPay.length) h += `<div class="card empty"><div class="big">🙌</div>${T("Tidak ada outstanding.", "Nothing outstanding.")}</div>`;
      // kelompokkan per penalang: satu transfer + satu bukti untuk semua hutang ke orang yang sama
      const byCred = {};
      unpaid.forEach((i) => (byCred[i.creditor_id] ||= []).push(i));
      for (const [cid, list] of Object.entries(byCred)) {
        const sel = list.filter((i) => state.paySel.has(i.id));
        const total = sel.reduce((a, i) => a + Number(i.amount), 0);
        h += `<div class="card"><div class="row between" style="align-items:flex-start">${av(list[0].creditor_name)}<div class="grow">
            ${T(`<div class="meta">Transfer ke</div>`, `<div class="meta">Transfer to</div>`)}<div class="title">${esc(list[0].creditor_name)}</div></div>
            <div style="text-align:right"><div class="meta">${T("Total hutang", "Total owed")}</div><div class="amount">${rp(list.reduce((a, i) => a + Number(i.amount), 0))}</div></div></div>
          ${list[0].bank ? `<div class="meta" style="margin-top:8px">${T("Rekening:", "Account:")} <span class="copy" data-act="copy" data-text="${esc(list[0].bank)}">${esc(list[0].bank)}</span></div>`
            : `<div class="meta late" style="margin-top:8px">${T(`${esc(list[0].creditor_name)} belum mengisi rekening.`, `${esc(list[0].creditor_name)} hasn't added a bank account.`)}</div>`}
          <div style="margin-top:10px">${list.map((i) => `<label class="pay-row">
              <input type="checkbox" data-act="pay-toggle" data-id="${i.id}" ${state.paySel.has(i.id) ? "checked" : ""}/>
              <span class="grow"><span class="title">${billName(i.bill)}</span>
                <span class="meta">${KIND[i.bill.kind]}${i.bill.due_date ? ` · <span class="${overdue(i.bill.due_date) ? "late" : ""}">${T(`sebelum ${fmtD(i.bill.due_date)}`, `by ${fmtD(i.bill.due_date)}`)}</span>` : ""}</span>${i.detail ? `<span class="meta">${esc(i.detail)}</span>` : ""}</span>
              <span class="amount">${rp(i.amount)}</span></label>
              <div class="pay-sub">${i.items_amount != null && i.items_amount !== i.amount ? `<span class="meta">${breakdown(i.items_amount, i.discount_amount, i.amount - i.items_amount + (i.discount_amount || 0))}</span>` : "<span></span>"}
                <button class="btn link" data-act="bill-detail" data-id="${i.bill_id}">${T("Rincian", "Details")}</button></div>`).join("")}</div>
          <button class="btn primary block" data-act="pay" data-creditor="${cid}" ${sel.length ? "" : "disabled"}>${sel.length ? T(`Bayar ${rp(total)} (${sel.length} hutang)`, `Pay ${rp(total)} (${sel.length} items)`) : T("Pilih hutang yang mau dibayar", "Choose what to pay")}</button></div>`;
      }
      if (waiting.length) {
        h += `<div class="group-title">${T("Menunggu approve penalang", "Awaiting approval")}</div><div class="card flat">` + waiting.map((i) => `<div class="li row between">
          <div class="grow"><div class="title">${billName(i.bill)}</div><div class="meta">${T(`ke ${esc(i.creditor_name)}`, `to ${esc(i.creditor_name)}`)}</div></div>
          <div style="text-align:right"><div class="amount">${rp(i.amount)}</div><button class="btn link" data-act="proof" data-item="${i.id}">${T("Bukti", "Proof")}</button></div></div>`).join("") + `</div>`;
      }
      if (paid.length) {
        h += `<div class="group-title">${T("Lunas", "Paid")}</div><div class="card flat">` + paid.slice(0, 15).map((i) => `<div class="li row between">
          <div class="grow"><div class="title">${billName(i.bill)}</div><div class="meta">${T(`ke ${esc(i.creditor_name)}`, `to ${esc(i.creditor_name)}`)}</div></div>
          <div class="amount">${rp(i.amount)}</div></div>`).join("") + `</div>`;
      }
    } else if (seg === "approve") {
      h += `<div class="meta" style="margin:0 4px 12px">${T("Bukti transfer untuk kamu sebagai penalang. Hutang baru selesai setelah kamu approve.", "Transfer proofs sent to you. A debt is settled only after you approve it.")}</div>`;
      if (!b.toApprove.length) h += `<div class="card empty">${T("Tidak ada bukti transfer yang menunggu approve-mu.", "No transfer proofs to approve.")}</div>`;
      h += b.toApprove.map((p) => `<div class="card"><div class="row between" style="align-items:flex-start">
          ${av(p.debtor_name)}<div class="grow"><div class="title">${esc(p.debtor_name)}</div><div class="meta">${fmt(p.created_at)}</div>${p.for_name ? `<div class="meta late">${T(`Untuk ${esc(p.for_name)}, sudah nonaktif`, `For ${esc(p.for_name)}, now inactive`)}</div>` : ""}</div>
          <div class="amount">${rp(p.amount)}</div></div>
        <div style="margin-top:8px">${p.items.map((i) => `<div class="row between meta"><span class="ellipsis">${esc(i.title)}</span><span>${rp(i.amount)}</span></div>`).join("")}</div>
        ${p.note ? `<div class="meta pre" style="margin-top:6px">“${esc(p.note)}”</div>` : ""}
        <div class="actions"><button class="btn primary" data-act="proof" data-pay="${p.id}">${T("Cek bukti &amp; approve", "Check proof &amp; approve")}</button></div></div>`).join("");
    } else {
      if (!b.managed.length) h += `<div class="card empty">${T("Belum ada tagihan. Buat lewat tombol + di kanan bawah.", "No bills yet. Create one with the + button at the bottom right.")}</div>`;
      h += b.managed.map((bill) => {
        const total = bill.items.reduce((a, i) => a + Number(i.amount), 0);
        const got = bill.items.filter((i) => i.status === "paid").reduce((a, i) => a + Number(i.amount), 0);
        return `<div class="card flat"><div class="li">
          <div class="row between" style="align-items:flex-start"><div class="grow"><div class="pills"><span class="pill">${KIND[bill.kind]}</span>${bill.closed ? '<span class="pill ok">' + T("Selesai", "Done") + '</span>' : ""}</div>
            <div class="title">${billName(bill)}</div>
            <div class="meta">${T(`Penalang: ${bill.mine ? "kamu" : esc(bill.creditor_name)}${bill.grand_total ? ` · total struk ${rp(bill.grand_total)}` : ""}${bill.due_date ? " · sebelum " + fmtD(bill.due_date) : ""}`, `Paid by: ${bill.mine ? "you" : esc(bill.creditor_name)}${bill.grand_total ? ` · receipt total ${rp(bill.grand_total)}` : ""}${bill.due_date ? " · by " + fmtD(bill.due_date) : ""}`)}</div></div>
            <div style="text-align:right"><div class="amount">${rp(got)} / ${rp(total)}</div><div class="meta">${T("sudah masuk", "received")}</div></div></div></div>
          ${bill.items.map((i) => `<div class="li"><div class="row between">${av(i.debtor_name, "sm")}<div class="grow ellipsis title">${esc(i.debtor_name)}</div>
            <div class="amount">${rp(i.amount)}</div></div>
            <div class="row between" style="margin-top:6px;flex-wrap:wrap;gap:8px">${payStatus(i.status)}<div class="row" style="gap:10px">
              ${i.has_proof && i.status !== "unpaid" ? `<button class="btn link" data-act="proof" data-item="${i.id}">${T("Bukti", "Proof")}</button>` : ""}
              ${i.status === "unpaid" && (bill.can_settle ?? bill.mine) ? `<button class="btn sm" data-act="mark-paid" data-id="${i.id}" data-fx="confetti">${T("Tandai lunas (tunai)", "Mark as paid (cash)")}</button>` : ""}
            </div></div></div>`).join("")}
          <div class="li row" style="flex-wrap:wrap;gap:10px">
            <button class="btn link" data-act="bill-detail" data-id="${bill.id}">${T("Rincian", "Details")}</button>
            ${bill.items.some((i) => i.status === "unpaid") ? `<button class="btn link" data-act="nudge-bill" data-id="${bill.id}">${T("🔔 Ingatkan", "🔔 Remind")}</button>` : ""}
            ${bill.kind !== "bill" && bill.kind !== "kas" ? `<button class="btn link" data-act="dup-bill" data-id="${bill.id}">${T("Duplikat", "Duplicate")}</button>` : ""}
            ${bill.items.every((i) => i.status === "unpaid") ? `<button class="btn link danger-text" data-act="delete-bill" data-id="${bill.id}">${T("Hapus", "Delete")}</button>` : ""}</div></div>`;
      }).join("");
    }
    return h;
  };

  /** Kecilkan otomatis: turunkan kualitas lalu ukuran sampai ≤ 300 KB. Teks struk tetap terbaca (sisi panjang minimal 1200 px). */
  const IMG_TARGET = 300 * 1024;
  async function readImage(file) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (_) {
      return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(T("Format foto ini tidak terbaca. Screenshot fotonya, lalu pilih screenshot itu.", "This photo format can't be read. Take a screenshot of it and choose that instead."))); i.src = URL.createObjectURL(file); });
    }
  }
  async function compressImage(file) {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer()).catch(() => null);
    const srcHash = digest ? [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") : "";
    const img = await readImage(file);
    const w = img.width, h = img.height; let best = null;
    for (const [side, q] of [[1600, .82], [1600, .7], [1400, .65], [1200, .6]]) {
      const k = Math.min(1, side / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      if (blob && (!best || blob.size < best.size)) best = blob;
      if (best && best.size <= IMG_TARGET) break;
    }
    if (!best) throw new Error(T("Foto gagal diproses. Coba pilih lagi.", "The photo couldn't be processed. Try choosing it again."));
    const small = best.size < file.size || !/^image\/(jpeg|png|webp)$/.test(file.type) ? new File([best], "bukti.jpg", { type: "image/jpeg" }) : new File([file], file.name, { type: file.type });
    small.srcHash = srcHash; small.srcSize = file.size;
    return small;
  }
  function imagePicker(el, label, onPick) {
    return `<label class="field"><span>${label}</span><input type="file" accept="image/*" data-pick/></label><div class="meta" data-size hidden></div><img class="proof-img" hidden alt="${T("Pratinjau", "Preview")}"/>`;
  }
  function bindPicker(el, onPick) {
    $("[data-pick]", el).addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      let file; try { file = await compressImage(f); } catch (err) { e.target.value = ""; return toast(err.message); }
      const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
      const note = $("[data-size]", el); note.hidden = false; note.textContent = file.size < f.size ? T(`Otomatis dikecilkan dari ${kb(f.size)} jadi ${kb(file.size)}`, `Automatically shrunk from ${kb(f.size)} to ${kb(file.size)}`) : T(`Ukuran ${kb(file.size)}`, `Size ${kb(file.size)}`);
      const img = $(".proof-img", el); img.src = URL.createObjectURL(file); img.hidden = false;
      onPick(file);
    });
  }

  /** Bayar beberapa hutang ke satu penalang dengan satu bukti transfer. */
  function paySheet(creditorId) {
    const list = state.bills.toPay.filter((i) => i.status === "unpaid" && i.creditor_id === creditorId && state.paySel.has(i.id));
    if (!list.length) return toast(T("Pilih hutang yang mau dibayar.", "Choose what to pay."));
    const total = list.reduce((a, i) => a + Number(i.amount), 0);
    openSheet(T("Bayar hutang", "Pay"), `
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        ${T(`<div class="meta">Transfer ke</div>`, `<div class="meta">Transfer to</div>`)}<div class="title">${esc(list[0].creditor_name)}</div>
        ${list[0].bank ? `<div class="meta" style="margin-top:6px"><span class="copy" data-act="copy" data-text="${esc(list[0].bank)}">${esc(list[0].bank)}</span></div>` : ""}
        <div style="margin-top:10px">${list.map((i) => `<div class="row between meta"><span class="ellipsis">${esc(i.bill.place || i.bill.title)}</span><span>${rp(i.amount)}</span></div>`).join("")}</div>
        <div class="row between" style="margin-top:8px;padding-top:8px;border-top:1.5px solid var(--line)"><b>${T("Total transfer", "Total to transfer")}</b><b class="copy" data-act="copy" data-text="${total}">${rp(total)}</b></div>
      </div>
      ${imagePicker(null, T("Foto / screenshot bukti transfer", "Photo or screenshot of the transfer"))}
      <label class="field" style="margin-top:12px"><span>${T("Catatan (opsional)", "Note (optional)")}</span><input type="text" id="pay-note" maxlength="300" placeholder="${T("mis. transfer dari BCA a.n. …", "e.g. sent from BCA, account name …")}"/></label>
      <button class="btn primary block" id="pay-send" disabled>${T(`Kirim bukti (${rp(total)})`, `Send proof (${rp(total)})`)}</button>`, (el) => {
      let file = null;
      bindPicker(el, (f) => { file = f; $("#pay-send", el).disabled = false; });
      $("#pay-send", el).onclick = () => act(async () => {
        const fd = new FormData();
        fd.append("action", "payments.submit"); fd.append("item_ids", JSON.stringify(list.map((i) => i.id)));
        fd.append("note", $("#pay-note", el).value); fd.append("file", file);
        const r = await apiForm(fd);
        hapticN("success"); closeSheet(); toast(r.notified === false ? T(`Bukti tersimpan, tetapi pesan ke ${r.to} gagal terkirim. Kabari dia untuk cek di app.`, `Proof saved, but the message to ${r.to} didn't go through. Ask them to check the app.`) : T("Bukti terkirim. Menunggu approve penalang.", "Proof sent. Awaiting approval."));
        state.paySel = null; await reloadAll("home", "bills");
      });
    });
  }

  async function proofSheet({ pay, item }) {
    const r = await api("payments.proof_url", pay ? { id: pay } : { item_id: item });
    const p = r.payment;
    openSheet(T("Bukti transfer", "Transfer proof"), `<div class="row between" style="margin-bottom:10px"><b>${rp(p.amount)}</b>${p.status === "approved" ? '<span class="pill ok">Approved</span>' : p.status === "rejected" ? '<span class="pill danger">' + T("Ditolak", "Rejected") + '</span>' : '<span class="pill warn wait">' + T("Menunggu approve", "Awaiting approval") + '</span>'}</div>
      ${p.note ? `<div class="meta pre" style="margin-bottom:10px">“${esc(p.note)}”</div>` : ""}
      <img class="proof-img" src="${esc(r.url)}" alt="${T("Bukti transfer", "Transfer proof")}"/>
      ${p.can_decide ? `<div class="meta" style="margin-top:12px">${p.for_name ? T(`Penerimanya ${esc(p.for_name)}, sudah nonaktif. Pastikan dulu ke dia bahwa uangnya masuk; keputusanmu tercatat.`, `This was sent to ${esc(p.for_name)}, now inactive. Confirm with them first that the money arrived; your decision is recorded.`) : T("Cek mutasi rekeningmu dulu. Setelah di-approve, hutangnya selesai.", "Check your bank statement first. Approving settles the debt.")}</div>
        <div class="actions"><button class="btn primary" data-act="decide" data-id="${p.id}" data-accept="1" data-fx="stamp">${T("✅ Sudah masuk, approve", "✅ Received, approve")}</button>
        <button class="btn danger" data-act="decide" data-id="${p.id}" data-accept="0" data-fx="shake">${T("Belum masuk", "Not received")}</button></div>` : ""}`);
  }

  async function billDetailSheet(id) {
    const d = await api("bills.detail", { id });
    const b = d.bill;
    const line = (k, v, strong) => `<div class="row between ${strong ? "" : "meta"}" style="${strong ? "margin-top:6px;padding-top:6px;border-top:1.5px solid var(--line)" : ""}"><span>${k}</span><span>${strong ? `<b>${v}</b>` : v}</span></div>`;
    openSheet(b.place || b.title, `
      <div class="meta">${b.bill_date ? fmtD(b.bill_date) + " · " : ""}${T(`Penalang: <b>${esc(b.creditor_name)}</b>${b.due_date ? ` · transfer sebelum ${fmtD(b.due_date)}` : ""}`, `Paid by: <b>${esc(b.creditor_name)}</b>${b.due_date ? ` · transfer by ${fmtD(b.due_date)}` : ""}`)}</div>
      ${b.bank ? `<div class="meta" style="margin-top:6px">${T("Rekening:", "Account:")} <span class="copy" data-act="copy" data-text="${esc(b.bank)}">${esc(b.bank)}</span></div>` : ""}
      ${b.description ? `<div class="meta pre" style="margin-top:6px">${esc(b.description)}</div>` : ""}
      ${d.lines.length ? `<div class="group-title">${T("Item di struk", "Items on the receipt")}</div><div class="card flat">${d.lines.map((l) => `<div class="li">
          <div class="row between"><span class="title">${esc(l.name)}${l.qty > 1 ? ` <span class="meta">×${l.qty}</span>` : ""}</span><span>${rp(l.amount)}</span></div>
          <div class="meta" style="margin-top:4px">${l.who.map((w) => `<span class="${w.me ? "me-tag" : ""}">${esc(w.name)}${w.units > 1 ? ` ×${w.units}` : ""}</span>`).join(", ")}</div></div>`).join("")}</div>
        <div class="card">${line("Subtotal", rp(b.subtotal))}${b.discount ? line(T(`Diskon (${pct(b.discount, b.subtotal)})`, `Discount (${pct(b.discount, b.subtotal)})`), "−" + rp(b.discount)) : ""}
          ${b.extra ? line(b.extra > 0 ? T(`Service + pajak (${pct(b.extra, b.subtotal - b.discount)})`, `Service + tax (${pct(b.extra, b.subtotal - b.discount)})`) : T("Potongan lain", "Other deductions"), (b.extra < 0 ? "−" : "") + rp(Math.abs(b.extra))) : ""}${line("Total", rp(b.grand_total), true)}</div>` : ""}
      <div class="group-title">${T("Bagian tiap orang", "Each person's share")}</div>
      <div class="card flat">${d.people.map((p) => `<div class="li"><div class="row between"><span class="title">${esc(p.name)}${p.is_creditor ? ' <span class="pill accent">' + T("penalang", "paid the bill") + '</span>' : ""}</span><b>${rp(p.total)}</b></div>
        <div class="row between meta" style="margin-top:4px"><span>${d.lines.length ? breakdown(p.items_amount, p.discount_amount, p.extra_amount) : ""}</span>
        ${p.is_creditor ? "<span>" + T("tidak ditagih", "not charged") + "</span>" : payStatus(p.status)}</div></div>`).join("")}</div>
      <div class="meta" style="margin:10px 4px 0">${T("Diskon dan service/pajak dibagi sebanding subtotal item masing-masing. Jumlah semua bagian sama persis dengan total struk.", "Discount and service/tax are shared in proportion to each person's items. The shares add up exactly to the receipt total.")}</div>
      ${d.receipt_url ? `<div class="group-title">${T("Foto struk", "Receipt photo")}</div><img class="proof-img" src="${esc(d.receipt_url)}" alt="${T("Foto struk", "Receipt photo")}"/>` : ""}`);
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
    const unassigned = lines.filter((l) => l.amount > 0 && !l.shares.length).map((l) => l.name || T("(tanpa nama)", "(no name)"));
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
    openSheet(T("Bill dari struk", "Bill from receipt"), `
      <label class="field"><span>${T("Nama tempat", "Place")}</span><input type="text" id="r-place" maxlength="120" placeholder="${T("mis. Bakmi GM Kelapa Gading, Timezone", "e.g. Bakmi GM Kelapa Gading, Timezone")}"/></label>
      <div class="two"><label class="field"><span>${T("Tanggal", "Date")}</span><input type="date" id="r-date" value="${today}"/></label>
        ${lead() ? `<label class="field"><span>${T("Yang menalangi", "Paid by")}</span><select id="r-cred">${active.map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>`
          : `<label class="field"><span>${T("Yang menalangi", "Paid by")}</span><input type="text" value="${T("Kamu", "You")}" disabled/></label>`}</div>
      <div class="field"><span>${T("Siapa saja yang ikut", "Who joined")}</span><div class="chips" id="r-people">${active.map((x) => `<button type="button" class="chip" data-person="${x.id}" aria-pressed="${model.people.includes(x.id)}">${esc(x.name)}</button>`).join("")}</div></div>

      <div class="group-title"><span><span class="step-no">1</span>${T("Angka dari struk", "Numbers from the receipt")}</span></div>
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        <label class="field"><span>Subtotal</span><input type="number" inputmode="numeric" id="r-sub" min="0" placeholder="${T("total harga item sebelum diskon & pajak", "item total before discount & tax")}"/></label>
        <label class="field"><span>${T("Diskon (kosongkan kalau tidak ada)", "Discount (leave empty if none)")}</span><input type="number" inputmode="numeric" id="r-disc" min="0" placeholder="0"/></label>
        <label class="field"><span>${T("Total yang dibayar", "Total paid")}</span><input type="number" inputmode="numeric" id="r-total" min="0" placeholder="${T("angka paling bawah di struk", "the bottom number on the receipt")}"/></label>
        <div id="r-calc"></div>
      </div>

      <div class="group-title"><span><span class="step-no">2</span>${T("Item per orang", "Items per person")}</span><span class="meta">${T("ketuk nama = punya siapa", "tap a name to assign")}</span></div>
      <div id="r-progress"></div>
      <div id="r-lines"></div>
      <button type="button" class="btn block" id="r-add">${T("+ Tambah item", "+ Add item")}</button>

      <div class="two" style="margin-top:14px"><label class="field"><span>${T("Transfer sebelum (opsional)", "Transfer by (optional)")}</span><input type="date" id="r-due"/></label><div></div></div>
      ${imagePicker(null, T("Foto struk (opsional, bisa dilihat peserta)", "Receipt photo (optional, visible to those charged)"))}
      <div class="group-title"><span><span class="step-no">3</span>${T("Bagian tiap orang", "Each person's share")}</span></div>
      <div id="r-sum" class="card"></div>
      <button class="btn primary block" id="r-save" disabled>${T("Simpan &amp; kabari yang ikut", "Save &amp; notify everyone")}</button>`, (el) => {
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
            ${disc ? `<div class="row between"><span>${T(`Diskon (${pct(disc, sub)} dari subtotal)`, `Discount (${pct(disc, sub)} of subtotal)`)}</span><span>−${rp(disc)}</span></div>` : ""}
            <div class="row between"><span>${extra >= 0 ? T("Service + pajak (dihitung)", "Service + tax (calculated)") : T("Potongan lain (dihitung)", "Other deductions (calculated)")}${sub - disc > 0 ? ` · ${pct(Math.abs(extra), sub - disc)}` : ""}</span><span>${extra >= 0 ? "" : "−"}${rp(Math.abs(extra))}</span></div>
            <div class="row between strong"><span>Total</span><span>${rp(total)}</span></div>
            <div class="meta" style="margin-top:6px">${T(`Tiap Rp10.000 item jadi <b>${rp((10000 * total) / sub)}</b> setelah diskon &amp; service/pajak, dibagi sebanding untuk semua orang.`, `Every Rp10.000 of items comes to <b>${rp((10000 * total) / sub)}</b> after discount &amp; service/tax, at the same rate for everyone.`)}</div>
            ${disc > sub ? `<div class="late" style="margin-top:6px">${T("Diskon lebih besar dari subtotal.", "The discount is larger than the subtotal.")}</div>` : ""}</div>`;
        } else h = `<div class="meta">${T("Isi subtotal dan total; diskon dan service/pajak per orang dihitung otomatis.", "Fill in the subtotal and total; each person's discount and service/tax are calculated for you.")}</div>`;
        $("#r-calc", el).innerHTML = h;
      };
      const drawLines = () => {
        $("#r-lines", el).innerHTML = model.lines.map((l, i) => `<div class="card line-card" data-line="${i}">
          <div class="row" style="gap:10px"><input type="text" class="grow" data-f="name" maxlength="120" value="${esc(l.name)}" placeholder="${T(`Nama item ${i + 1}`, `Item ${i + 1} name`)}" aria-label="${T(`Nama item ${i + 1}`, `Item ${i + 1} name`)}"/>
            <button type="button" class="icon-btn" data-del-line="${i}" aria-label="${T(`Hapus item ${i + 1}`, `Delete item ${i + 1}`)}">✕</button></div>
          <div class="three"><label><span class="meta">Qty</span><input type="number" inputmode="numeric" data-f="qty" min="1" max="999" value="${l.qty}"/></label>
            <label><span class="meta">${T("Harga satuan", "Unit price")}</span><input type="number" inputmode="numeric" data-f="unit" min="0" value="${l.unit || ""}" placeholder="0"/></label>
            <div style="text-align:right"><span class="meta">Total</span><div class="amount" data-total>${rp(l.qty * l.unit)}</div></div></div>
          <div class="chips" style="margin-top:10px">${model.people.map((pid) => {
            const u = l.shares.get(pid);
            return `<button type="button" class="chip" data-share="${pid}" aria-pressed="${!!u}">${esc(nameOf(pid))}${u && (l.qty > 1 || u > 1) ? ` ×${u}` : ""}</button>`;
          }).join("")}<button type="button" class="chip ghost" data-share-all>${T("Semua", "Everyone")}</button></div>
          ${l.qty > 1 ? `<div class="meta" style="margin-top:6px">${T(`Qty ${l.qty}: ketuk nama lagi untuk menambah porsinya.`, `Qty ${l.qty}: tap a name again to add a portion.`)}</div>` : ""}
        </div>`).join("");
      };
      const drawSum = () => {
        const sub = num("#r-sub"), disc = num("#r-disc"), total = num("#r-total");
        const ls = lines(), r = computeBill(ls, sub, disc, total), cred = creditor();
        const diff = sub - r.itemsSum;
        $("#r-progress", el).innerHTML = sub ? `<div class="progress-line ${diff === 0 ? "ok" : ""}">
            <span>${T(`Item terisi <b>${rp(r.itemsSum)}</b> dari subtotal ${rp(sub)}`, `Items entered <b>${rp(r.itemsSum)}</b> of subtotal ${rp(sub)}`)}</span>
            <span>${diff === 0 ? T("✓ pas", "✓ matches") : diff > 0 ? T(`kurang ${rp(diff)}`, `${rp(diff)} short`) : T(`lebih ${rp(-diff)}`, `${rp(-diff)} over`)}</span></div>` : "";
        let h = "";
        if (!sub || !total) h = `<div class="meta">${T("Isi angka dari struk dulu (langkah 1).", "Fill in the receipt numbers first (step 1).")}</div>`;
        else if (r.unassigned.length) h = `<div class="meta late">${T("Belum dipilih punya siapa:", "Not assigned yet:")} ${r.unassigned.map(esc).join(", ")}</div>`;
        else if (diff !== 0) h = `<div class="meta">${T(`Jumlah item harus sama dengan subtotal struk (${diff > 0 ? "kurang" : "lebih"} ${rp(Math.abs(diff))}).`, `Items must add up to the receipt subtotal (${rp(Math.abs(diff))} ${diff > 0 ? "short" : "over"}).`)}</div>`;
        else if (r.per) {
          h = [...r.per].sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0]))).map(([id, v]) => `<div class="li"><div class="row between">
              <span class="title">${esc(nameOf(id))}${id === cred ? ' <span class="pill accent">' + T("penalang", "paid the bill") + '</span>' : ""}</span><b>${rp(v.total)}</b></div>
              <div class="meta">${T(`item ${rp(v.items)}${v.disc ? ` − diskon ${rp(v.disc)}` : ""}${v.extra ? ` ${v.extra < 0 ? "−" : "+"} service/pajak ${rp(Math.abs(v.extra))}` : ""}${id === cred ? " · tidak ditagih" : ""}`, `items ${rp(v.items)}${v.disc ? ` − discount ${rp(v.disc)}` : ""}${v.extra ? ` ${v.extra < 0 ? "−" : "+"} service/tax ${rp(Math.abs(v.extra))}` : ""}${id === cred ? " · not charged" : ""}`)}</div></div>`).join("") +
            `<div class="row between" style="padding-top:8px"><span class="meta">${T("Jumlah semua", "Sum of all")}</span><b>${rp([...r.per.values()].reduce((a, v) => a + v.total, 0))} ${T("= total struk ✓", "= receipt total ✓")}</b></div>`;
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
          await apiForm(fd).catch(() => toast(T("Bill tersimpan, tapi foto struk gagal diupload.", "Bill saved, but the receipt photo failed to upload.")));
        }
        hapticN("success"); closeSheet(); toast(T(`Bill tersimpan. ${res.debts} orang dikabari.`, `Bill saved. ${res.debts} notified.`));
        state.moneySeg = "managed"; await reloadAll("bills", "home");
      });
    });
  }

  /** Foto diri: potong persegi di tengah (potret: sedikit ke atas, tempat wajah biasanya), 320 px. */
  async function squarePhoto(file) {
    const img = await readImage(file), w = img.width, h = img.height, d = Math.min(w, h), c = document.createElement("canvas");
    c.width = c.height = 320; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 320, 320);
    g.drawImage(img, (w - d) / 2, (h - d) * .3, d, d, 0, 0, 320, 320);
    const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", .84));
    if (!b) throw new Error(T("Foto gagal diproses. Coba pilih lagi.", "The photo couldn't be processed. Try choosing it again."));
    return new File([b], "avatar.jpg", { type: "image/jpeg" });
  }
  function avatarSheet() {
    const m = me(), mine = avOf(m.name), rnd = (n) => Math.floor(Math.random() * n);
    const random = () => FACE_PARTS.map(([k]) => rnd(FACE[k].length));
    let code = mine && mine.gen ? mine.gen.split("-").map(Number) : [0, 0, 0, 0, 0, 0], mode = null, file = null, part = 0;
    openSheet(T("Foto & avatar", "Photo & avatar"), `
      <div class="av-big"><span class="av xl" id="av-now">${avInner(mine, m.name)}</span></div>
      <div class="meta" style="text-align:center;margin:0 0 14px">${T("Terlihat oleh semua anggota DATE di sebelah namamu.", "Everyone in DATE sees it next to your name.")}</div>
      <div class="av-src"><label class="btn">${T("Pilih foto", "Choose photo")}<input type="file" accept="image/*" id="av-file"/></label>
        ${m.tg_photo ? `<button class="btn" id="av-tg">${T("Foto Telegram", "Telegram photo")}</button>` : ""}<button class="btn" id="av-ini">${T("Inisial", "Initials")}</button></div>
      <div class="group-title">${T("Buat avatar", "Make an avatar")} <button class="btn sm" id="av-rnd">${T("Acak", "Shuffle")}</button></div>
      <div class="chips" id="av-tabs">${FACE_PARTS.map(([, l], i) => `<button class="chip" data-p="${i}">${l}</button>`).join("")}</div>
      <div class="av-opts" id="av-opts"></div>
      <button class="btn primary block" id="av-save" disabled>${T("Simpan", "Save")}</button>`, (el) => {
      const now = $("#av-now", el), save = $("#av-save", el);
      const set = (k, html) => { mode = k; now.innerHTML = html; save.disabled = false; if (!reduceMotion && now.animate) now.animate([{ scale: .94 }, { scale: 1 }], { duration: 200, easing: EASE_OUT }); };
      const draw = () => {
        $$("[data-p]", el).forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.p) === part));
        $("#av-opts", el).innerHTML = FACE[FACE_PARTS[part][0]].map((_, i) => { const c = [...code]; c[part] = i; return `<button class="av lg" data-o="${i}" aria-pressed="${mode === "gen" && code[part] === i}" aria-label="${FACE_PARTS[part][1]} ${i + 1}">${faceSvg(c.join("-"))}</button>`; }).join("");
      };
      const gen = () => { set("gen", faceSvg(code.join("-"))); draw(); };
      draw();
      $("#av-tabs", el).onclick = (e) => { const b = e.target.closest("[data-p]"); if (b) { part = Number(b.dataset.p); draw(); } };
      $("#av-opts", el).onclick = (e) => { const b = e.target.closest("[data-o]"); if (b) { code[part] = Number(b.dataset.o); gen(); } };
      $("#av-rnd", el).onclick = () => { code = random(); gen(); };
      $("#av-ini", el).onclick = () => { set("", faceText(m.name)); draw(); };
      if (m.tg_photo) $("#av-tg", el).onclick = () => { set("tg", avInner({ url: m.tg_photo }, m.name)); draw(); };
      $("#av-file", el).onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { file = await squarePhoto(f); set("photo", `<img src="${URL.createObjectURL(file)}" alt=""/>`); draw(); } catch (err) { toast(err.message); }
      };
      save.onclick = () => act(async () => {
        if (mode === "photo") { const fd = new FormData(); fd.append("action", "profile.avatar"); fd.append("file", file); await apiForm(fd); }
        else await api("profile.avatar", { avatar: mode === "gen" ? "gen:" + code.join("-") : mode });
        hapticN("success"); closeSheet(); toast(T("Tersimpan", "Saved")); await reloadAll("home");
      });
    });
  }

  /** Data diri & rekening: rekening tampil ke orang yang berhutang padamu; HP hanya untuk DL/CT. */
  function profileSheet() {
    const m = me();
    const f = (id, label, val, attrs = "") => `<label class="field"><span>${label}</span><input type="text" id="${id}" value="${esc(val || "")}" ${attrs}/></label>`;
    openSheet(T("Data diri & rekening", "Profile & bank account"), `
      ${f("p-name", T("Nama lengkap", "Full name"), m.full_name, 'maxlength="120" autocomplete="name"')}
      ${f("p-phone", T("No. HP / WhatsApp", "Phone / WhatsApp"), m.phone, 'maxlength="20" inputmode="tel" autocomplete="tel" placeholder="08…"')}
      <div class="group-title">${T("Rekening untuk menerima transfer", "Account for receiving transfers")}</div>
      <div class="two">${f("p-bank", "Bank", m.bank_name, 'maxlength="60" placeholder="BCA, Mandiri, …"')}${f("p-acc", T("No. rekening", "Account number"), m.bank_account, 'maxlength="30" inputmode="numeric"')}</div>
      ${f("p-holder", T("Atas nama", "Account holder"), m.bank_holder, 'maxlength="120"')}
      ${f("p-ew", T("E-wallet (opsional)", "E-wallet (optional)"), m.ewallet, 'maxlength="120" placeholder="' + T("mis. GoPay 08…", "e.g. GoPay 08…") + '"')}
      <div class="meta" style="margin:-4px 4px 14px">${T("Rekening hanya terlihat oleh anggota yang punya hutang ke kamu. Nomor HP hanya terlihat DL/CT.", "Only members who owe you see your account. Only DL/CT see your phone number.")}</div>
      <button class="btn primary block" id="p-save">${T("Simpan", "Save")}</button>`, (el) => {
      $("#p-save", el).onclick = () => act(async () => {
        await api("profile.update", {
          full_name: $("#p-name", el).value, phone: $("#p-phone", el).value, bank_name: $("#p-bank", el).value,
          bank_account: $("#p-acc", el).value, bank_holder: $("#p-holder", el).value, ewallet: $("#p-ew", el).value,
        });
        hapticN("success"); closeSheet(); toast(T("Data diri tersimpan", "Profile saved")); await reloadAll("home");
      });
    });
  }


  async function newBillSheet() {
    const members = state.members || await load.members();
    const m = me();
    const activeOnly = members.filter((x) => !x.status || x.status === "active");
    const others = activeOnly.filter((x) => x.id !== m.id);
    const pre = state.billDraft || null; state.billDraft = null;
    openSheet(pre ? T("Duplikat tagihan", "Duplicate bill") : T("Buat tagihan", "New bill"), `
      <label class="field"><span>${T("Jenis", "Type")}</span><select id="b-kind">
        <option value="patungan">${T("Patungan", "Split cost")}</option><option value="piutang">${T("Piutang (orang lain berhutang ke saya)", "Owed to me (someone owes me)")}</option>
</select></label>
      <label class="field"><span>${T("Judul", "Title")}</span><input type="text" id="b-title" maxlength="120" placeholder="${T("mis. Patungan kado ulang tahun Andi", "e.g. Andi's birthday gift")}"/></label>
      <label class="field"><span>${T("Keterangan (opsional)", "Description (optional)")}</span><textarea id="b-desc" maxlength="1000" style="min-height:60px"></textarea></label>
      <div class="two"><label class="field"><span>${T("Transfer sebelum", "Transfer by")}</span><input type="date" id="b-due"/></label>
        ${lead() ? `<label class="field"><span>${T("Yang menalangi", "Paid by")}</span><select id="b-creditor">${activeOnly.map((x) => `<option value="${x.id}" ${x.id === (pre ? pre.creditor_id : m.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : "<div></div>"}</div>
      <label class="field"><span>${T("Rekening tujuan (kosongkan = pakai data rekening penalang)", "Destination account (empty = the payer's saved account)")}</span><input type="text" id="b-bank" maxlength="300" placeholder="${esc(m.bank || T("mis. BCA 1234567890 a.n. Budi", "e.g. BCA 1234567890, Budi"))}"/></label>
      <div class="group-title" style="margin-top:4px">${T("Anggota &amp; nominal", "Members &amp; amounts")} <button class="btn link" id="b-all">${T("Pilih semua", "Select all")}</button></div>
      <div class="card" style="box-shadow:none;background:var(--surface2)">
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-total" placeholder="Total (Rp)"/><button class="btn sm" id="b-split">${T("Bagi rata", "Split evenly")}</button></div>
        <label class="check" style="padding:0 0 6px"><input type="checkbox" id="b-incl"/><span>${T("Saya ikut menanggung (hitung saya dalam bagi rata)", "Include me in the even split")}</span></label>
        <div class="two" style="margin-bottom:8px"><input type="number" inputmode="numeric" id="b-each" placeholder="${T("Nominal sama per orang", "Same amount each")}"/><button class="btn sm" id="b-same">${T("Isi semua", "Fill all")}</button></div>
        <div id="b-members">${others.map((x) => `<div class="member-row"><input type="checkbox" data-mid="${x.id}" aria-label="${esc(x.name)}"/>
          <span class="ellipsis">${esc(x.name)}</span><input type="number" inputmode="numeric" data-amt="${x.id}" placeholder="0" aria-label="${T(`Nominal ${esc(x.name)}`, `Amount for ${esc(x.name)}`)}"/></div>`).join("")}</div>
        <div class="row between" style="padding-top:8px;border-top:1.5px solid var(--line)"><span class="meta">${T("Total tagihan", "Bill total")}</span><b id="b-sum">Rp0</b></div>
      </div>
      <button class="btn primary block" id="b-save">${T("Simpan &amp; kabari anggota", "Save &amp; notify members")}</button>`, (el) => {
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
        if (!total || !sel.length) return toast(T("Isi total dan pilih anggota dulu.", "Fill in the total and choose members first."));
        const each = Math.ceil(total / (sel.length + ($("#b-incl", el).checked ? 1 : 0)));
        sel.forEach((c) => (amt(c.dataset.mid).value = each)); sum();
      };
      $("#b-same", el).onclick = () => {
        const v = Number($("#b-each", el).value); const sel = checked();
        if (!v || !sel.length) return toast(T("Isi nominal dan pilih anggota dulu.", "Fill in the amount and choose members first."));
        sel.forEach((c) => (amt(c.dataset.mid).value = v)); sum();
      };
      $("#b-save", el).onclick = () => act(async () => {
        const items = checked().map((c) => ({ debtor_id: c.dataset.mid, amount: Number(amt(c.dataset.mid).value) }));
        if (items.some((i) => !(i.amount > 0))) throw new Error(T("Ada anggota terpilih yang nominalnya masih kosong.", "A selected member has no amount."));
        await api("bills.create", {
          kind: $("#b-kind", el).value, title: $("#b-title", el).value, description: $("#b-desc", el).value,
          due_date: $("#b-due", el).value, bank_info: $("#b-bank", el).value,
          creditor_id: $("#b-creditor", el) ? $("#b-creditor", el).value : undefined, items,
        });
        hapticN("success"); closeSheet(); toast(T("Tagihan dibuat & anggota dikabari", "Bill created & members notified"));
        state.moneySeg = "managed"; await reloadAll("bills");
      });
    });
  }

  // =====================================================================
  // RESOLUSI: tulis sendiri → submit → pool → tetapkan
  // =====================================================================
  const RES_STAGE = {
    none: { label: T("Belum mulai", "Not started"), cls: "" }, draft: { label: T("Masih menulis", "Still writing"), cls: "warn" },
    submitted: { label: T("Sudah submit", "Submitted"), cls: "accent" }, final: { label: T("Sudah ditetapkan", "Finalised"), cls: "ok" },
  };
  RENDER.resolutions = () => {
    const d = state.resolutions, pool = state.resPool;
    const stage = d.stage, mine = d.mine;
    const years = [thisYear - 1, thisYear, thisYear + 1];
    const step = stage === "draft" ? (mine.length ? 1 : 0) : stage === "submitted" ? 2 : 3;
    const steps = [T("Tulis", "Write"), "Submit", T("Lihat pool", "Browse pool"), T("Tetapkan", "Finalise")];
    const done = d.counts.submitted + d.counts.final, total = d.board.length;
    if (stage === "draft" && state.resSeg === "pool") state.resSeg = "mine";
    let h = `<div class="row between" style="margin:6px 2px 12px"><div class="title hfont" style="font-size:18px">${T(`Resolusi ${d.year}`, `${d.year} resolutions`)} <span class="pill">${T("Fitur tambahan", "Extra feature")}</span></div>
      <select id="res-year" style="width:auto;padding:6px 10px" aria-label="${T("Tahun", "Year")}">${years.map((y) => `<option ${y === d.year ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      <div class="card"><div class="stepper">${steps.map((s, i) => `<div class="st ${i < step || stage === "final" ? "done" : i === step ? "now" : ""}"><span>${i < step || stage === "final" ? "✓" : i + 1}</span>${s}</div>`).join("")}</div>
      <div class="meta" style="margin-top:10px">${
        stage === "draft" ? T(`Tulis resolusimu sendiri dulu (minimal ${d.min_submit}). Isinya pribadi. Setelah submit, kamu bisa melihat pool resolusi teman-teman tanpa nama untuk inspirasi.`, `Write your own first (at least ${d.min_submit}). They stay private. After you submit, you can browse friends' resolutions, without names, for inspiration.`)
        : stage === "submitted" ? T("Lihat pool, ambil yang menginspirasi, rapikan, lalu tetapkan. Sampai ditetapkan, resolusimu masih bisa diubah.", "Browse the pool, take what inspires you, tidy up, then finalise. You can edit until then.")
        : T("Resolusimu sudah ditetapkan. Centang yang tercapai sepanjang tahun.", "Your resolutions are final. Tick them off through the year.")}</div>
      <div class="meta" style="margin-top:6px">${T(`<b>${done} dari ${total}</b> anggota sudah submit.`, `<b>${done} of ${total}</b> members have submitted.`)}</div></div>
      <div class="seg"><button data-rseg="mine" class="${state.resSeg === "mine" ? "active" : ""}">${T(`Punyaku (${mine.length})`, `Mine (${mine.length})`)}</button>
      <button data-rseg="pool" class="${state.resSeg === "pool" ? "active" : ""}">${stage === "draft" ? "🔒 " : ""}Pool</button>
      <button data-rseg="status" class="${state.resSeg === "status" ? "active" : ""}">Status ${done}/${total}</button></div>`;

    if (state.resSeg === "mine") {
      const editable = stage !== "final";
      if (stage === "final") {
        const ok = mine.filter((r) => r.done).length;
        h += `<div class="meta" style="margin:0 4px 12px">${T(`${ok} dari ${mine.length} tercapai`, `${ok} of ${mine.length} achieved`)}</div>`;
      }
      h += CATS.map((c) => {
        const items = mine.filter((r) => r.category === c.key);
        if (!editable && !items.length) return "";
        return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}</div>
          ${items.map((r) => `<div class="res-item">${stage === "final" ? `<input type="checkbox" data-act="res-done" data-id="${r.id}" ${r.done ? "checked" : ""} aria-label="${T("Tercapai", "Achieved")}"/>` : ""}
            <div class="grow"><div class="pre ${r.done ? "strike" : ""}">${esc(r.content)}</div>${r.adopted ? `<div class="meta">${T("✨ dari pool", "✨ from the pool")}</div>` : ""}</div>
            ${editable ? `<button class="btn link" data-act="res-edit" data-id="${r.id}">${T("Ubah", "Edit")}</button>` : ""}</div>`).join("")}
          ${editable && items.length < d.max_per_cat ? `<div class="add-row"><input type="text" maxlength="500" placeholder="${T("Tulis resolusi…", "Write a resolution…")}" data-newres="${c.key}" aria-label="${T(`Resolusi ${c.label}`, `${c.label} resolution`)}"/>
            <button class="btn sm" data-act="res-add" data-cat="${c.key}">${T("Tambah", "Add")}</button></div>` : ""}</div>`;
      }).join("");
      if (stage === "draft") {
        const short = d.min_submit - mine.length;
        h += `<button class="btn primary block" data-act="res-submit" data-fx="stamp" ${short > 0 ? "disabled" : ""}>${T(`Submit resolusi (${mine.length})`, `Submit resolutions (${mine.length})`)}</button>
          ${short > 0 ? `<div class="meta" style="text-align:center;margin-top:8px">${T(`Tulis ${short} lagi untuk bisa submit.`, `Write ${short} more to submit.`)}</div>` : ""}`;
      } else if (stage === "submitted") {
        h += `<button class="btn primary block" data-act="res-final" data-fx="stamp">${T(`Tetapkan jadi resolusi ${d.year}`, `Finalise for ${d.year}`)}</button>`;
      } else {
        h += `<div style="text-align:center;margin-top:8px"><button class="btn link" data-act="res-reopen">${T("Ubah lagi", "Edit again")}</button></div>`;
      }
    } else if (state.resSeg === "pool") {
      if (!pool) h += `<div class="loading">${T("Memuat…", "Loading…")}</div>`;
      else if (pool.locked) h += `<div class="card empty"><div class="big">⏳</div>${T(`Pool terbuka setelah minimal ${pool.need} orang submit (sekarang ${pool.submitted}). Ini supaya isi resolusi tidak bisa ditebak penulisnya.`, `The pool opens once at least ${pool.need} people submit (now ${pool.submitted}), so nobody can guess who wrote what.`)}</div>`;
      else {
        h += `<div class="meta" style="margin:0 4px 12px">${T("Resolusi teman-teman yang sudah submit, tanpa nama.", "Submitted resolutions from friends, without names.")} ${pool.can_adopt ? T("Ambil yang menginspirasi ke daftarmu, nanti masih bisa kamu ubah.", "Add the ones that inspire you; you can edit them later.") : T("Tekan 'Ubah lagi' di Punyaku kalau mau mengambil lagi.", "Tap 'Edit again' under Mine to add more.")}</div>`;
        if (!pool.items.length) h += `<div class="card empty">${T("Belum ada resolusi lain di pool.", "No other resolutions in the pool yet.")}</div>`;
        h += CATS.map((c) => {
          const items = pool.items.filter((r) => r.category === c.key);
          if (!items.length) return "";
          return `<div class="card"><div class="cat-head"><span class="ico">${c.ico}</span>${c.label}<span class="meta" style="margin-left:auto">${items.length}</span></div>
            ${items.map((r) => `<div class="res-item"><div class="grow"><div class="pre">${esc(r.content)}</div>
                ${r.adopt_count ? `<div class="meta">${T(`diambil ${r.adopt_count} orang`, `taken by ${r.adopt_count}`)}</div>` : ""}</div>
                ${r.adopted_by_me ? `<span class="pill ok">${T("Sudah diambil", "Taken")}</span>` : pool.can_adopt ? `<button class="btn sm" data-act="res-adopt" data-id="${r.id}">${T("+ Ambil", "+ Take")}</button>` : ""}</div>`).join("")}</div>`;
        }).join("");
      }
    } else {
      const order = ["final", "submitted", "draft", "none"];
      h += `<div class="card flat">${[...d.board].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || a.name.localeCompare(b.name))
        .map((m) => `<div class="li row between">${av(m.name)}<div class="title grow">${esc(m.name)}${m.id === me().id ? T(" (kamu)", " (you)") : ""}</div><span class="pill ${RES_STAGE[m.stage].cls}">${RES_STAGE[m.stage].label}</span></div>`).join("")}</div>
        <div class="meta" style="margin:0 4px">${T("Yang terlihat hanya tahapnya. Isi resolusi tetap pribadi.", "Only the stage is visible. The content stays private.")}</div>`;
      if (d.can_nudge && d.counts.none + d.counts.draft > 0) h += `<button class="btn block" data-act="res-nudge" style="margin-top:16px">${T(`🔔 Ingatkan ${d.counts.none + d.counts.draft} yang belum submit`, `🔔 Remind ${d.counts.none + d.counts.draft} who haven't submitted`)}</button>`;
    }
    return h;
  };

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
    const row = (m) => `<div class="li row clickable" data-act="member" data-id="${m.id}" data-fx="shine">${av(m.name)}
        <div class="grow"><div class="title ellipsis">${esc(m.name)}${m.id === me().id ? T(" (kamu)", " (you)") : ""}</div>
          <div class="meta">${m.username ? "@" + esc(m.username) + " · " : ""}${m.bot_started ? T("notifikasi aktif", "notifications on") : '<span class="late">' + T("belum /start bot", "hasn't started the bot") + '</span>'}</div></div>
        <span class="meta">›</span></div>`;
    let h = `<button class="btn block" data-act="send-reminders" style="margin-bottom:14px">${T("🔔 Kirim pengingat sekarang", "🔔 Send reminders now")}</button>
      <div class="meta" style="margin:2px 2px 8px">${T("DL & CT melihat semua aktivitas. DM & Probation hanya melihat data miliknya.", "DL & CT see all activity. DM & Probation only see their own.")} ${me().role === "ct" ? T(" Core Team bisa mengatur DM dan Probation.", " Core Team can manage DM and Probation.") : ""} ${T("Ketuk nama untuk detail.", "Tap a name for details.")}</div>`;
    if (pending.length) {
      h += `<div class="group-title">${T("Menunggu persetujuan", "Awaiting approval")} <span class="pill warn">${pending.length}</span></div><div class="card flat">${pending.map((m) => `<div class="li">
        <div class="title">${esc(m.name)}</div><div class="meta">${m.username ? "@" + esc(m.username) : T("tanpa username", "no username")} · Telegram ID ${m.telegram_id}</div>
        <div class="actions"><button class="btn primary sm" data-act="approve" data-id="${m.id}" data-accept="1" data-fx="stamp">${T("✅ Terima (Probation)", "✅ Accept (Probation)")}</button>
          <button class="btn sm" data-act="approve" data-id="${m.id}" data-accept="0" data-fx="shake">${T("Tolak", "Decline")}</button></div></div>`).join("")}</div>`;
    }
    h += order.map((r) => {
      const list = active.filter((m) => m.role === r);
      if (!list.length) return "";
      return `<div class="group-title">${label[r]} <span class="pill">${list.length}</span></div><div class="card flat">${list.map(row).join("")}</div>`;
    }).join("");
    if (inactive.length) h += `<div class="group-title">${T("Nonaktif", "Inactive")} <span class="pill">${inactive.length}</span></div><div class="card flat">${inactive.map(row).join("")}</div>`;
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
      <div class="pills"><span class="pill accent">${esc(ROLE[m.role])}</span>${m.status !== "active" ? `<span class="pill danger">${m.status === "pending" ? T("Menunggu persetujuan", "Awaiting approval") : T("Nonaktif", "Inactive")}</span>` : ""}
        ${m.bot_started ? '<span class="pill ok">' + T("Notifikasi aktif", "Notifications on") + '</span>' : '<span class="pill warn">' + T("Belum /start bot", "Hasn't started the bot") + '</span>'}</div>
      <div class="metrics" style="margin:12px 0">
        <div class="metric" style="cursor:default"><div class="k">${T("Belum ditransfer", "Not paid yet")}</div><div class="v">${rp(unpaid.reduce((a, i) => a + Number(i.amount), 0))}</div></div>
        <div class="metric" style="cursor:default"><div class="k">${T(`Hadir ${d.attendance.length} acara terakhir`, `Attended, last ${d.attendance.length} events`)}</div><div class="v">${hadir}/${d.attendance.length}</div></div>
      </div>
      ${d.outstanding.length ? `<div class="group-title">Outstanding</div>${d.outstanding.map((i) => `<div class="row between" style="padding:4px 0"><span class="ellipsis">${esc(i.title)}</span><span><b>${rp(i.amount)}</b> ${i.status === "submitted" ? '<span class="pill warn">' + T("cek bukti", "check proof") + '</span>' : ""}</span></div>`).join("")}` : ""}
      ${d.duties.length ? `<div class="group-title">${T("Tugas mendatang", "Upcoming duties")}</div>${d.duties.map((t) => `<div class="row between" style="padding:4px 0"><span>${esc(dutyName(t.role))} · ${esc(t.event)}</span>${dutyPill(t.status)}</div>`).join("")}` : ""}
      ${d.attendance.length ? `<div class="group-title">${T("Kehadiran", "Attendance")}</div><div class="meta">${d.attendance.map((a) => `${a.status === "hadir" ? "✅" : a.status === "tidak" ? "❌" : "·"} ${fmt(a.starts_at, false)}`).join(" &nbsp; ")}</div>` : ""}
      ${canManage && m.status === "active" ? `${T(`<div class="group-title">Peran</div>`, `<div class="group-title">Role</div>`)}<div class="chips">${["dl", "ct", "dm", "probation"].map((r) =>
        `<button class="chip" data-role="${r}" aria-pressed="${m.role === r}" ${allowed.includes(r) ? "" : "disabled"}>${ROLE[r]}</button>`).join("")}</div>` : ""}
      ${me().role === "ct" && ["dl", "ct"].includes(m.role) && !isMe ? `<div class="meta" style="margin-top:10px">${T("Peran DL/CT hanya bisa diubah oleh Date Leader.", "Only the Date Leader can change DL/CT roles.")}</div>` : ""}
      ${canManage && m.status === "active" ? `<button class="btn danger block" id="m-off" style="margin-top:18px">${T("Nonaktifkan (riwayat tetap tersimpan)", "Deactivate (history is kept)")}</button>` : ""}
      ${canManage && m.status === "inactive" ? `<button class="btn block" id="m-on" style="margin-top:18px">${T("Aktifkan lagi", "Reactivate")}</button>` : ""}`, (el) => {
      $$("[data-role]", el).forEach((b) => (b.onclick = () => act(async () => {
        await api("members.set_role", { id, role: b.dataset.role });
        hapticN("success"); closeSheet(); toast(T("Peran diperbarui", "Role updated")); await reloadAll("team");
      })));
      const off = $("#m-off", el);
      if (off) off.onclick = () => act(() => deactivateSheet(m));
      const on = $("#m-on", el);
      if (on) on.onclick = () => act(async () => { await api("members.set_status", { id, status: "active" }); closeSheet(); toast(T("Aktif lagi", "Active again")); await reloadAll("team"); });
    }, m.name);
  }

  /** Sebelum menonaktifkan: tampilkan yang masih terbuka atas namanya. */
  async function deactivateSheet(m) {
    const o = await api("members.obligations", { id: m.id }), none = !o.duties.length && !o.owes.count && !o.owed.count && !o.claims.count;
    const li = (t, d) => `<div class="li"><div class="title">${t}</div><div class="meta">${d}</div></div>`;
    openSheet(T(`Nonaktifkan ${m.name}?`, `Deactivate ${m.name}?`), `
      <div class="meta" style="margin-bottom:12px">${T("Dia tidak bisa membuka app dan tidak dapat pengingat. Riwayatnya tetap tersimpan.", "They won't be able to open the app or get reminders. Their history is kept.")}</div>
      ${none ? `<div class="card empty">${T("Tidak ada tugas, hutang, atau klaim yang masih terbuka.", "No open duties, debts or claims.")}</div>` : `<div class="group-title">${T("Masih terbuka atas namanya", "Still open in their name")}</div><div class="card flat">
        ${o.duties.map((d) => li(esc(dutyName(d.role)), `${esc(d.event)} · ${fmt(d.starts_at)}. ${T("Akan ditandai kosong, dan DL/CT dikabari.", "Will be marked open, and DL/CT are told.")}`)).join("")}
        ${o.owes.count ? li(T(`Belum membayar ${rp(o.owes.total)}`, `Owes ${rp(o.owes.total)}`), T(`${o.owes.count} tagihan. Tetap tercatat, tetapi dia tidak bisa membayar lewat app.`, `${o.owes.count} bills. They stay on record, but they can't pay through the app.`)) : ""}
        ${o.owed.count ? li(T(`Belum menerima ${rp(o.owed.total)}`, `Is owed ${rp(o.owed.total)}`), T(`${o.owed.count} tagihan, ${o.owed.to_approve} menunggu approve. Date Leader yang memutuskan transfernya.`, `${o.owed.count} bills, ${o.owed.to_approve} awaiting approval. The Date Leader decides those transfers.`)) : ""}
        ${o.claims.count ? li(T(`Klaim kas ${rp(o.claims.total)}`, `Fund claims ${rp(o.claims.total)}`), T(`${o.claims.count} klaim belum selesai.`, `${o.claims.count} claims not finished.`)) : ""}</div>`}
      <button class="btn danger block" id="m-off-go" style="margin-top:18px">${T("Nonaktifkan", "Deactivate")}</button>`, (el) => {
      $("#m-off-go", el).onclick = () => act(async () => { await api("members.set_status", { id: m.id, status: "inactive" }); hapticN("success"); closeSheet(); toast(T("Dinonaktifkan", "Deactivated")); state.duties = null; await reloadAll("team", "home"); });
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

    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT" || (el.tagName === "LABEL")) return;
    if (act.busy) return;
    const { act: a, id } = el.dataset;
    switch (a) {
      case "copy": return copy(el.dataset.text);
      case "absen": return openLink(el.dataset.url);
      case "theme":
        applyTheme(el.dataset.key); if (state.home) rerender(); monoEmoji(document.body); // beranda & kepala halaman tema Apple berbeda susunannya
        $$("#menu [data-act=theme]").forEach((c) => c.setAttribute("aria-pressed", c === el));
        return act(() => api("profile.update", { theme: el.dataset.key }), () => { me().theme = el.dataset.key; });
      case "lang": return setLang(el.dataset.key);
      case "enable-notif":
        return act(async () => {
          await new Promise((res) => { try { TG.requestWriteAccess(() => res()); } catch (_) { res(); } });
          const r = await api("bot.ping");
          toast(r.ok ? T("Notifikasi aktif. Cek chat bot.", "Notifications are on. Check the bot chat.") : T("Belum bisa kirim. Buka chat bot lalu ketik /start.", "Can't message you yet. Open the bot chat and type /start."));
          await reloadAll("home"); closeMenu();
        });
      case "birthdays": return act(birthdaySheet);
      case "attendance": return attendanceSheet(id, el.dataset.group);
      case "avatar": return me() && !state.home.gate ? avatarSheet() : null;
      case "edit-bank": return profileSheet();
      case "rsvp": {
        let reason = null;
        if (el.dataset.status === "tidak" && el.dataset.ask) {
          reason = await promptBox(T("Alasan tidak bisa hadir (opsional, hanya terlihat DL/CT):", "Why can't you come? (optional, only DL/CT see it)"), { title: T("Tidak bisa hadir", "Can't make it"), ok: T("Kirim", "Send") });
          if (reason === null) return;
        }
        return act(async () => {
          const r = await api("rsvp.set", { event_id: id, status: el.dataset.status, reason });
          hapticN("success");
          await settled("unconfirmed", id, "home", ...(state.tab === "events" ? ["events"] : []));
          const link = r.absen_url || CFG.myjpccUrl, drop = r.dropped || [], still = (r.still_declined || []).map((d) => dutyName(d.role)).join(", ");
          if (drop.length) {
            state.duties = null; const names = drop.map((d) => dutyName(d.role)).join(", ");
            if (await confirmBox(T(`Tercatat tidak hadir. Tugasmu (${names}) ikut dikosongkan dan DL/CT sudah dikabari. Mau minta seseorang menggantikan sekarang?`, `You're marked as not going. Your duty (${names}) is now open and DL/CT have been told. Ask someone to take over now?`))) return void (await swapSheet(drop[0].id));
            return;
          }
          if (still) toast(T(`Tercatat hadir. Tugasmu (${still}) masih "Tidak bisa"; ubah di tab Jadwal kalau jadi bisa.`, `You're marked as going. Your duty (${still}) still says "Can't make it"; change it in the Duties tab if you can.`));
          if (el.dataset.status === "hadir" && link && (await confirmBox(T("Tercatat hadir ✅\nLanjut isi absen di myJPCC sekarang?", "You're marked as going ✅\nCheck in on myJPCC now?")))) openLink(link);
          else if (!still) toast(el.dataset.status === "hadir" ? T("Tercatat hadir ✅", "You're marked as going ✅") : T("Tercatat tidak hadir", "You're marked as not going"));
        });
      }
      case "duty-yes":
        return act(async () => {
          await api("duties.respond", { duty_id: id, status: "confirmed" });
          hapticN("success"); toast(T("Siap, tugas dikonfirmasi 👍", "Duty confirmed 👍"));
          await settled("dutiesPending", id, "home", "duties");
        });
      case "duty-no": {
        const reason = await promptBox(T("Kenapa tidak bisa? (opsional, untuk DL/CT supaya bisa cari pengganti)", "Why not? (optional, helps DL/CT find a replacement)"), { title: T("Tidak bisa bertugas", "Can't do the duty"), ok: T("Kirim", "Send") });
        if (reason === null) return;
        return act(async () => {
          await api("duties.respond", { duty_id: id, status: "declined", reason });
          toast(T("Tercatat. DL/CT dikabari untuk cari pengganti.", "Noted. DL/CT have been told to find a replacement.")); await settled("dutiesPending", id, "home", "duties");
        });
      }
      case "ask-yes": case "ask-no": {
        const yes = a === "ask-yes";
        if (!yes && !(await confirmBox(T("Tidak bisa menggantikan? Yang meminta akan dikabari.", "Can't take over? The person who asked will be told.")))) return;
        return act(async () => {
          const r = await api("duties.swap_answer", { id, accept: yes });
          hapticN("success"); state.duties = null;
          toast(!r.changed ? T("Permintaan ini sudah diproses", "This request was already handled") : yes ? T("Tugasnya pindah ke kamu 👍", "The duty is yours now 👍") : T("Tercatat tidak bisa. Yang meminta sudah dikabari.", "Noted. The person who asked has been told."));
          await settled("swapAsks", id, "home", "duties");
        });
      }
      case "chat": return act(() => chatSheet(id));
      case "swap": return act(() => swapSheet(id));
      case "swap-cancel":
        if (!(await confirmBox(T("Batalkan permintaan pengganti ini?", "Cancel this replacement request?")))) return;
        return act(async () => { const r = await api("duties.swap_cancel", { id }); toast(r.changed ? T("Permintaan dibatalkan", "Request cancelled") : T("Permintaan sudah diproses", "Request already handled")); await reloadAll("duties", "home"); });
      case "faq": return faqSheet();
      case "new-duty": return act(() => dutySheet(null, el.dataset.event));
      case "edit-duty": return act(() => dutySheet(state.duties.duties.find((d) => d.id === id)));
      case "delete-duty":
        if (!(await confirmBox(T("Hapus jadwal tugas ini beserta chat-nya?", "Delete this duty and its chat?")))) return;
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
        if (!accept && !(await confirmBox(T("Tandai belum masuk? Hutangnya dibuka lagi dan pengirim diminta cek ulang.", "Mark as not received? The debt reopens and the sender is asked to check.")))) return;
        return act(async () => {
          await api("payments.decide", { id, accept });
          hapticN(accept ? "success" : "warning");
          closeSheet(); toast(accept ? T("Approved. Hutangnya selesai.", "Approved. The debt is settled.") : T("Hutang dibuka lagi", "Debt reopened"));
          await reloadAll("home", "bills");
        });
      }
      case "mark-paid":
        if (!(await confirmBox(T("Tandai lunas karena dibayar tunai (tanpa bukti transfer)?", "Mark as paid in cash (no transfer proof)?")))) return;
        return act(async () => { await api("items.mark_paid", { id }); hapticN("success"); toast(T("Tercatat lunas (tunai)", "Marked as paid (cash)")); await reloadAll("home", "bills"); });
      case "new-receipt": closeSheet(); return act(receiptSheet);
      case "delete-bill":
        if (!(await confirmBox(T("Hapus tagihan ini? Semua yang ditagih akan hilang dari daftar.", "Delete this bill? It disappears for everyone charged.")))) return;
        return act(async () => { await api("bills.delete", { id }); await reloadAll("bills", "home"); });
      case "new-bill": closeSheet(); return act(newBillSheet);
      case "new-split": closeSheet(); return act(() => splitSheet());
      case "draft-review": return act(async () => draftReviewSheet((await api("drafts.get", { id })).draft));
      case "draft-answer": return act(() => answerSheet(id));
      case "draft-cancel":
        if (!(await confirmBox(T("Batalkan tagihan ini?", "Cancel this bill?")))) return;
        return act(async () => { await api("drafts.cancel", { id }); toast(T("Dibatalkan", "Cancelled")); await reloadAll("bills", "home"); });
      case "add": return addSheet();
      case "add-money": return moneySheet();
      case "my-duties": return openSheet(T("Tugasku", "My duties"), `<div class="card flat">${state.home.my_duties.map(myDutyRow).join("")}</div>`);
      case "add-bill": return billSheet();
      case "add-pay": closeSheet(); state.moneySeg = "pay"; return show("money");
      case "claim-new": return claimSheet();
      case "claim-edit": return claimSheet(state.kas.claims.find((c) => c.id === id));
      case "claim-review": return act(async () => claimReviewSheet(await api("claims.review", { id })));
      case "claim-pay": return payClaimSheet(state.kas.claims.find((c) => c.id === id));
      case "claim-img": return act(() => claimImage(id, el.dataset.which));
      case "kas-report": return act(() => reportSheet(el.dataset.month));
      case "claim-ok": return act(async () => { await api("claims.confirm", { id, accept: true }); hapticN("success"); toast(T("Klaim selesai", "Claim complete")); await reloadAll("bills", "home"); });
      case "claim-no":
        if (!(await confirmBox(T("Uangnya belum masuk? Pemegang kas akan diminta mengecek ulang.", "Money not received? The fund holder will be asked to check.")))) return;
        return act(async () => { await api("claims.confirm", { id, accept: false }); toast(T("Pemegang kas dikabari", "The fund holder has been told")); await reloadAll("bills", "home"); });
      case "claim-cancel":
        if (!(await confirmBox(T("Batalkan klaim ini?", "Cancel this claim?")))) return;
        return act(async () => { await api("claims.cancel", { id }); toast(T("Klaim dibatalkan", "Claim cancelled")); await reloadAll("bills", "home"); });
      case "toggle-att": state.openEvent = state.openEvent === id ? null : id; return rerender();
      case "toggle-past": state.showPast = !state.showPast; return rerender();
      case "new-event": return eventSheet(null, el.dataset.date);
      case "settings": return settingsSheet();
      case "plan-skip":
        if (!(await confirmBox(T("Tandai acara minggu ini libur? Pengingat perencanaan berhenti sampai minggu depan.", "Mark this week as off? Planning reminders stop until next week.")))) return;
        return act(async () => { await api("plan.skip", { target: el.dataset.date }); toast(T("Ditandai libur", "Marked as off")); await reloadAll("home"); });
      case "event-more": return eventMoreSheet(state.events.events.find((x) => x.id === id));
      case "edit-event": return eventSheet(state.events.events.find((x) => x.id === id));
      case "cancel-event": {
        if (!(await confirmBox(T("Batalkan acara ini? Yang hadir dan yang bertugas akan dikabari.", "Cancel this event? Those going and on duty will be told.")))) return;
        const reason = await promptBox(T("Alasan pembatalan (opsional, ikut dikirim ke yang hadir & bertugas):", "Reason (optional, sent to those going & on duty):"), { title: T("Batalkan acara", "Cancel event"), ok: T("Batalkan acara", "Cancel event") });
        if (reason === null) return;
        return act(async () => { await api("events.cancel", { id, reason }); await reloadAll("events", "home"); });
      }
      case "delete-event":
        if (!(await confirmBox(T("Hapus acara ini permanen? Jadwal tugasnya ikut terhapus.", "Permanently delete this event? Its duties are deleted too.")))) return;
        return act(async () => { await api("events.delete", { id }); await reloadAll("events", "home"); });
      case "res-add": {
        const input = view.querySelector(`[data-newres="${el.dataset.cat}"]`);
        if (!input.value.trim()) return input.focus();
        return act(async () => { await api("resolutions.save", { year: state.resYear, category: el.dataset.cat, content: input.value }); await reloadAll("resolutions"); });
      }
      case "res-edit": {
        const r = state.resolutions.mine.find((x) => x.id === id);
        return openSheet(T("Ubah resolusi", "Edit resolution"), `<label class="field"><textarea id="r-text" maxlength="500" ${T(`aria-label="Resolusi"`, `aria-label="Resolution"`)}>${esc(r.content)}</textarea></label>
          <button class="btn primary block" id="r-save">${T("Simpan", "Save")}</button><button class="btn danger block" id="r-del" style="margin-top:10px">${T("Hapus", "Delete")}</button>`, (s) => {
          $("#r-save", s).onclick = () => act(async () => { await api("resolutions.save", { id, content: $("#r-text", s).value }); closeSheet(); await reloadAll("resolutions"); });
          $("#r-del", s).onclick = () => act(async () => { await api("resolutions.delete", { id }); closeSheet(); await reloadAll("resolutions"); });
        });
      }
      case "res-adopt":
        return act(async () => { await api("resolutions.adopt", { id }); hapticN("success"); toast(T("Ditambahkan ke resolusimu", "Added to your resolutions")); await reloadAll("resolutions"); });
      case "res-submit":
        if (!(await confirmBox(T("Submit resolusimu? Setelah submit kamu bisa melihat pool resolusi teman-teman. Resolusimu masih bisa diubah sampai ditetapkan.", "Submit your resolutions? You can then browse the pool, and still edit yours until you finalise.")))) return;
        return act(async () => { await api("resolutions.submit", { year: state.resYear }); hapticN("success"); toast(T("Tersubmit. Pool terbuka 🎉", "Submitted. The pool is open 🎉")); state.resSeg = "pool"; await reloadAll("resolutions"); });
      case "res-final":
        if (!(await confirmBox(T(`Tetapkan ${state.resolutions.mine.length} resolusi ini untuk ${state.resYear}? Setelah ditetapkan, daftar dikunci (bisa dibuka lagi lewat 'Ubah lagi').`, `Finalise these ${state.resolutions.mine.length} resolutions for ${state.resYear}? The list is then locked (reopen it with 'Edit again').`)))) return;
        return act(async () => { await api("resolutions.finalize", { year: state.resYear }); hapticN("success"); toast(T("Resolusi ditetapkan 🙌", "Resolutions finalised 🙌")); state.resSeg = "mine"; await reloadAll("resolutions"); });
      case "res-reopen":
        if (!(await confirmBox(T("Buka lagi resolusimu untuk diubah? Statusmu di papan kembali menjadi 'Sudah submit' sampai kamu tetapkan lagi.", "Reopen your resolutions? Your status goes back to 'Submitted' until you finalise again.")))) return;
        return act(async () => { await api("resolutions.reopen", { year: state.resYear }); await reloadAll("resolutions"); });
      case "res-nudge":
        return act(async () => { const r = await api("resolutions.nudge", { year: state.resYear }); toast(T(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`, `Reminder sent to ${r.sent} of ${r.total}`)); });
      case "member": return act(() => memberSheet(id));
      case "approve":
        return act(async () => {
          const accept = el.dataset.accept === "1";
          await api("members.approve", { id, accept });
          hapticN(accept ? "success" : "warning"); toast(accept ? T("Diterima sebagai Probation", "Accepted as Probation") : T("Ditolak", "Rejected"));
          await reloadAll("team", "home");
        });
      case "send-reminders":
        return openSheet(T("Kirim pengingat sekarang", "Send reminders now"), `
          <div class="meta" style="margin-bottom:12px">${T("Dikirim ke semua anggota aktif yang punya hal untuk ditindaklanjuti: acara belum dikonfirmasi, tugas belum dijawab, dan acara hari ini. Anggota yang sudah beres tidak dikirimi apa pun. Jeda minimal 5 menit antar pengiriman.", "Sent to active members with something pending: unconfirmed events, unanswered duties and today's event. Everyone else gets nothing. Wait at least 5 minutes between sends.")}</div>
          <label class="mi check"><span>${T("Sertakan hutang &amp; bukti transfer", "Include debts &amp; transfer proofs")}</span><input type="checkbox" id="rm-money"/></label>
          <button class="btn primary block" id="rm-go" style="margin-top:14px">${T("Kirim sekarang", "Send now")}</button>`, (sh) => {
          $("#rm-go", sh).onclick = () => act(async () => {
            const r = await api("reminders.send", { money: $("#rm-money", sh).checked });
            hapticN("success"); closeSheet();
            toast(T(`Terkirim ke ${r.sent} orang · ${r.nothing_pending} sudah beres${r.failed ? ` · ${r.failed} gagal` : ""}${r.muted ? ` · ${r.muted} mute` : ""}`, `Sent to ${r.sent} · ${r.nothing_pending} all done${r.failed ? ` · ${r.failed} failed` : ""}${r.muted ? ` · ${r.muted} muted` : ""}`));
          });
        });
      case "nudge-event":
        if (!(await confirmBox(T(`Kirim pengingat sekarang ke ${el.dataset.n} orang yang belum konfirmasi?`, `Send a reminder now to ${el.dataset.n} people who haven't confirmed?`)))) return;
        return act(async () => { const r = await api("events.nudge", { id }); toast(T(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`, `Reminder sent to ${r.sent} of ${r.total}`)); });
      case "nudge-bill":
        return act(async () => { const r = await api("bills.nudge", { id }); toast(T(`Pengingat terkirim ke ${r.sent} dari ${r.total} orang`, `Reminder sent to ${r.sent} of ${r.total}`)); });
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
        try { await api("profile.update", { notify_enabled: t.checked }); me().notify_enabled = t.checked; toast(t.checked ? T("Pengingat aktif", "Reminders on") : T("Pengingat dimatikan", "Reminders off")); }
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
    document.documentElement.lang = LANG;
    $("#menu-btn").setAttribute("aria-label", "Menu"); $("#fab").setAttribute("aria-label", T("Tambah", "Add")); $("#tabs").setAttribute("aria-label", T("Halaman", "Pages")); $(".sheet-head [data-close]").setAttribute("aria-label", T("Tutup", "Close"));
    if (!TG || !TG.initData) {
      $("#who-name").textContent = "DATE-ssistant";
      $("#menu-btn").hidden = true;
      view.innerHTML = `<div class="card empty"><div class="big">🔒</div><b>${T("Buka lewat Telegram", "Open in Telegram")}</b><br>${T(`DATE-ssistant hanya bisa dibuka dari bot Telegram komunitas (tombol <i>Buka App</i>), supaya login otomatis pakai akun Telegram-mu.`, `DATE-ssistant only opens from the community's Telegram bot (the <i>Buka App</i> button), so you're signed in with your Telegram account.`)}</div>`;
      return;
    }
    TG.ready(); TG.expand();
    if (!store.get("date_lang")) try { TG.CloudStorage.getItem("lang", (err, v) => { if (!err && v === "en" && !store.get("date_lang")) { store.set("date_lang", v); location.reload(); } }); } catch (_) { /* noop */ }
    try { TG.BackButton.onClick(() => { if (!$("#sheet").hidden) closeSheet(); }); } catch (_) { /* noop */ }
    if (!CFG.apiUrl || CFG.apiUrl.includes("<PROJECT_REF>")) { view.innerHTML = `<div class="card empty">${T("config.js belum diisi (apiUrl).", "config.js is missing apiUrl.")}</div>`; return; }
    try {
      await load.home();
      applyTheme(me().theme);
      if (state.home.gate) { // belum disetujui / nonaktif: tidak ada data yang ditampilkan
        $("#tabs").hidden = true; $("#menu-btn").hidden = true;
        $("#who-name").textContent = me().name; $("#who-role").textContent = "";
        view.innerHTML = state.home.gate === "pending"
          ? `<div class="card empty"><div class="big">⏳</div><b>${T("Menunggu persetujuan", "Awaiting approval")}</b><br>${T("Pendaftaranmu sudah masuk. Date Leader / Core Team akan menyetujui, lalu kamu dapat pesan di bot. Setelah itu buka app lagi.", "We've got your registration. Once the Date Leader / Core Team approves it, the bot messages you. Then open the app again.")}</div>`
          : `<div class="card empty"><div class="big">🔒</div><b>${T("Akun tidak aktif", "Account inactive")}</b><br>${T("Hubungi Date Leader kalau ini keliru.", "Contact the Date Leader if this is a mistake.")}</div>`;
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
