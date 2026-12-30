import { bot, call, realFetch, sent, tg, U } from "./sim_lib.ts";
await import("../supabase/functions/date/index.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0; const log: string[] = [];
const ok = (sec: string, name: string, cond: boolean, extra?: unknown) => {
  log.push(`${cond ? "✅" : "❌"} [${sec}] ${name}${cond ? "" : "  → " + JSON.stringify(extra)?.slice(0, 250)}`); if (!cond) fails++;
};
const start = (who: string) => bot({ message: { chat: { id: U[who].id, type: "private" }, from: U[who], text: "/start" } });
const cb = (who: string, data: string) => bot({ callback_query: { id: "q", from: U[who], data, message: { chat: { id: U[who].id }, message_id: 1 } } });

// ===== 1. Pendaftaran =====
await start("fer");
let r = await call("fer", "home");
ok("Daftar", "Fer orang pertama → DL aktif", r.body.me.role === "dl" && !r.body.gate);
tg.length = 0;
for (const w of ["andi", "citra", "dewi", "eka", "asing"]) await start(w);
ok("Daftar", "Pendaftar baru dapat pesan 'menunggu persetujuan'", sent(U.citra.id).some((c) => /menunggu persetujuan/.test(c.body.text)));
ok("Daftar", "DL dapat 5 permintaan dengan tombol Terima/Tolak", sent(U.fer.id).filter((c) => JSON.stringify(c.body.reply_markup ?? "").includes('"a:')).length === 5);
r = await call("asing", "home");
ok("Daftar", "Pendaftar: app menampilkan layar menunggu (tanpa data)", r.body.gate === "pending" && !r.body.pending);
r = await call("asing", "events.list");
ok("Daftar", "Pendaftar ditolak akses data acara (403)", r.status === 403);
r = await call("fer", "home");
ok("Daftar", "Beranda DL: 5 orang menunggu persetujuan", r.body.lead?.pending_members === 5, r.body.lead);
let ms = (await call("fer", "members.list")).body; const id = (n: string) => ms.find((m: any) => m.name === n).id;
await cb("fer", `a:${id("Andi")}:y`);
ok("Daftar", "DL terima Andi lewat tombol bot", (await call("andi", "home")).body.me.status === "active");
for (const n of ["Citra", "Dewi", "Eka"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.approve", { id: id("Orang Asing"), accept: false });
r = await call("asing", "home");
ok("Daftar", "Orang asing ditolak → akun nonaktif, tetap tanpa data", r.body.gate === "inactive");

// ===== 2. Peran =====
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });
for (const n of ["Citra", "Dewi"]) await call("fer", "members.set_role", { id: id(n), role: "dm" });
r = await call("andi", "members.set_role", { id: id("Citra"), role: "ct" });
ok("Peran", "CT tidak bisa mengangkat CT (403)", r.status === 403);
r = await call("andi", "members.set_role", { id: id("Eka"), role: "dm" });
await call("andi", "members.set_role", { id: id("Eka"), role: "probation" });
ok("Peran", "CT bisa ubah Probation ↔ DM", r.status === 200);
r = await call("citra", "members.list");
ok("Peran", "DM hanya dapat nama anggota aktif (5, tanpa orang asing)", r.body.length === 5 && Object.keys(r.body[0]).join() === "id,name", r.body);

// ===== 3. Acara + RSVP =====
tg.length = 0;
r = await call("andi", "events.create", { title: "DATE Mingguan", starts_at: new Date(Date.now() + 2 * 864e5).toISOString(), location: "Rumah Andi" });
const ev = r.body.event;
ok("Acara", "CT buat acara → undangan ke 5 anggota aktif (bukan orang asing)", r.body.sent === 5 && !sent(U.asing.id).length, r.body);
await cb("citra", `r:${ev.id}:h`);
await call("dewi", "rsvp.set", { event_id: ev.id, status: "tidak", reason: "lembur" });
r = await call("dewi", "events.list");
const evD = r.body.events[0];
ok("Acara", "DM lihat jumlah saja, tanpa nama & alasan orang lain", evD.count.hadir === 1 && !evD.hadir && !evD.tidak);
r = await call("fer", "events.list");
ok("Acara", "DL lihat nama + alasan tidak hadir", r.body.events[0].tidak[0]?.reason === "lembur");
tg.length = 0;
r = await call("fer", "events.nudge", { id: ev.id });
ok("Acara", "DL 'Ingatkan yang belum' → 3 orang (Fer, Andi, Eka)", r.body.total === 3 && r.body.sent === 3, r.body);
r = await call("citra", "events.nudge", { id: ev.id });
ok("Acara", "DM tidak bisa kirim pengingat (403)", r.status === 403);

// ===== 4. Jadwal tugas =====
tg.length = 0;
const kons = (await call("andi", "duties.save", { event_id: ev.id, role: "Konsumsi", member_ids: [id("Citra"), id("Dewi")] })).body.duty;
const firman = (await call("andi", "duties.save", { event_id: ev.id, role: "Firman / Sharing", member_ids: [id("Eka")] })).body.duty;
ok("Tugas", "Petugas dapat pesan + tombol Siap", sent(U.dewi.id).some((c) => JSON.stringify(c.body.reply_markup).includes(`d:${kons.id}:y`)));
await cb("citra", `d:${kons.id}:y`);
tg.length = 0;
await call("dewi", "duties.respond", { duty_id: kons.id, status: "declined", reason: "ke Bandung" });
ok("Tugas", "Dewi menolak → DL & CT dikabari dengan alasan", sent(U.fer.id).some((c) => /ke Bandung/.test(c.body.text)) && sent(U.andi.id).some((c) => /ke Bandung/.test(c.body.text)));
await call("andi", "duties.save", { id: kons.id, role: "Konsumsi", member_ids: [id("Citra"), id("Fer")] });
r = await call("andi", "duties.list");
ok("Tugas", "CT ganti Dewi dengan Fer; status Citra tetap 'confirmed'", r.body.duties.find((d: any) => d.id === kons.id).assignees.map((a: any) => a.name + ":" + a.status).sort().join() === "Citra:confirmed,Fer:pending");
tg.length = 0;
await call("citra", "duties.post", { duty_id: kons.id, body: "Aku bawa nasi kotak 15 ya" });
ok("Tugas", "Chat konsumsi diteruskan ke partner (Fer)", sent(U.fer.id).some((c) => /nasi kotak/.test(c.body.text)));
r = await call("dewi", "duties.messages", { duty_id: kons.id });
ok("Tugas", "Dewi (sudah diganti) tidak bisa baca chat lagi", r.status === 403);
await call("eka", "event_notes.save", { event_id: ev.id, body: "Pertanyaan diskusi:\n1. Warisan iman apa yang kamu terima?\nhttps://alkitab.mobi/tb/2Ti/2/" });
r = await call("dewi", "event_notes.list", { event_id: ev.id });
ok("Tugas", "Notes Firman dari Eka terlihat semua, berlabel tugasnya", r.body.notes[0]?.name === "Eka" && r.body.notes[0]?.duty_roles.includes("Firman / Sharing"));

// ===== 5. Uang kas =====
// Andi = pemegang kas; iuran selalu ke pemegang kas, siapa pun yang membuatnya.
const { sql } = await import("../supabase/functions/date/db.ts");
await sql`insert into date.settings values ('kas_holder_id', ${id("Andi")}) on conflict (key) do update set value = excluded.value`;
tg.length = 0;
r = await call("andi", "bills.create", { kind: "kas", title: "Kas Desember", bank_info: "BCA 111 a.n. Andi", items: ["Citra", "Dewi", "Eka"].map((n) => ({ debtor_id: id(n), amount: 50000 })) });
const kas = r.body.bill;
ok("Kas", "CT buat uang kas → 3 anggota dikabari", ["citra", "dewi", "eka"].every((w) => sent(U[w].id).length > 0));
r = await call("citra", "bills.create", { kind: "kas", title: "x", items: [{ debtor_id: id("Dewi"), amount: 1 }] });
ok("Kas", "DM tidak bisa buat uang kas (403)", r.status === 403);
const itemC = (await call("citra", "home")).body.pending.outstanding[0];
const fd = new FormData(); fd.append("action", "payments.submit"); fd.append("item_ids", JSON.stringify([itemC.id]));
fd.append("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "b.jpg", { type: "image/jpeg" }));
const { initData } = await import("./sim_lib.ts");
const up = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U.citra) }, body: fd });
ok("Kas", "Citra upload bukti transfer", up.status === 200, await up.clone().text());
const payC = (await call("andi", "bills.list")).body.toApprove[0];
await cb("andi", `q:${payC.id}:ok`);
r = await call("citra", "home");
ok("Kas", "Bendahara konfirmasi lewat tombol bot → Citra lunas", r.body.pending.outstanding.length === 0);
tg.length = 0;
r = await call("andi", "bills.nudge", { id: kas.id });
ok("Kas", "Bendahara 'Ingatkan yang belum transfer' → Dewi & Eka", r.body.sent === 2 && sent(U.dewi.id).length === 1 && !sent(U.citra.id).length, r.body);
r = await call("dewi", "bills.nudge", { id: kas.id });
ok("Kas", "DM tidak bisa mengingatkan tagihan orang lain (403)", r.status === 403);

// ===== 6. Detail anggota (DL) =====
r = await call("fer", "members.detail", { id: id("Dewi") });
ok("Tim", "DL lihat detail Dewi: outstanding Rp50.000", r.body.outstanding?.[0]?.amount === 50000, r.body);
r = await call("citra", "members.detail", { id: id("Dewi") });
ok("Tim", "DM tidak bisa lihat detail anggota lain (403)", r.status === 403);

// ===== 7. Resolusi & notes pribadi =====
const res = (await call("dewi", "resolutions.save", { year: 2027, category: "keuangan", content: "Dana darurat 6x pengeluaran" })).body;
r = await call("eka", "resolutions.adopt", { id: res.id });
ok("Resolusi", "Probation belum submit tidak bisa ambil resolusi orang lain", r.status === 403);
r = await call("fer", "resolutions.list", { year: 2027 });
ok("Resolusi", "DL tidak melihat isi resolusi anggota (pribadi), hanya tahap", !JSON.stringify(r.body).includes("Dana darurat") && r.body.board.find((m: any) => m.name === "Dewi")?.stage === "draft");
await call("dewi", "notes.save", { title: "pribadi", body: "rahasia" });
ok("Notes", "Notes pribadi Dewi tidak terlihat DL", (await call("fer", "notes.list")).body.length === 0);

// ===== 8. Pengingat 18.00 =====
tg.length = 0;
const n = await (await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: '{"slot":"sore"}' })).json();
const who = Object.entries(U).filter(([, u]) => sent(u.id).length).map(([k]) => k);
ok("Pengingat", "18.00: hanya yang punya tindak lanjut (bukan Citra yang sudah beres, bukan orang asing)", !who.includes("citra") && !who.includes("asing"), { who, n });
log.push("   pengingat terkirim ke: " + who.join(", "));

// ===== 8b. Pengingat manual DL/CT =====
r = await call("dewi", "reminders.send", {});
ok("Pengingat manual", "DM tidak boleh memicu pengingat manual (403)", r.status === 403);
tg.length = 0;
r = await call("fer", "reminders.send", {});
ok("Pengingat manual", "DL memicu: terkirim ke yang punya tindak lanjut, bukan Citra/orang asing", r.status === 200 && r.body.sent > 0 && !sent(U.citra.id).length && !sent(U.asing.id).length, r.body);
const again = await call("fer", "reminders.send", {});
ok("Pengingat manual", "Tekan lagi langsung → ditolak 429 (jeda 5 menit)", again.status === 429, again.body);
await realFetch("http://localhost:8000/date/notify", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": "testcron" }, body: '{"slot":"sore","dry_run":true}' });

// ===== 9. Nonaktifkan bendahara =====
r = await call("fer", "members.set_status", { id: id("Andi"), status: "inactive" });
r = await call("dewi", "home");
ok("Nonaktif", "Andi (bendahara) dinonaktifkan → tagihan kas Dewi tetap ada, nama penerima tetap 'Andi'", r.body.pending.outstanding[0]?.title === "Kas Desember" && r.body.pending.outstanding[0]?.creditor_name === "Andi", r.body.pending.outstanding[0]);
r = await call("andi", "events.list");
ok("Nonaktif", "Andi tidak bisa akses data lagi (403)", r.status === 403);
r = await call("fer", "members.set_status", { id: id("Fer"), status: "inactive" });
ok("Nonaktif", "DL tidak bisa menonaktifkan diri sendiri", r.status === 400);
tg.length = 0;
await call("fer", "events.nudge", { id: ev.id });
ok("Nonaktif", "Anggota nonaktif tidak dapat pengingat", !sent(U.andi.id).length);

console.log(log.join("\n")); console.log(fails ? `\n${fails} GAGAL` : "\nSEMUA SKENARIO LULUS");
Deno.exit(fails ? 1 : 0);
