// Paket 1 audit peran: tugas mengikuti jawaban hadir, tugas kosong diingatkan, tanggal berubah, anggota nonaktif, permintaan
// pengganti di app, tanggal lampau/dobel, dan Telegram yang gagal saat bukti transfer dikirim.
// deno-lint-ignore-file no-explicit-any
import { bot, call, initData, realFetch, sent, tg, U } from "./sim_lib.ts";
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let bad = 0; const ok = (n: string, c: unknown, i: unknown = "") => { if (!c) bad++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)?.slice(0, 500)}`); };
Object.assign(U, { budi: { id: 1010, first_name: "Budi" }, gita: { id: 1012, first_name: "Gita" }, hana: { id: 1013, first_name: "Hana" } });
const W = ["fer", "andi", "citra", "dewi", "eka", "budi", "gita", "hana"], N = (w: string) => U[w].first_name;
const pay = async (who: string, items: string[]) => {
  const fd = new FormData(); fd.append("action", "payments.submit"); fd.append("item_ids", JSON.stringify(items)); fd.append("file", new File([new Uint8Array(900).fill(7)], "a.jpg", { type: "image/jpeg" }));
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U[who]) }, body: fd }); return { status: r.status, body: await r.json() };
};
const notify = async (slot = "pagi", extra = {}) => await (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: JSON.stringify({ slot, dry_run: true, ...extra }) })).json();
const pv = (n: any, who: string) => n.preview.find((x: any) => x.to === N(who))?.text ?? "";
const tap = (who: string, data: string) => bot({ callback_query: { id: "1", from: U[who], data, message: { chat: { id: U[who].id }, message_id: 5 } } });
const H = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const wib = (iso: string) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);
const text = (who: string) => sent(U[who].id).filter((c) => c.method === "sendMessage").map((c) => c.body.text).join("\n---\n");
for (const w of W) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[], id = (w: string) => ms.find((m) => m.name === N(w)).id;
for (const w of W.slice(1)) { await call("fer", "members.approve", { id: id(w), accept: true }); await call("fer", "members.set_role", { id: id(w), role: w === "andi" ? "ct" : w === "eka" ? "probation" : "dm" }); }
const event = async (title: string, h: number, o: any = {}) => (await call("fer", "events.create", { kind: "date", title, starts_at: H(h), broadcast: false, allow_same_day: true, ...o })).body.event;
const duty = async (e: any, role: string, ...who: string[]) => (await call("fer", "duties.save", { event_id: e.id, role, member_ids: who.map(id), notify: false })).body.duty;
const st = async (d: any, w: string) => (await sql`select status, reason from date.duty_assignees where duty_id = ${d.id} and member_id = ${id(w)}`)[0] as any;
const clear = async () => { await sql`delete from date.events`; await sql`delete from date.bills`; await sql`delete from date.payments`; tg.length = 0; };

console.log("— Jawaban hadir dan tugas");
{ const e = await event("R", 80), d = await duty(e, "Firman / Sharing", "citra"), d2 = await duty(e, "Konsumsi", "citra", "dewi");
  await call("citra", "duties.respond", { duty_id: d.id, status: "confirmed" }); tg.length = 0;
  const r = await call("citra", "rsvp.set", { event_id: e.id, status: "tidak", reason: "sakit" });
  ok("Tidak bisa hadir: kedua tugasnya jadi Tidak bisa", (await st(d, "citra")).status === "declined" && (await st(d2, "citra")).status === "declined", await st(d, "citra"));
  ok("Alasannya ikut tercatat", /sakit/.test((await st(d, "citra")).reason), await st(d, "citra"));
  ok("Rekan setugas tidak berubah", (await st(d2, "dewi")).status === "pending");
  ok("App menerima daftar tugas yang dikosongkan", r.body.dropped?.length === 2, r.body);
  ok("DL dan CT sama-sama dikabari", /tidak bisa tugas <b>Firman/.test(text("fer")) && /tidak bisa tugas <b>Firman/.test(text("andi")), text("fer"));
  tg.length = 0; await call("citra", "rsvp.set", { event_id: e.id, status: "tidak" });
  ok("Menjawab Tidak bisa dua kali: tidak ada pesan dobel", tg.length === 0, tg.length);
  const h = await call("citra", "rsvp.set", { event_id: e.id, status: "hadir" });
  ok("Hadir lagi: tugas tidak otomatis kembali, tetapi diberi tahu", (await st(d, "citra")).status === "declined" && h.body.still_declined?.length === 2, h.body);
  tg.length = 0; await tap("citra", `r:${e.id}:h`);
  ok("Bot: ada tombol Siap untuk tugas yang masih Tidak bisa", JSON.stringify(sent(U.citra.id).at(-1)?.body.reply_markup).includes(`d:${d.id}:y`), sent(U.citra.id).at(-1)?.body);
  await tap("citra", `d:${d.id}:y`); ok("Bot: tekan Siap mengambil tugasnya kembali", (await st(d, "citra")).status === "confirmed");
  tg.length = 0; await tap("citra", `r:${e.id}:t`);
  ok("Bot: Tidak bisa hadir juga mengosongkan tugas", (await st(d, "citra")).status === "declined" && /ikut ditandai tidak bisa/.test(text("citra")), text("citra"));
  tg.length = 0; await tap("budi", `r:${e.id}:t`); ok("Tanpa tugas: pesannya tetap singkat", /Sampai ketemu/.test(text("budi")) && !text("fer"), text("budi"));
  const dl = await duty(e, "MC", "fer"); tg.length = 0; await call("fer", "rsvp.set", { event_id: e.id, status: "tidak" });
  ok("DL yang tidak bisa: CT dikabari, dirinya tidak", (await st(dl, "fer")).status === "declined" && /MC/.test(text("andi")) && !text("fer")); await clear(); }

console.log("— Tugas kosong diingatkan ke DL/CT");
{ const e = await event("Dekat", 20), d = await duty(e, "Konsumsi", "dewi"), d2 = await duty(e, "Firman / Sharing", "budi"), jauh = await event("Jauh", 100); await duty(jauh, "Konsumsi", "gita");
  await call("dewi", "duties.respond", { duty_id: d.id, status: "declined" });
  for (const slot of ["pagi", "sore"]) { const n = await notify(slot), t = pv(n, "fer");
    ok(`${slot}: DL melihat yang menolak dan yang belum menjawab`, /belum ada orangnya/.test(t) && /Konsumsi[^\n]*Dewi tidak bisa/.test(t) && /Firman[^\n]*Budi belum menjawab/.test(t), t);
    ok(`${slot}: CT juga, DM tidak`, /belum ada orangnya/.test(pv(n, "andi")) && !/belum ada orangnya/.test(pv(n, "gita") + pv(n, "budi"))); }
  ok("Siang: tidak diingatkan", !/belum ada orangnya/.test(pv(await notify("siang"), "fer")));
  ok("Acara yang masih jauh tidak ikut", !/Jauh[^\n]*belum menjawab/.test(pv(await notify(), "fer")));
  const h = (await call("fer", "home")).body.lead.open_duties; ok("Beranda DL memuat dua tugas kosong", h.length === 2 && h.some((x: any) => x.declined[0] === "Dewi"), h);
  await call("budi", "duties.respond", { duty_id: d2.id, status: "confirmed" });
  await call("fer", "duties.swap_request", { duty_id: d.id, to_member_id: id("hana"), from_member_id: id("dewi") });
  const t = pv(await notify(), "fer"); ok("Yang sudah Siap hilang; permintaan yang berjalan disebut", !/Firman[^\n]*Dekat/.test(t) && /menunggu jawaban Hana/.test(t), t);
  await clear(); await event("Polos", 30); ok("DATE tanpa tugas sama sekali ikut diingatkan", /Belum ada tugas sama sekali[^\n]*Polos/.test(pv(await notify(), "fer")), pv(await notify(), "fer"));
  await clear(); await event("Nongkrong", 30, { kind: "hangout", location: "X" }); ok("Hangout tanpa tugas tidak diingatkan", !/belum ada orangnya/.test(pv(await notify(), "fer"))); await clear(); }

console.log("— Permintaan pengganti di app");
{ const e = await event("Ganti", 30), d = await duty(e, "Konsumsi", "dewi"); await call("dewi", "duties.swap_request", { duty_id: d.id, to_member_id: id("hana") });
  const a = (await call("hana", "home")).body.pending.swapAsks; ok("Tampil di Beranda yang diminta", a.length === 1 && a[0].from_name === "Dewi" && a[0].role === "Konsumsi", a);
  ok("Tidak tampil di Beranda orang lain", !(await call("gita", "home")).body.pending.swapAsks.length && !(await call("fer", "home")).body.pending.swapAsks.length);
  ok("Ikut pengingat berikutnya", /diminta menggantikan[\s\S]*Konsumsi \(Dewi\)/.test(pv(await notify("siang"), "hana")), pv(await notify("siang"), "hana"));
  ok("Orang lain tidak bisa menjawabnya", (await call("gita", "duties.swap_answer", { id: a[0].id, accept: true })).status === 403);
  const r = await call("hana", "duties.swap_answer", { id: a[0].id, accept: true }); ok("Saya ambil: tugas pindah", r.body.changed && (await st(d, "hana"))?.status === "confirmed" && !(await st(d, "dewi")), r.body);
  ok("Ditekan lagi: tidak berubah", (await call("hana", "duties.swap_answer", { id: a[0].id, accept: false })).body.changed === false && (await st(d, "hana")).status === "confirmed");
  ok("Hilang dari Beranda", !(await call("hana", "home")).body.pending.swapAsks.length);
  await call("hana", "duties.swap_request", { duty_id: d.id, to_member_id: id("budi") }); const b = (await call("budi", "home")).body.pending.swapAsks[0]; tg.length = 0; await call("budi", "duties.swap_answer", { id: b.id, accept: false });
  ok("Tidak bisa: tugas tetap, peminta dikabari", (await st(d, "hana")).status === "confirmed" && /tidak bisa menggantikan/.test(text("hana")), text("hana")); await clear(); }

console.log("— Tanggal acara berubah");
{ const e = await event("Geser", 90), d = await duty(e, "Konsumsi", "budi"), d2 = await duty(e, "Firman / Sharing", "dewi"); await call("budi", "duties.respond", { duty_id: d.id, status: "confirmed" }); await call("dewi", "duties.respond", { duty_id: d2.id, status: "declined" });
  await call("citra", "rsvp.set", { event_id: e.id, status: "hadir" }); await call("gita", "rsvp.set", { event_id: e.id, status: "tidak" }); for (const w of ["citra", "hana"]) await call(w, "profile.update", { notify_enabled: false }); tg.length = 0;
  const up = (o: any) => call("fer", "events.update", { id: e.id, kind: "date", title: "Geser", starts_at: H(90), ...o });
  const same = await call("fer", "events.update", { id: e.id, kind: "date", title: "Geser 2", starts_at: e.starts_at }); ok("Ganti judul saja: jawaban tetap, tidak ada pesan", !same.body.moved && tg.length === 0 && (await sql`select 1 from date.rsvps where event_id = ${e.id}`).length === 2, same.body);
  const r = await up({ starts_at: H(140) }); ok("Ganti tanggal: dilaporkan ke app", r.body.moved && r.body.sent === 7, r.body);
  ok("Jawaban lama dikosongkan", (await sql`select 1 from date.rsvps where event_id = ${e.id}`).length === 0);
  ok("Tugas yang Siap kembali diminta konfirmasi, yang menolak tetap menolak", (await st(d, "budi")).status === "pending" && (await st(d2, "dewi")).status === "declined");
  ok("Pesan memuat jadwal lama dan baru", /Jadwal berubah[\s\S]*Dari:[\s\S]*Jadi:/.test(text("eka")), text("eka"));
  ok("Petugas mendapat tombol tugasnya", /Tugasmu ikut pindah/.test(text("budi")) && JSON.stringify(sent(U.budi.id).at(-1)?.body.reply_markup).includes(`d:${d.id}:y`));
  ok("Yang mematikan pengingat tetapi sudah Hadir tetap dikabari; yang belum menjawab tidak", /Jadwal berubah/.test(text("citra")) && !text("hana"), [text("citra"), text("hana")]);
  ok("Pindah ke masa lalu ditolak, acara tidak berubah", (await up({ starts_at: H(-5) })).status === 400 && Math.abs(Date.parse((await sql`select starts_at from date.events where id = ${e.id}`)[0].starts_at) - Date.parse(H(140))) < 60e3);
  await sql`update date.events set starts_at = now() - interval '2 days' where id = ${e.id}`; const o = (await sql`select starts_at from date.events where id = ${e.id}`)[0].starts_at;
  ok("Acara lama masih bisa diperbaiki judulnya", (await up({ title: "Lama", starts_at: new Date(o).toISOString() })).status === 200);
  for (const w of ["citra", "hana"]) await call(w, "profile.update", { notify_enabled: true }); await clear(); }

console.log("— Tanggal lampau dan acara dobel");
{ const mk = (who: string, h: number, o: any = {}) => call(who, "events.create", { kind: "date", title: "X", starts_at: H(h), broadcast: false, ...o });
  tg.length = 0; const p = await mk("fer", -48, { broadcast: true }); ok("Acara di masa lalu ditolak tanpa undangan", p.status === 400 && tg.length === 0, p.body);
  ok("Acara pertama tersimpan", (await mk("fer", 200)).status === 200); const c = await mk("andi", 200); ok("Acara kedua di hari yang sama ditahan (409)", c.status === 409 && /Sudah ada acara/.test(c.body.error), c.body);
  ok("Bisa dilanjutkan kalau memang sengaja", (await mk("andi", 200, { allow_same_day: true })).status === 200);
  await clear(); const both = await Promise.all(["fer", "andi", "fer", "andi"].map((w) => mk(w, 300))); ok("DL dan CT menyimpan bersamaan: hanya satu acara", both.filter((x) => x.status === 200).length === 1 && (await sql`select 1 from date.events`).length === 1, both.map((x) => x.status));
  const e2 = await event("Lain", 500), m = await call("fer", "events.update", { id: e2.id, kind: "date", title: "Lain", starts_at: H(300) }); ok("Memindahkan ke hari yang sudah terisi juga ditahan", m.status === 409, m.body);
  await clear(); const wd = await event("Jam", 300), jam = await call("fer", "events.update", { id: wd.id, kind: "date", title: "Jam", starts_at: new Date(Date.parse(wd.starts_at) + (wib(wd.starts_at) === wib(new Date(Date.parse(wd.starts_at) + 6e4).toISOString()) ? 6e4 : -6e4)).toISOString() }); ok("Mengubah jam di hari yang sama tidak dianggap dobel", jam.status === 200 && jam.body.moved, jam.body); await clear(); }

console.log("— Anggota dinonaktifkan");
{ const e = await event("Off", 30), d = await duty(e, "Konsumsi", "gita"), d2 = await duty(e, "Firman / Sharing", "budi"); await call("gita", "duties.respond", { duty_id: d.id, status: "confirmed" }); await call("budi", "duties.swap_request", { duty_id: d2.id, to_member_id: id("gita") });
  const mk = async (who: string, title: string, to: string[]) => (await call(who, "bills.create", { kind: "patungan", title, items: to.map((w) => ({ debtor_id: id(w), amount: 40000 })) })).body.bill.id;
  const it = async (b: string, w: string) => (await sql`select * from date.bill_items where bill_id = ${b} and debtor_id = ${id(w)}`)[0] as any;
  const b = await mk("gita", "Tiket", ["hana", "dewi", "fer"]), own = await mk("budi", "Kado", ["gita"]); await pay("hana", [(await it(b, "hana")).id]);
  ok("Selama masih aktif: DL tidak bisa memutuskan", (await call("fer", "payments.decide", { id: (await it(b, "hana")).payment_id, accept: true })).status === 403);
  const o = (await call("fer", "members.obligations", { id: id("gita") })).body; ok("Tanggungan terbaca sebelum dinonaktifkan", o.duties.length === 1 && o.owes.total === 40000 && o.owed.total === 120000 && o.owed.to_approve === 1, o);
  ok("DM tidak bisa melihat tanggungan orang lain", (await call("dewi", "members.obligations", { id: id("gita") })).status === 403);
  tg.length = 0; await call("fer", "members.set_status", { id: id("gita"), status: "inactive" });
  ok("Tugasnya kosong dan DL/CT dikabari", (await st(d, "gita")).status === "declined" && /dinonaktifkan[\s\S]*Konsumsi/.test(text("andi")), text("andi"));
  ok("Permintaan pengganti ke dia dibatalkan, peminta dikabari", (await sql`select status from date.duty_swaps where to_member = ${id("gita")}`)[0].status === "cancelled" && /dibatalkan/.test(text("budi")), text("budi"));
  const v = (await call("fer", "home")).body.pending.toVerify; ok("Beranda DL memuat transfer untuk yang nonaktif", v.length === 1 && v[0].for_name === "Gita", v);
  ok("Daftar Approve DL juga; CT tidak", (await call("fer", "bills.list")).body.toApprove[0]?.for_name === "Gita" && !(await call("andi", "bills.list")).body.toApprove.length);
  const pid = (await it(b, "hana")).payment_id, px = (await call("fer", "payments.proof_url", { id: pid })).body.payment; ok("Bukti menampilkan untuk siapa", px.can_decide && px.for_name === "Gita", px);
  ok("CT dan DM tetap tidak bisa memutuskan", (await call("andi", "payments.decide", { id: pid, accept: true })).status === 403 && (await call("dewi", "payments.decide", { id: pid, accept: true })).status === 403);
  const dc = await call("fer", "payments.decide", { id: pid, accept: true }), row = (await sql`select status, decided_by from date.payments where id = ${pid}`)[0] as any; ok("DL memutuskan, tercatat atas nama DL", dc.body.changed && row.status === "approved" && row.decided_by === id("fer") && (await it(b, "hana")).status === "paid", row);
  const to: string[] = [], f0 = globalThis.fetch; (globalThis as any).fetch = (u: any, i: any) => { if (String(u).includes("/sendPhoto")) to.push(String(i.body.get("chat_id"))); return f0(u, i); };
  tg.length = 0; const s = await pay("dewi", [(await it(b, "dewi")).id]); globalThis.fetch = f0; ok("Transfer baru ke yang nonaktif dikirim ke DL saja", s.body.notified && to.join() === String(U.fer.id) && !sent(U.gita.id).length, [s.body, to]);
  ok("DL menandai lunas tunai untuk yang nonaktif; CT tidak", (await call("andi", "items.mark_paid", { id: (await it(own, "gita")).id })).status === 403);
  const f = await pay("fer", [(await it(b, "fer")).id]); ok("Transfer DL sendiri tidak bisa dia putuskan sendiri", f.status === 200 && (await call("fer", "payments.decide", { id: (await it(b, "fer")).payment_id, accept: true })).status === 403 && !(await call("fer", "home")).body.pending.toVerify.some((x: any) => x.debtor_name === "Fer"));
  await call("fer", "members.set_status", { id: id("gita"), status: "active" }); ok("Aktif lagi: keputusan kembali ke penerimanya", (await call("fer", "payments.decide", { id: (await it(b, "dewi")).payment_id, accept: true })).status === 403 && (await call("gita", "payments.decide", { id: (await it(b, "dewi")).payment_id, accept: true })).status === 200); await clear(); }

console.log("— Telegram gagal saat bukti dikirim");
{ const b = (await call("budi", "bills.create", { kind: "patungan", title: "Bakso", items: [{ debtor_id: id("citra"), amount: 15000 }, { debtor_id: id("dewi"), amount: 15000 }] })).body.bill, it = async (w: string) => (await sql`select * from date.bill_items where bill_id = ${b.id} and debtor_id = ${id(w)}`)[0] as any;
  const f0 = globalThis.fetch; const cut = (re: RegExp) => { (globalThis as any).fetch = (u: any, i: any) => re.test(String(u)) ? Promise.reject(new TypeError("network")) : f0(u, i); };
  tg.length = 0; cut(/sendPhoto/); const a = await pay("citra", [(await it("citra")).id]); ok("Foto gagal: tersimpan, penerima tetap dikabari lewat teks", a.status === 200 && a.body.notified && (await it("citra")).status === "submitted" && /upload bukti/.test(text("budi")), a);
  cut(/api\.telegram\.org/); const c = await pay("dewi", [(await it("dewi")).id]); globalThis.fetch = f0; ok("Telegram mati total: tersimpan, app diberi tahu bahwa pesannya tidak sampai", c.status === 200 && c.body.notified === false && c.body.to === "Budi" && (await it("dewi")).status === "submitted", c); }
console.log(bad ? `${bad} GAGAL` : "SEMUA LULUS"); await sql.end(); Deno.exit(bad ? 1 : 0);
