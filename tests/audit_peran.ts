// Audit hak akses & celah alur dari semua peran. Bukan uji lulus/gagal: mencetak keadaan sebenarnya, supaya bisa dibandingkan sesudah perbaikan.
// Pakai: bash tests/reset_db_lokal.sh lalu jalankan dengan env seperti di run_all.sh.
// deno-lint-ignore-file no-explicit-any
import { bot, call, initData, realFetch, sent, tg, U } from "./sim_lib.ts";
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
const { handlers } = await import("../supabase/functions/date/api.ts");
await new Promise((r) => setTimeout(r, 300));
Object.assign(U, { budi: { id: 1010, first_name: "Budi" }, tono: { id: 1011, first_name: "Tono" }, gita: { id: 1012, first_name: "Gita" }, hana: { id: 1013, first_name: "Hana" } });
const img = () => new File([new Uint8Array(900).fill(7)], "a.jpg", { type: "image/jpeg" });
const form = async (who: string, action: string, o: Record<string, unknown>) => {
  const fd = new FormData(); fd.append("action", action); for (const [k, v] of Object.entries(o)) fd.append(k, v instanceof File ? v : String(v)); if (!o.file) fd.append("file", img());
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U[who]) }, body: fd }); return { status: r.status, body: await r.json() };
};
const notify = async (slot = "pagi", extra = {}) => await (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot, dry_run: true, ...extra }) })).json();
const H = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const q = async (s: TemplateStringsArray, ...v: any[]) => [...await (sql as any)(s, ...v)] as any[];
const say = (k: string, terbukti: boolean, info: unknown) => console.log(`${terbukti ? "🔴 TERBUKTI " : "🟢 aman     "} ${k} :: ${typeof info === "string" ? info : JSON.stringify(info)}`);

for (const w of ["fer", "andi", "citra", "dewi", "eka", "asing", "budi", "tono", "gita", "hana"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
let ms = (await call("fer", "members.list")).body as any[]; const id = (n: string) => ms.find((m) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi", "Eka", "Budi", "Tono", "Gita", "Hana"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });
for (const n of ["Citra", "Dewi", "Budi", "Gita", "Hana"]) await call("fer", "members.set_role", { id: id(n), role: "dm" });
for (const w of ["fer", "andi", "citra", "dewi", "budi", "eka", "gita", "hana"]) await call(w, "profile.update", { bank_name: "BCA", bank_account: "1234567890", bank_holder: w, phone: "081234567890" });
await call("fer", "members.set_status", { id: id("Tono"), status: "inactive" });
const ev = async (t: string, h: number, o: any = {}) => (await call("fer", "events.create", { kind: "date", title: t, starts_at: H(h), broadcast: false, allow_same_day: true, ...o })).body.event;
const bill = async (who: string, title: string, items: [string, number][], o: any = {}) => (await call(who, "bills.create", { kind: "patungan", title, items: items.map(([n, amount]) => ({ debtor_id: id(n), amount })), ...o })).body.bill;
const itemOf = async (b: any, n: string) => (await q`select * from date.bill_items where bill_id = ${b.id} and debtor_id = ${id(n)}`)[0];

// ===== A. MATRIKS =====
const e1 = await ev("DATE A", 60), dutyB = (await call("fer", "duties.save", { event_id: e1.id, role: "Konsumsi", member_ids: [id("Budi")] })).body.duty;
const bBudi = await bill("budi", "Makan Budi", [["Dewi", 50000]]), iD = await itemOf(bBudi, "Dewi");
await form("dewi", "payments.submit", { item_ids: JSON.stringify([iD.id]) }); const payD = (await q`select id from date.payments limit 1`)[0].id;
const bGita = await bill("gita", "Kopi Gita", [["Hana", 20000]]), iH = await itemOf(bGita, "Hana");
const cl = (await form("budi", "claims.save", { category: "lain", title: "Tisu", amount: 30000 })).body.claim; await call("budi", "claims.run", { id: cl.id, checked: true });
const kasB = (await call("fer", "bills.create", { kind: "kas", title: "Iuran A", items: [{ debtor_id: id("Citra"), amount: 150000 }, { debtor_id: id("Budi"), amount: 150000 }] })).body.bill;
const roles: [string, string][] = [["DL", "fer"], ["CT", "andi"], ["DM", "citra"], ["Probation", "eka"], ["Pendaftar", "asing"], ["Nonaktif", "tono"]];
const rows: [string, (w: string) => Promise<any>, ((b: any) => string)?][] = [
  ["Lihat beranda & acara", (w) => call(w, "events.list")],
  ["Nama yang hadir / tidak hadir", (w) => call(w, "events.list"), (b) => b.events?.some((e: any) => e.belum) ? "ya" : "jumlah saja"],
  ["Detail anggota lain (HP, rekening, hutang)", (w) => call(w, "members.detail", { id: id("Budi") })],
  ["Tugas orang lain", (w) => call(w, "duties.list"), (b) => b.duties?.some((d: any) => d.id === dutyB.id) ? "ya" : "tidak"],
  ["Chat tugas orang lain", (w) => call(w, "duties.messages", { duty_id: dutyB.id })],
  ["Rincian tagihan orang lain", (w) => call(w, "bills.detail", { id: bBudi.id })],
  ["Bukti transfer orang lain", (w) => call(w, "payments.proof_url", { id: payD })],
  ["Struk klaim yang belum dibayar", (w) => call(w, "claims.image", { id: cl.id })],
  ["Laporan & saldo kas", (w) => call(w, "kas.report")],
  ["Nama yang belum bayar iuran", (w) => call(w, "kas.report"), (b) => b.dues?.some((d: any) => d.unpaid) ? "ya" : "jumlah saja"],
  ["Buat acara", (w) => call(w, "events.create", { kind: "other", title: "x " + w, starts_at: H(900), broadcast: false, allow_same_day: true })],
  ["Buat tugas", (w) => call(w, "duties.save", { event_id: e1.id, role: "Uji " + w, member_ids: [id("Budi")], notify: false })],
  ["Ubah pengaturan & link sheet", (w) => call(w, "settings.update", { default_location: "Brokoli House" })],
  ["Ubah peran anggota biasa", (w) => call(w, "members.set_role", { id: id("Hana"), role: "dm" })],
  ["Angkat CT", (w) => call(w, "members.set_role", { id: id("Hana"), role: "ct" })],
  ["Nonaktifkan anggota", (w) => call(w, "members.set_status", { id: id("Tono"), status: "inactive" })],
  ["Tagih orang lain (patungan)", (w) => call(w, "bills.create", { kind: "patungan", title: "uji " + w, items: [{ debtor_id: id("Hana"), amount: 1000 }] })],
  ["Buat iuran kas", (w) => call(w, "bills.create", { kind: "kas", title: "uji kas " + w, items: [{ debtor_id: id("Hana"), amount: 1000 }] })],
  ["Approve transfer untuk orang lain", (w) => call(w, "payments.decide", { id: payD, accept: true })],
  ["Tandai lunas tagihan orang lain", (w) => call(w, "items.mark_paid", { id: iH.id })],
  ["Klaim ke kas", (w) => form(w, "claims.save", { category: "lain", title: "uji " + w, amount: 1000 })],
  ["Bayar klaim (pemegang kas)", (w) => call(w, "claims.return", { id: "00000000-0000-0000-0000-000000000000", reason: "x" }), (b) => /pemegang kas/.test(b.error ?? "") ? "tidak" : "ya"],
  ["Hapus tagihan orang lain", async (w) => call(w, "bills.delete", { id: (await bill("gita", "uji hapus", [["Hana", 1000]])).id })],
];
console.log("MATRIKS\n" + ["Use case", ...roles.map((r) => r[0])].join(" | "));
for (const [n, f, g] of rows) {
  const out: string[] = [];
  for (const [, w] of [...roles].reverse()) { const r = await f(w); out.unshift(r.status === 200 ? (g ? g(r.body) : "ya") : g && r.status !== 403 ? g(r.body) : "tidak"); }
  console.log([n, ...out].join(" | "));
}
await call("fer", "members.set_role", { id: id("Hana"), role: "dm" });
await sql`delete from date.bills where title like 'uji%'`; await sql`delete from date.claims where title like 'uji%'`; await sql`delete from date.duties where role like 'Uji%'`; await sql`delete from date.events where title like 'x %'`;

// ===== B. CELAH =====
console.log("\nCELAH");
{ let kacau = 0; const contoh: string[] = [];
  for (let i = 0; i < 12; i++) {
    const b = await bill("budi", "Balap " + i, [["Dewi", 10000]]), it = await itemOf(b, "Dewi"); await form("dewi", "payments.submit", { item_ids: JSON.stringify([it.id]) });
    const p = (await itemOf(b, "Dewi")).payment_id; await Promise.all([call("budi", "payments.decide", { id: p, accept: true }), call("budi", "payments.decide", { id: p, accept: false })]);
    const ps = (await q`select status from date.payments where id = ${p}`)[0].status, is = (await itemOf(b, "Dewi")).status;
    if ((ps === "approved") !== (is === "paid")) { kacau++; contoh.push(`${ps}/${is}`); }
  } say("U1 approve & tolak bersamaan bisa tercampur", kacau > 0, `${kacau} dari 12 percobaan, pembayaran/hutang = ${[...new Set(contoh)].join(", ")}`); }
{ const s0 = (await call("fer", "kas.home")).body.saldo, b = (await call("andi", "bills.create", { kind: "kas", title: "Iuran via CT", items: [{ debtor_id: id("Hana"), amount: 150000 }] })).body.bill;
  tg.length = 0; await call("andi", "items.mark_paid", { id: (await itemOf(b, "Hana")).id }); const s1 = (await call("fer", "kas.home")).body.saldo;
  say("U2 iuran kas masuk ke pembuatnya, bukan pemegang kas", b.creditor_id === id("Andi") && s1 > s0, `penerima = CT; saldo kas naik ${s1 - s0} padahal pemegang kas (DL) tidak menerima; pesan ke DL: ${sent(U.fer.id).length}`); await sql`delete from date.bills where id = ${b.id}`; }
{ const e = await ev("DATE nonaktif", 70), d = (await call("fer", "duties.save", { event_id: e.id, role: "Firman", member_ids: [id("Gita")] })).body.duty; await call("gita", "duties.respond", { duty_id: d.id, status: "confirmed" });
  const b = await bill("gita", "Tiket Gita", [["Hana", 40000]]); await form("hana", "payments.submit", { item_ids: JSON.stringify([(await itemOf(b, "Hana")).id]) }); const p = (await itemOf(b, "Hana")).payment_id; tg.length = 0;
  const r = await call("fer", "members.set_status", { id: id("Gita"), status: "inactive" }), dl = await call("fer", "payments.decide", { id: p, accept: true }), g = await call("gita", "payments.decide", { id: p, accept: true });
  const left = (await call("fer", "duties.list")).body.duties.find((x: any) => x.id === d.id).assignees;
  say("O1 menonaktifkan orang tidak memeriksa tanggungannya", left[0]?.status === "confirmed" || dl.status !== 200, `jawaban server ${JSON.stringify(r.body)}; tugas Firman masih atas nama ${left[0].name} (${left[0].status}); bukti transfer ke dia: approve oleh DL=${dl.status}, oleh dia=${g.status} (buntu); pesan terkirim: ${tg.length}`);
  tg.length = 0; await call("fer", "members.set_status", { id: id("Gita"), status: "active" }); say("O2 diaktifkan lagi tanpa kabar ke orangnya", sent(U.gita.id).length === 0, `${sent(U.gita.id).length} pesan`); }
{ const e = await ev("DATE rsvp", 80), d = (await call("fer", "duties.save", { event_id: e.id, role: "Firman / Sharing", member_ids: [id("Citra")] })).body.duty; await call("citra", "duties.respond", { duty_id: d.id, status: "confirmed" }); tg.length = 0;
  await call("citra", "rsvp.set", { event_id: e.id, status: "tidak", reason: "sakit" }); const a = (await q`select status from date.duty_assignees where duty_id = ${d.id}`)[0].status;
  say("J1 jawab Tidak bisa hadir, tugas tetap 'Siap'", a === "confirmed", `status tugas ${a}; pesan ke DL/CT: ${sent(U.fer.id).length + sent(U.andi.id).length}`); }
{ const e = await ev("DATE besok", 20), d = (await call("fer", "duties.save", { event_id: e.id, role: "Konsumsi", member_ids: [id("Dewi")] })).body.duty; await call("dewi", "duties.respond", { duty_id: d.id, status: "declined" });
  const d2 = (await call("fer", "duties.save", { event_id: e.id, role: "Firman / Sharing", member_ids: [id("Budi")] })).body.duty; const n = await notify("pagi"), fer = n.preview.find((x: any) => x.to === "Fer")?.text ?? "";
  say("J2 H-1 tugas kosong/ditolak tidak diingatkan ke DL/CT", !/Konsumsi|Firman/.test(fer + n.planning.text), `Konsumsi ditolak & Firman belum dijawab untuk acara 20 jam lagi; pengingat pagi untuk DL: ${fer ? JSON.stringify(fer.slice(0, 160)) : "(tidak ada)"}`);
  tg.length = 0; await call("fer", "duties.swap_request", { duty_id: d.id, to_member_id: id("Hana"), from_member_id: id("Dewi") }); const h = (await call("hana", "home")).body, dlst = (await call("hana", "duties.list")).body, n2 = (await notify("sore")).preview.find((x: any) => x.to === "Hana")?.text ?? "";
  say("J3 permintaan pengganti hanya ada di chat bot", !JSON.stringify(h.pending).includes(d.id) && !dlst.duties.length && !/ganti/i.test(n2), `di app calon pengganti: beranda & Jadwal kosong; pengingat berikutnya menyebutnya: ${/ganti/i.test(n2)}; aksi jawab di app: ${Object.keys(handlers).filter((k) => /swap/.test(k)).join(", ")}`);
  tg.length = 0; await call("fer", "duties.delete", { id: d2.id }); say("J4 tugas dihapus tanpa kabar ke petugas", sent(U.budi.id).length === 0, `${sent(U.budi.id).length} pesan ke petugas`); }
{ const e = await ev("DATE geser", 90); await call("citra", "rsvp.set", { event_id: e.id, status: "hadir" }); tg.length = 0; const r = await call("fer", "events.update", { id: e.id, kind: "date", title: "DATE geser", starts_at: H(140) });
  const s = (await q`select status from date.rsvps where event_id = ${e.id}`).map((x) => x.status); say("A1 tanggal acara diubah, jawaban lama tetap berlaku", s.includes("hadir") && tg.length === 0, `digeser 50 jam; jawaban tersimpan: ${s}; pesan terkirim: ${tg.length} (kotak 'Kabari ulang' bawaan mati)`);
  const d = (await call("fer", "duties.save", { event_id: e.id, role: "Konsumsi", member_ids: [id("Budi")], notify: false })).body.duty; tg.length = 0; await call("fer", "events.delete", { id: e.id }); say("A2 acara dihapus tanpa kabar", tg.length === 0, `1 orang sudah Hadir, 1 bertugas; pesan: ${tg.length}; beda dengan 'Batalkan' yang mengabari`); void d; void r; }
{ tg.length = 0; const r = await call("fer", "events.create", { kind: "date", title: "Salah tanggal", starts_at: H(-48), broadcast: true }); say("A3 acara di tanggal lampau diterima & undangan terkirim", r.status === 200 && r.body.sent > 0, `status ${r.status}, undangan ke ${r.body.sent} orang`); await sql`delete from date.events where title = 'Salah tanggal'`;
  const t = H(200); const a = await call("fer", "events.create", { kind: "date", title: "Dobel", starts_at: t, broadcast: false }), b = await call("andi", "events.create", { kind: "date", title: "Dobel", starts_at: t, broadcast: false }); say("A4 dua acara di tanggal & jam sama", a.status === 200 && b.status === 200, `DL ${a.status}, CT ${b.status}; tombol bot sudah mencegah ini, form di app belum`);
  const d = (await call("fer", "duties.save", { event_id: a.body.event.id, role: "Konsumsi", member_ids: [id("Budi")], notify: false })).body.duty; await call("fer", "events.cancel", { id: a.body.event.id }); const c = await call("budi", "duties.respond", { duty_id: d.id, status: "confirmed" }); say("A5 tugas di acara batal masih bisa dijawab", c.status === 200, `status ${c.status}`); await sql`delete from date.events where title = 'Dobel'`; }
{ tg.length = 0; const b = await bill("andi", "Dititip CT", [["Citra", 90000]], { creditor_id: id("Budi") }); say("U3 penalang tidak diberi tahu namanya dipakai", sent(U.budi.id).length === 0, `CT menagih atas nama Budi; pesan ke yang ditagih ${sent(U.citra.id).length}, ke Budi ${sent(U.budi.id).length}`);
  const b2 = await bill("andi", "Dititip CT", [["Citra", 90000]], { creditor_id: id("Budi") }); say("U4 tagihan 'Per orang' dobel tidak dicegat", !!b2?.id, "dua tagihan identik dibuat dan dikirim tanpa cek akhir (cek akhir hanya ada di 'Dari teks')"); await sql`delete from date.bills where title = 'Dititip CT'`; }
say("U5 salah nominal / salah bukti tidak bisa diperbaiki sendiri", !Object.keys(handlers).some((k) => /bills\.(update|edit)|payments\.(cancel|withdraw)|items\.(dispute|unpay)/.test(k)), `aksi yang ada: ${Object.keys(handlers).filter((k) => /^(bills|payments|items)\./.test(k)).join(", ")}`);
{ const b = await bill("citra", "Spam", [["Hana", 5000]]); tg.length = 0; for (let i = 0; i < 6; i++) await call("citra", "bills.nudge", { id: b.id }); say("U6 'Ingatkan' tanpa jeda", sent(U.hana.id).length === 6, `6 ketukan = ${sent(U.hana.id).length} pesan ke orang yang sama`); await sql`delete from date.bills where id = ${b.id}`; }
{ const b = await bill("budi", "Nunggu approve", [["Citra", 70000]]); await form("citra", "payments.submit", { item_ids: JSON.stringify([(await itemOf(b, "Citra")).id]) }); const n = await notify("pagi"), t = n.preview.find((x: any) => x.to === "Budi")?.text ?? "";
  say("U7 bukti transfer yang belum di-approve tidak diingatkan harian", !/approve/i.test(t), `hari ini bukan tanggal 25/1; pengingat ke penerima menyebutnya: ${/approve/i.test(t)}`);
  const r = await call("budi", "payments.decide", { id: (await itemOf(b, "Citra")).payment_id, accept: false, reason: "nominal kurang 5.000" }), m = sent(U.citra.id).at(-1)?.body.text ?? ""; say("U8 menolak bukti transfer tanpa alasan", r.status === 200 && !/kurang 5\.000/.test(m), `pesan ke pengirim: ${JSON.stringify(m.slice(0, 130))}`);
  const f0 = globalThis.fetch; (globalThis as any).fetch = (u: any, i: any) => String(u).includes("/sendPhoto") ? Promise.reject(new TypeError("network")) : f0(u, i); const it = await itemOf(b, "Citra"), z = await form("citra", "payments.submit", { item_ids: JSON.stringify([it.id]) }); globalThis.fetch = f0;
  say("U9 Telegram gagal saat kirim bukti: tampil error padahal tersimpan", z.status === 500 && (await itemOf(b, "Citra")).status === "submitted", `app menerima ${z.status} "${z.body.error ?? ""}", hutang di database: ${(await itemOf(b, "Citra")).status}; penerima dikabari: ${sent(U.budi.id).filter((x) => /upload bukti/.test(x.body.text ?? "")).length}`); }
{ const s0 = (await call("fer", "kas.home")).body.saldo, c = (await form("citra", "claims.save", { category: "lain", title: "Sound system", amount: 5000000 })).body; await call("citra", "claims.run", { id: c.claim.id, checked: true }); const r = await form("fer", "claims.pay", { id: c.claim.id }), s1 = (await call("fer", "kas.home")).body.saldo;
  say("K1 klaim melebihi saldo kas tidak diberi peringatan", r.status === 200 && s1 < 0 && !c.review.issues.some((i: any) => /saldo/i.test(i.text)), `saldo ${s0} → ${s1}; peringatan saat cek akhir: ${JSON.stringify(c.review.issues)}`);
  const del: string[] = [], f0 = globalThis.fetch; (globalThis as any).fetch = (u: any, i: any) => { if (i?.method === "DELETE") del.push(String(i.body)); return f0(u, i); }; await call("citra", "claims.confirm", { id: c.claim.id, accept: false }); await form("fer", "claims.pay", { id: c.claim.id }); globalThis.fetch = f0;
  say("K2 bukti transfer lama dihapus saat kirim ulang", del.some((x) => /payouts/.test(x)), `file yang dihapus: ${del.join(" ").slice(0, 90)}`);
  const c2 = (await form("citra", "claims.save", { category: "lain", title: "Lakban", amount: 9000 })).body.claim; await call("citra", "claims.run", { id: c2.id, checked: true }); tg.length = 0; await call("citra", "claims.cancel", { id: c2.id }); say("K3 klaim dibatalkan setelah dikirim, pemegang kas tidak dikabari", sent(U.fer.id).length === 0, `${sent(U.fer.id).length} pesan`); }
{ await call("hana", "profile.update", { notify_enabled: false }); tg.length = 0; const r = await call("fer", "events.create", { kind: "hangout", title: "Undangan", starts_at: H(300), location: "X", allow_same_day: true, broadcast: true }); say("N1 yang mematikan pengingat juga tidak dapat undangan", sent(U.hana.id).length === 0, `undangan ke ${r.body.sent} orang; Hana 0 pesan; label tombolnya hanya "Pengingat 08.00, 12.00 & 18.00"`);
  await sql`update date.members set bot_started = false where id = ${id("Dewi")}`; (globalThis as any).__tgFail = new Set([U.dewi.id]); const d = await call("fer", "duties.save", { event_id: r.body.event.id, role: "MC", member_ids: [id("Dewi")] }); (globalThis as any).__tgFail = undefined; say("N2 tugas untuk orang yang belum mengaktifkan bot", d.status === 200 && d.body.sent === 0, `jawaban server hanya sent=${d.body.sent}; app menulis "Tersimpan" tanpa peringatan`);
  const n = await notify("pagi"), t = JSON.stringify(n.preview.find((x: any) => x.to === "Fer")?.text ?? "") + n.planning.text; await sql`update date.members set status = 'pending' where id = ${id("Tono")}`; say("O3 pendaftar yang menunggu tidak diingatkan ke DL/CT", !/pendaftar|bergabung|persetujuan/i.test(t), "hanya satu pesan saat mendaftar"); }
{ const b = await bill("budi", "Bakmi bareng", [["Citra", 10000], ["Dewi", 20000]]), r = (await call("citra", "bills.detail", { id: b.id })).body.people; say("P1 sesama peserta melihat status bayar satu sama lain", r?.length === 2, r?.map((x: any) => `${x.name}:${x.total}:${x.status}`).join(", ")); }
{ const log = await q`select table_name from information_schema.tables where table_schema = 'date' and table_name ~ 'log|audit|histor'`; const x = await bill("budi", "Dihapus CT", [["Citra", 10000]]); tg.length = 0; const r = await call("andi", "bills.delete", { id: x.id }); say("P2 hapus oleh DL/CT tidak meninggalkan jejak", r.status === 200, `CT menghapus tagihan Budi: ${r.status}; pesan ke Budi/Citra: ${sent(U.budi.id).length + sent(U.citra.id).length}; tabel log yang ada: ${log.map((l) => l.table_name).join(", ")}`); }
await sql.end(); Deno.exit(0);
