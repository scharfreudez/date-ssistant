// Command bot: /hadir /jadwal /absen_myjpcc /tagihan /klaim /bayar /saldo_kas /bantuan.
// Semua penyimpanan lewat handler yang sama dengan aplikasi (api.ts), jadi aturan & pemeriksaannya identik. Tanpa AI.
import { handlers } from "./api.ts";
import {
  absenLink, db, dutyButtons, type EventRow, HttpError, isLead, KIND_LABEL, type Member, must, rsvpButtons, sendTo, whereLine,
} from "./core.ts";
import { fromText, amount as readAmount } from "./split.ts";
import { type NameMember, resolveNames } from "./schedule.ts";
import { esc, fmtDateTime, openAppButton, rupiah, tgFile } from "./telegram.ts";

/** Telegram hanya menerima huruf kecil, angka, dan garis bawah pada nama command. */
export const COMMANDS = [
  { command: "hadir", description: "Konfirmasi hadir di acara terdekat" },
  { command: "jadwal", description: "Acara dan tugas saya" },
  { command: "absen_myjpcc", description: "Link absen myJPCC" },
  { command: "tagihan", description: "Buat tagihan patungan dari teks" },
  { command: "klaim", description: "Klaim pengeluaran ke uang kas" },
  { command: "bayar", description: "Bayar tagihan dan kirim bukti transfer" },
  { command: "saldo_kas", description: "Saldo dan ringkasan kas bulan ini" },
  { command: "bantuan", description: "Daftar command dan cara pakainya" },
];
type Btn = { text: string; callback_data?: string; url?: string };
// deno-lint-ignore no-explicit-any
type Data = Record<string, any>;
type Flow = "tagihan" | "klaim" | "bayar";
type Issue = { level: "error" | "warn"; text: string };
const kb = (rows: unknown[][]) => ({ inline_keyboard: rows.filter((r) => r.length) });
const cut = (s: string, n = 40) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
// deno-lint-ignore no-explicit-any
const call = (action: string, me: Member, body: Data = {}): Promise<any> => handlers[action](me, body);

// ---------- sesi percakapan ----------
async function getSession(me: Member): Promise<{ flow: Flow; step: string; data: Data } | null> {
  const s = must(await db.from("bot_sessions").select("*").eq("member_id", me.id).maybeSingle()) as { flow: Flow; step: string; data: string; updated_at: string } | null;
  if (!s || Date.now() - new Date(s.updated_at).getTime() > 3600e3) return null;
  return { flow: s.flow, step: s.step, data: JSON.parse(s.data) };
}
const setSession = async (me: Member, flow: Flow, step: string, data: Data = {}) =>
  void must(await db.from("bot_sessions").upsert({ member_id: me.id, flow, step, data: JSON.stringify(data), updated_at: new Date().toISOString() }, { onConflict: "member_id" }));
export const endSession = async (me: Member) => void await db.from("bot_sessions").delete().eq("member_id", me.id);

const BATAL: Btn[] = [{ text: "Batal", callback_data: "x:batal" }];
const FORMAT = `<pre>Makan malam Bakmi GM
Dewi: 85.000 (Bakmi ayam, es teh)
Andi: 92.500 (Bakmi bakso, jus jeruk)
Total: 177.500</pre>`;

const upcoming = async (days: number) => must(await db.from("events").select("*").eq("status", "scheduled")
  .gte("starts_at", new Date(Date.now() - 4 * 3600e3).toISOString()).lte("starts_at", new Date(Date.now() + days * 864e5).toISOString()).order("starts_at")) as EventRow[];

export async function sendHelp(me: Member, intro = "") {
  await sendTo(me, `${intro}<b>Yang bisa kamu lakukan di sini</b>\n${COMMANDS.filter((c) => c.command !== "bantuan").map((c) => `/${c.command} ${esc(c.description)}`).join("\n")}\n\n` +
    `Ketuk salah satu command, atau ketik <b>/</b> untuk melihat daftarnya. Ketik /batal untuk berhenti di tengah jalan.\n\n` +
    `<b>Format /tagihan</b>\n${FORMAT}\nBaris pertama judul. Satu orang satu baris, pesanannya di dalam kurung. Kalau uangnya untuk orang lain, tambahkan baris <code>Transfer ke: Andi</code>.`,
    kb([openAppButton("Buka app")]));
}

async function hadir(me: Member) {
  const ev = (await upcoming(14)).filter((e) => new Date(e.starts_at).getTime() > Date.now()).slice(0, 3);
  if (!ev.length) return void await sendTo(me, "Belum ada acara dalam 2 minggu ke depan.");
  const mine = must(await db.from("rsvps").select("event_id,status").eq("member_id", me.id).in("event_id", ev.map((e) => e.id))) as { event_id: string; status: string }[];
  for (const e of ev) {
    const s = mine.find((r) => r.event_id === e.id)?.status;
    await sendTo(me, [`📅 <b>${esc(e.title)}</b>`, fmtDateTime(e.starts_at), whereLine(e), s ? `Jawabanmu sekarang: <b>${s === "hadir" ? "Hadir" : "Tidak bisa"}</b>` : "Kamu belum menjawab."].filter(Boolean).join("\n"), kb([rsvpButtons(e)]));
  }
}

async function jadwal(me: Member) {
  const ev = (await upcoming(35)).slice(0, 6);
  if (!ev.length) return void await sendTo(me, "Belum ada acara yang dijadwalkan.", kb([openAppButton("Buka app")]));
  const d = await call("duties.list", me) as { duties: { id: string; event_id: string; role: string; assignees: { name: string; status: string; me: boolean }[] }[] };
  const buttons: unknown[][] = [], ST: Record<string, string> = { confirmed: "siap", pending: "belum dikonfirmasi", declined: "tidak bisa" };
  const text = ev.map((e) => {
    const L = [`📅 <b>${esc(e.title)}</b> · ${KIND_LABEL[e.kind] ?? "Acara"}`, fmtDateTime(e.starts_at), whereLine(e)];
    for (const x of d.duties.filter((y) => y.event_id === e.id)) {
      const my = x.assignees.find((a) => a.me), rest = x.assignees.filter((a) => !a.me).map((a) => a.name);
      if (my) {
        L.push(`👉 Tugasmu: <b>${esc(x.role)}</b>${rest.length ? ` bareng ${esc(rest.join(", "))}` : ""} (${ST[my.status]})`);
        if (my.status === "pending" && buttons.length < 4) buttons.push(dutyButtons(x));
      } else if (isLead(me)) L.push(`${esc(x.role)}: ${x.assignees.map((a) => `${esc(a.name)} (${ST[a.status]})`).join(", ")}`);
    }
    return L.filter(Boolean).join("\n");
  }).join("\n\n");
  await sendTo(me, text, kb([...buttons, openAppButton("Detail & cari pengganti")]));
}

async function absen(me: Member) {
  const ev = (await upcoming(8)).find((e) => absenLink(e));
  if (!ev) return void await sendTo(me, "Link absen myJPCC belum diisi untuk acara terdekat. DL/CT mengisinya di acara tersebut.");
  await sendTo(me, `📝 <b>${esc(ev.title)}</b>\n${fmtDateTime(ev.starts_at)}`, kb([[{ text: "Absen di myJPCC", url: absenLink(ev)! }]]));
}

async function saldo(me: Member) {
  const r = await call("kas.report", me);
  const bulan = new Date(`${r.month}-15T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
  await sendTo(me, [`💰 <b>Saldo kas ${rupiah(r.closing)}</b>`, `${bulan}, dipegang ${esc(r.holder)}`, "", `Saldo awal: ${rupiah(r.opening)}`, `Uang masuk: ${rupiah(r.in)}`, `Uang keluar: ${rupiah(r.out)}`,
    ...(r.expenses.length ? ["", "<b>Pengeluaran bulan ini</b>", ...r.expenses.slice(-10).map((x: Data) => `• ${esc(x.title)}: ${rupiah(x.amount)}${x.over ? ` (${rupiah(x.over)} di atas budget)` : ""}`)] : []),
    ...(r.dues.length ? ["", ...r.dues.slice(0, 2).map((x: Data) => `${esc(x.title)}: ${x.paid} dari ${x.total} sudah bayar`)] : [])].join("\n"), kb([openAppButton("Lihat struk di app")]));
}

/** Hasil cek akhir + tombol. Yang masih salah tidak punya tombol jalankan. */
const verdict = (issues: Issue[]) => issues.length ? issues.map((i) => `${i.level === "error" ? "⛔ Harus diperbaiki" : "⚠️ Perlu dicek"}: ${esc(i.text)}`).join("\n") : "✅ Tidak ada yang dobel atau salah.";
const runButtons = (type: "t" | "c", id: string, review: { can_run: boolean; issues: Issue[] }): Btn[][] => [
  ...(review.can_run ? [[{ text: review.issues.length ? "Sudah saya cek, jalankan" : "✅ Jalankan", callback_data: `${type}:${id}:ok` }]] : []),
  [{ text: "Batalkan", callback_data: `${type}:${id}:no` }],
];

// ---------- /tagihan ----------
async function tagihanText(me: Member, text: string, data: Data) {
  let creditor = data.creditor_id ?? me.id;
  const keep: string[] = [];
  for (const l of text.split(/\r?\n/)) {
    const m = l.match(/^\s*(?:transfer|bayar|dibayar(?:kan)?)\s*ke\s*:?\s+(.+)$|^\s*penerima\s*:\s*(.+)$/i);
    if (!m) { keep.push(l); continue; }
    const name = (m[1] ?? m[2]).trim(), ms = must(await db.from("members").select("id,first_name,last_name,username,status")) as NameMember[];
    const al = must(await db.from("member_aliases").select("alias,member_id")) as { alias: string; member_id: string }[];
    const hit = /^saya$/i.test(name) ? { id: me.id } : resolveNames([name], ms, al).get(name);
    if (!hit) return void await sendTo(me, `Penerima “${esc(name)}” tidak dikenali. Samakan dengan nama di aplikasi, lalu kirim ulang.`, kb([BATAL]));
    creditor = hit.id;
  }
  const r = fromText(keep.join("\n"));
  let title = data.title as string | undefined;
  // Baris pertama tanpa nominal = judul
  const first = keep.find((l) => l.trim())?.trim();
  if (first && r.bad[0] === first) { title = first.replace(/^judul\s*:\s*/i, "").slice(0, 120); r.bad.shift(); }
  if (r.bad.length) return void await sendTo(me, `Baris ini tidak terbaca: “${esc(r.bad[0].slice(0, 80))}”.\nTulis nama, lalu nominal, lalu kirim ulang semuanya.\n${FORMAT}`, kb([BATAL]));
  if (!r.rows.length) return void await sendTo(me, `Belum ada nama dan nominal yang terbaca. Formatnya:\n${FORMAT}`, kb([BATAL]));
  if (!title) {
    await setSession(me, "tagihan", "judul", { ...data, text, creditor_id: creditor });
    return void await sendTo(me, "Tagihan ini untuk apa? Ketik judulnya, misalnya <i>Makan malam Bakmi GM</i>.", kb([BATAL]));
  }
  const { draft: d } = await call("drafts.save", me, { id: data.id ?? "", kind: "patungan", title, creditor_id: creditor, total: r.total ?? 0, rows: JSON.stringify(r.rows) });
  await setSession(me, "tagihan", "teks", { id: d.id, title, creditor_id: creditor });
  await sendTo(me, [`🧮 <b>Cek akhir: ${esc(d.title)}</b>`, `Transfer ke ${d.creditor_id === me.id ? "kamu" : esc(d.creditor_name)}. Masih ditahan, belum ada yang dikabari.`, "",
    ...d.review.rows.map((x: Data) => `• ${esc(x.member ?? x.name)}: ${rupiah(x.amount)}${x.detail ? ` (${esc(x.detail)})` : ""}${x.own ? " · tidak ditagih" : ""}${x.flag ? ` ⛔ ${esc(x.flag)}` : ""}`),
    `<b>Jumlah: ${rupiah(d.review.sum)}</b>`, "", verdict(d.review.issues), "", "Ada yang mau diubah? Kirim ulang teks lengkapnya."].join("\n").slice(0, 4000), kb(runButtons("t", d.id, d.review)));
}

// ---------- /klaim ----------
async function askEvent(me: Member) {
  const k = await call("kas.home", me), ev = (k.events as { id: string; title: string; starts_at: string }[]).slice(0, 5);
  if (!ev.length) {
    await setSession(me, "klaim", "judul", { category: "lain" });
    return void await sendTo(me, "Belum ada acara yang bisa dipilih. Ketik saja keperluannya, misalnya <i>Snack DATE 14 Jan</i>.", kb([BATAL]));
  }
  await setSession(me, "klaim", "acara", { category: "snack" });
  await sendTo(me, "Snack untuk acara yang mana?", kb([...ev.map((e) => [{ text: cut(`${e.title}, ${fmtDateTime(e.starts_at).split(",").slice(0, 2).join(",")}`, 50), callback_data: `e:${e.id}` }]), BATAL]));
}
async function askPayee(me: Member, data: Data) {
  await setSession(me, "klaim", "penerima", data);
  await sendTo(me, "Dibayarkan ke siapa?", kb([[{ text: "Rekening saya", callback_data: "y:self" }], [{ text: "Anggota lain", callback_data: "y:member" }], [{ text: "Rekening lain", callback_data: "y:other" }], BATAL]));
}
async function askReceipt(me: Member, data: Data) {
  await setSession(me, "klaim", "struk", data);
  await sendTo(me, "Terakhir, kirim <b>foto atau screenshot struknya</b> ke sini.", kb([BATAL]));
}
async function claimText(me: Member, step: string, text: string, data: Data) {
  if (step === "judul") {
    await setSession(me, "klaim", "nominal", { ...data, title: text.slice(0, 100) });
    return void await sendTo(me, "Berapa total di struk? Contoh: <code>185.000</code>", kb([BATAL]));
  }
  if (step === "nominal") {
    const v = readAmount(text);
    if (!v || v < 500) return void await sendTo(me, "Nominalnya belum terbaca. Ketik angkanya saja, contoh <code>185.000</code>.", kb([BATAL]));
    return void await askPayee(me, { ...data, amount: v });
  }
  if (step === "rekening") {
    const p = text.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    if (p.length < 3) return void await sendTo(me, "Tulis bank, nomor, dan nama, dipisah koma. Contoh:\n<code>BCA, 1234567890, Toko Kue Manis</code>", kb([BATAL]));
    return void await askReceipt(me, { ...data, payee: "other", payee_bank: p[0], payee_account: p[1], payee_name: p.slice(2).join(", ") });
  }
  await sendTo(me, step === "struk" ? "Kirim fotonya ya, bukan teks." : "Pilih salah satu tombol di atas, atau ketik /batal.", kb([BATAL]));
}
const form = async (o: Data, file: File) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.append(k, String(v ?? ""));
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  fd.append("hash", [...h].map((b) => b.toString(16).padStart(2, "0")).join("")); fd.append("file", file);
  return fd;
};

// ---------- /bayar ----------
type ToPay = { id: string; amount: number; status: string; detail?: string | null; creditor_id: string; creditor_name: string; bank: string | null; bill: { title: string } };
const unpaidOf = async (me: Member) => ((await call("bills.list", me)).toPay as ToPay[]).filter((i) => i.status === "unpaid");
async function bayar(me: Member) {
  const list = await unpaidOf(me);
  if (!list.length) return void await sendTo(me, "Tidak ada yang perlu dibayar 🎉");
  await setSession(me, "bayar", "pilih");
  const by = new Map<string, ToPay[]>();
  for (const i of list) by.set(i.creditor_id, [...(by.get(i.creditor_id) ?? []), i]);
  const rows: Btn[][] = [];
  for (const [cr, its] of by) if (its.length > 1) rows.push([{ text: cut(`Semua ke ${its[0].creditor_name}: ${rupiah(its.reduce((a, x) => a + x.amount, 0))}`, 60), callback_data: `b:${cr}:all` }]);
  for (const i of list.slice(0, 12)) rows.push([{ text: cut(`${i.bill.title}: ${rupiah(i.amount)}`, 60), callback_data: `b:${i.id}:one` }]);
  await sendTo(me, `<b>Mau bayar yang mana?</b>\n${list.map((i) => `• ${esc(i.bill.title)}: ${rupiah(i.amount)} ke ${esc(i.creditor_name)}${i.detail ? ` (${esc(i.detail)})` : ""}`).join("\n")}`.slice(0, 4000), kb([...rows, BATAL]));
}

/** Pesan biasa atau foto. true = sudah ditangani. */
// deno-lint-ignore no-explicit-any
export async function handleCommand(me: Member, msg: any): Promise<boolean> {
  const text = String(msg.text ?? msg.caption ?? "").trim();
  const m = text.match(/^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]+))?$/i), cmd = m?.[1].toLowerCase();
  try {
    if (cmd) {
      const had = await getSession(me);
      await endSession(me); // command baru selalu memulai dari awal
      switch (cmd) {
        case "hadir": await hadir(me); return true;
        case "jadwal": await jadwal(me); return true;
        case "absen_myjpcc": case "absen": await absen(me); return true;
        case "saldo_kas": case "saldo": case "kas": await saldo(me); return true;
        case "bayar": await bayar(me); return true;
        case "bantuan": case "help": await sendHelp(me); return true;
        case "batal": await sendTo(me, had ? "Oke, dibatalkan." : "Tidak ada yang sedang berjalan."); return true;
        case "tagihan":
          await setSession(me, "tagihan", "teks");
          if (m![2]) await tagihanText(me, m![2], {});
          else await sendTo(me, `Kirim pembagiannya dengan format ini:\n${FORMAT}\nBaris pertama judul. Masukkan juga bagianmu sendiri, kamu tidak akan ditagih.\nKalau uangnya untuk orang lain, tambahkan baris <code>Transfer ke: Andi</code>.`, kb([BATAL]));
          return true;
        case "klaim":
          await setSession(me, "klaim", "keperluan");
          await sendTo(me, "Klaim untuk apa?", kb([[{ text: "Snack DATE", callback_data: "g:snack" }], [{ text: "Kue ulang tahun", callback_data: "g:kue" }], [{ text: "Lainnya", callback_data: "g:lain" }], BATAL]));
          return true;
        default: return false;
      }
    }
    const s = await getSession(me);
    if (!s) return false;
    const wantsPhoto = (s.flow === "klaim" && s.step === "struk") || (s.flow === "bayar" && s.step === "bukti");
    if (msg.document && wantsPhoto) { await sendTo(me, "Kirim sebagai <b>foto</b>, bukan sebagai file, supaya ukurannya otomatis kecil."); return true; }
    if (msg.photo?.length) {
      if (!wantsPhoto) { await sendTo(me, "Fotonya belum diperlukan di langkah ini. Ikuti pertanyaan terakhir, atau ketik /batal."); return true; }
      const file = await tgFile(msg.photo[msg.photo.length - 1].file_id);
      if (!file) { await sendTo(me, "Fotonya gagal diambil. Coba kirim sekali lagi."); return true; }
      if (s.flow === "bayar") {
        const r = await call("payments.submit", me, await form({ item_ids: JSON.stringify(s.data.ids), note: msg.caption ?? "" }, file));
        await endSession(me);
        await sendTo(me, `✅ Bukti ${rupiah(r.amount)} terkirim ke ${esc(s.data.creditor_name)}. Kamu dikabari setelah dia menekan “sudah masuk”.`);
      } else {
        const { claim: c, review } = await call("claims.save", me, await form(s.data, file));
        await endSession(me);
        await sendTo(me, [`🧾 <b>Cek akhir klaim</b>`, `${esc(c.title)}: <b>${rupiah(c.amount)}</b>`, `Dibayarkan ke ${c.payee_self ? "rekeningmu" : esc(c.payee_label)}${c.bank ? ` (${esc(c.bank)})` : ""}`, "Masih ditahan, belum ada yang dikabari.", "", verdict(review.issues)].join("\n"), kb(runButtons("c", c.id, review)));
      }
      return true;
    }
    if (!text) return false;
    if (s.flow === "tagihan") {
      if (s.step === "judul") await tagihanText(me, s.data.text, { ...s.data, title: text.slice(0, 120) });
      else await tagihanText(me, text, s.data);
    } else if (s.flow === "klaim") await claimText(me, s.step, text, s.data);
    else await sendTo(me, s.step === "bukti" ? "Kirim foto atau screenshot bukti transfernya ya." : "Pilih salah satu tombol di atas, atau ketik /batal.", kb([BATAL]));
    return true;
  } catch (e) {
    if (!(e instanceof HttpError)) { console.error(e); await sendTo(me, "Ada kendala di server. Coba lagi sebentar."); return true; }
    await sendTo(me, `⛔ ${esc(e.message)}`, kb([openAppButton("Buka app")]));
    return true;
  }
}

/** Tombol dari command. Mengembalikan teks jawaban singkat, atau null bila bukan miliknya. clear = tombol lama dihapus. */
export async function handleCommandButton(me: Member, type: string, id: string, val: string | undefined): Promise<{ answer: string; clear: boolean } | null> {
  const ok = val === "ok", done = (answer = "Oke") => ({ answer, clear: true });
  if (type === "x") { await endSession(me); await sendTo(me, "Oke, dibatalkan."); return done("Dibatalkan"); }
  if (type === "t") {
    const s = await getSession(me);
    if (!ok) { await call("drafts.cancel", me, { id }); await endSession(me); await sendTo(me, "Tagihan dibatalkan. Tidak ada yang ditagih."); return done("Dibatalkan"); }
    const r = await call("drafts.run", me, { id, checked: true });
    if (s?.flow === "tagihan") await endSession(me);
    await sendTo(me, r.waiting ? `⏳ Terkirim ke ${esc(r.creditor_name)} untuk disetujui. Setelah itu baru yang lain ditagih.` : `✅ Tagihan terkirim ke ${r.count} orang.`);
    return done("Dijalankan ✅");
  }
  if (type === "p") {
    const r = await call("drafts.answer", me, { id, accept: ok });
    await sendTo(me, ok ? `✅ Tagihan terkirim ke ${r.count} orang.` : "Oke, dikembalikan ke yang menghitung untuk diperbaiki.");
    return done(ok ? "Disetujui ✅" : "Dikembalikan");
  }
  if (type === "c") {
    if (!ok) { await call("claims.cancel", me, { id }); await sendTo(me, "Klaim dibatalkan."); return done("Dibatalkan"); }
    await call("claims.run", me, { id, checked: true });
    await sendTo(me, "✅ Klaim masuk ke pemegang kas. Kamu dikabari setelah ditransfer.");
    return done("Dijalankan ✅");
  }
  if (!["g", "e", "y", "b"].includes(type)) return null;
  const s = await getSession(me);
  const stale = { answer: "Tombol ini sudah tidak berlaku. Mulai lagi dari command-nya.", clear: true };
  if (type === "g") {
    if (s?.flow !== "klaim" || s.step !== "keperluan") return stale;
    if (id === "snack") await askEvent(me);
    else {
      await setSession(me, "klaim", "judul", { category: id === "kue" ? "kue" : "lain" });
      await sendTo(me, id === "kue" ? "Siapa yang ulang tahun?" : "Untuk keperluan apa?", kb([BATAL]));
    }
    return done();
  }
  if (type === "e") {
    if (s?.flow !== "klaim" || s.step !== "acara") return stale;
    await setSession(me, "klaim", "nominal", { ...s.data, event_id: id });
    await sendTo(me, "Berapa total di struk? Contoh: <code>185.000</code>", kb([BATAL]));
    return done();
  }
  if (type === "y") {
    if (s?.flow !== "klaim" || s.step !== "penerima") return stale;
    if (id === "member") {
      const ps = ((await call("kas.home", me)).payees as { id: string; name: string; has_bank: boolean }[]).filter((p) => p.id !== me.id);
      if (!ps.length) return { answer: "Belum ada anggota lain.", clear: false };
      await sendTo(me, "Pilih penerimanya:", kb([...ps.slice(0, 40).map((p) => [{ text: p.has_bank ? cut(p.name) : `${cut(p.name)} (rekening belum diisi)`, callback_data: `y:${p.id}` }]), BATAL]));
    } else if (id === "other") {
      await setSession(me, "klaim", "rekening", s.data);
      await sendTo(me, "Tulis bank, nomor rekening, dan nama penerima, dipisah koma. Contoh:\n<code>BCA, 1234567890, Toko Kue Manis</code>", kb([BATAL]));
    } else await askReceipt(me, { ...s.data, payee: id });
    return done();
  }
  if (s?.flow !== "bayar") return stale;
  const its = (await unpaidOf(me)).filter((i) => val === "all" ? i.creditor_id === id : i.id === id);
  if (!its.length) return { answer: "Tagihan ini sudah dibayar atau sedang dicek.", clear: true };
  const sum = its.reduce((a, i) => a + i.amount, 0);
  await setSession(me, "bayar", "bukti", { ids: its.map((i) => i.id), creditor_name: its[0].creditor_name });
  await sendTo(me, [`Transfer <b>${rupiah(sum)}</b> ke <b>${esc(its[0].creditor_name)}</b>`, its[0].bank ? `Rekening: <code>${esc(its[0].bank)}</code>` : "Rekeningnya belum diisi. Tanyakan langsung ya.", `Nominal: <code>${sum}</code>`, ...its.map((i) => `• ${esc(i.bill.title)}: ${rupiah(i.amount)}`), "", "Setelah transfer, kirim <b>foto atau screenshot buktinya</b> ke sini."].join("\n"), kb([BATAL]));
  return done();
}
