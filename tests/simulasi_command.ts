// Simulasi command bot (tanpa AI), penerima klaim selain pengaju, dan persetujuan penerima patungan.
// deno-lint-ignore-file no-explicit-any
const { bot, realFetch, tg, U, initData } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
const { COMMANDS } = await import("../supabase/functions/date/commands.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)}`); };
const NAMES = ["Fer", "Sherli", "Dewi", "Andi", "Citra"]; NAMES.forEach((n, i) => U[n] = { id: 8001 + i, first_name: n });
const call = async (w: string, action: string, d: any = {}) => {
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": await initData(U[w]) }, body: JSON.stringify({ action, ...d }) });
  return { s: r.status, b: await r.json() };
};
const form = async (w: string, action: string, d: any) => {
  const fd = new FormData(); fd.append("action", action); for (const [k, v] of Object.entries(d)) fd.append(k, String(v));
  fd.append("file", new File([new Uint8Array([255, 216, 255])], "a.jpg", { type: "image/jpeg" }));
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": await initData(U[w]) }, body: fd });
  return { s: r.status, b: await r.json() };
};
const last = (w: string) => { const m = tg.filter((x) => x.method === "sendMessage" && x.body?.chat_id == U[w].id).pop(); return { t: String(m?.body.text ?? ""), k: ((m?.body.reply_markup?.inline_keyboard ?? []) as any[][]).flat() }; };
const say = async (w: string, text: string) => { await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text } }); return last(w); };
const photo = async (w: string, id = "foto1") => { await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], photo: [{ file_id: "kecil" }, { file_id: id }] } }); return last(w); };
const press = async (w: string, data: string) => { await bot({ callback_query: { id: "q", from: U[w], data, message: { chat: { id: U[w].id }, message_id: 1 } } }); return last(w); };
const btn = (m: any, re: RegExp) => m.k.find((b: any) => re.test(b.text))?.callback_data ?? "";
const answered = () => tg.filter((x) => x.method === "answerCallbackQuery").pop()?.body.text ?? "";
const n = async (q: any) => (await q)[0].n;

for (const x of NAMES) await say(x, "/start");
const ms = (await call("Fer", "members.list")).b as any[], id = (x: string) => ms.find((m) => m.name === x).id;
ok("Pendaftar belum disetujui tidak bisa pakai command", /menunggu persetujuan/.test((await say("Dewi", "/saldo_kas")).t));
for (const x of NAMES.slice(1)) { await call("Fer", "members.approve", { id: id(x), accept: true }); await call("Fer", "members.set_role", { id: id(x), role: x === "Sherli" ? "ct" : "dm" }); }
await sql`update date.members set bot_started = true, bank_name = 'BCA', bank_account = '99' || right(telegram_id::text, 4), bank_holder = first_name where first_name <> 'Citra'`;
const ev = (await call("Fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: new Date(Date.now() + 864e5).toISOString(), absen_url: "https://myjpcc.org/a/1", broadcast: false })).b.event;
await call("Fer", "duties.save", { event_id: ev.id, role: "Konsumsi", member_ids: [id("Dewi"), id("Andi")], notify: false });

console.log("— Command dasar");
ok("Nama command sah menurut Telegram & semua terdaftar", COMMANDS.length === 8 && COMMANDS.every((c) => /^[a-z0-9_]{1,32}$/.test(c.command) && c.description.length <= 256));
let m = await say("Dewi", "/bantuan"); ok("/bantuan memuat semua command", COMMANDS.filter((c) => c.command !== "bantuan").every((c) => m.t.includes("/" + c.command)), m.t);
m = await say("Dewi", "/hadir"); ok("/hadir memberi tombol", /belum menjawab/.test(m.t) && !!btn(m, /Hadir/), m); await press("Dewi", btn(m, /Hadir/));
ok("/hadir lagi menampilkan jawaban", /Jawabanmu sekarang: <b>Hadir/.test((await say("Dewi", "/hadir")).t));
m = await say("Dewi", "/jadwal"); ok("/jadwal memuat acara + tugasku + partner + tombol Siap", /Tugasmu: <b>Konsumsi<\/b> bareng Andi/.test(m.t) && !!btn(m, /Siap/), m);
m = await say("Citra", "/jadwal"); ok("Anggota tanpa tugas tidak melihat tugas orang", !/Konsumsi/.test(m.t) && /DATE Mingguan/.test(m.t), m.t);
ok("DL melihat semua petugas", /Konsumsi: Dewi .*Andi/.test((await say("Fer", "/jadwal")).t));
m = await say("Dewi", "/absen_myjpcc"); ok("/absen_myjpcc memberi link acara", m.k[0]?.url === "https://myjpcc.org/a/1", m);
ok("/saldo_kas", /Saldo kas Rp0/.test((await say("Dewi", "/saldo_kas@date_test_bot")).t));
ok("/bayar tanpa tagihan", /Tidak ada yang perlu dibayar/.test((await say("Dewi", "/bayar")).t));
ok("Teks bebas tanpa command diarahkan ke bantuan", /\/bantuan/.test((await say("Dewi", "halo bot")).t));

console.log("— /tagihan");
await say("Dewi", "/tagihan"); m = await say("Dewi", "Bakmi GM\nDewi: 90.000 (Bakmi)\nAndi: 80.000 (Pangsit)\nBudi: 70.000\nTotal: 250.000");
ok("Salah: ditunjukkan, tidak ada tombol jalankan", /Budi/.test(m.t) && /Harus diperbaiki/.test(m.t) && !btn(m, /jalankan/i), m);
m = await say("Dewi", "Bakmi GM\nDewi: 90.000 (Bakmi)\nAndi: 80.000 (Pangsit)\nCitra: 70.000 (Jus)\nTotal: 240.000");
ok("Kirim ulang memperbaiki draft yang sama", /Tidak ada yang dobel/.test(m.t) && await n(sql`select count(*)::int n from date.bill_drafts`) === 1 && await n(sql`select count(*)::int n from date.bills`) === 0, m);
const run = btn(m, /Jalankan/); m = await press("Dewi", run);
ok("Jalankan → 2 orang ditagih dengan pesanannya", /2 orang/.test(m.t) && /Pesanan: Pangsit/.test(last("Andi").t) && !/Jus/.test(last("Andi").t), last("Andi").t);
await press("Dewi", run); ok("Tombol lama ditekan lagi tidak membuat tagihan kedua", await n(sql`select count(*)::int n from date.bills`) === 1 && /sudah/.test(answered()), answered());
await say("Dewi", "/tagihan"); m = await say("Dewi", "Dewi 10.000 (a)\nAndi 20.000 (b)\nTotal 30.000"); ok("Tanpa judul → ditanya", /untuk apa/.test(m.t), m.t);
m = await say("Dewi", "Parkir"); ok("Judul dijawab → cek akhir", /Cek akhir: Parkir/.test(m.t), m.t);
await press("Dewi", btn(m, /Batalkan/)); ok("Batalkan", await n(sql`select count(*)::int n from date.bill_drafts where status = 'cancelled'`) === 1);
m = await say("Dewi", "/tagihan\nDewi 10.000\nmakasih semua"); ok("Baris tak terbaca disebutkan", /makasih semua/.test(m.t), m.t);

console.log("— Membantu menghitung untuk orang lain");
m = await say("Dewi", "/tagihan Bowling\nTransfer ke: Andi\nDewi: 50.000 (main)\nAndi: 50.000 (main)\nTotal: 100.000"); ok("Penerima lain terbaca", /Transfer ke Andi/.test(m.t), m.t);
m = await press("Dewi", btn(m, /alankan/)); ok("Menunggu persetujuan, belum ada tagihan", /disetujui/.test(m.t) && await n(sql`select count(*)::int n from date.bills`) === 1, m.t);
let a = last("Andi"); ok("Penerima dapat rincian + tombol", /menghitungkan tagihan untukmu/.test(a.t) && !!btn(a, /Setuju/), a);
await press("Citra", btn(a, /Setuju/)); ok("Orang lain tidak bisa menyetujui", await n(sql`select count(*)::int n from date.bills`) === 1);
await press("Andi", btn(a, /Belum benar/)); ok("Ditolak → kembali ke pembuat", /belum menyetujui/.test(last("Dewi").t));
const dr = (await call("Dewi", "kas.home")).b.drafts[0]; await call("Dewi", "drafts.run", { id: dr.id, checked: true });
await press("Andi", btn(last("Andi"), /Setuju/));
const bl = (await sql`select creditor_id, created_by from date.bills where title = 'Bowling'`)[0]; ok("Disetujui → uang ke Andi, dibuat Dewi, Dewi ditagih", bl?.creditor_id === id("Andi") && bl?.created_by === id("Dewi") && (await call("Dewi", "bills.list")).b.toPay.length === 1, bl);

console.log("— /bayar");
m = await say("Dewi", "/bayar"); ok("Daftar tagihan", !!btn(m, /Bowling/), m);
const pb = btn(m, /Bowling/); m = await press("Dewi", pb); ok("Rekening & nominal tampil", /BCA 998004/.test(m.t) && /50\.000/.test(m.t), m.t);
ok("Teks saat diminta foto", /foto/.test((await say("Dewi", "sudah ya")).t));
m = await photo("Dewi"); ok("Foto → bukti terkirim ke penerima", /Bukti Rp50\.000 terkirim ke Andi/.test(m.t) && await n(sql`select count(*)::int n from date.payments where status = 'submitted'`) === 1, m.t);
await press("Dewi", pb); ok("Tombol lama tidak berlaku", /tidak berlaku/.test(answered()), answered());

console.log("— /klaim");
const start = async (w: string, cat: string) => press(w, btn(await say(w, "/klaim"), new RegExp(cat)));
m = await start("Dewi", "Snack"); m = await press("Dewi", btn(m, /DATE Mingguan/)); m = await say("Dewi", "95rb"); m = await press("Dewi", btn(m, /Rekening saya/)); m = await photo("Dewi", "s1");
ok("Klaim snack ke rekening sendiri", /Cek akhir klaim/.test(m.t) && /95\.000/.test(m.t) && /rekeningmu/.test(m.t), m.t);
await press("Dewi", btn(m, /alankan/)); ok("Pemegang kas dikabari", /Klaim baru/.test(last("Fer").t));
m = await start("Dewi", "Kue"); await say("Dewi", "Citra"); m = await say("Dewi", "abc"); ok("Nominal bukan angka ditanya lagi", /belum terbaca/.test(m.t));
m = await say("Dewi", "200.000"); m = await press("Dewi", btn(m, /Rekening lain/)); m = await say("Dewi", "BCA 123"); ok("Rekening tidak lengkap ditanya lagi", /dipisah koma/.test(m.t));
await say("Dewi", "BCA, 1234567890, Toko Kue Manis"); m = await photo("Dewi", "s2"); ok("Rekening lain: diminta cek nomornya", /Toko Kue Manis/.test(m.t) && /Cek lagi nomornya/.test(m.t), m.t);
await press("Dewi", btn(m, /alankan/)); ok("Pemegang kas melihat rekening toko", /1234567890/.test(last("Fer").t), last("Fer").t);
m = await start("Dewi", "Lainnya"); await say("Dewi", "Tisu"); m = await say("Dewi", "30.000"); m = await press("Dewi", btn(m, /Anggota lain/)); ok("Rekening kosong ditandai di daftar", !!btn(m, /Citra \(rekening belum/), m.k);
await press("Dewi", btn(m, /^Andi/)); m = await photo("Dewi", "s3"); ok("Nomor rekening Andi tidak tampil ke Dewi", /Dibayarkan ke Andi/.test(m.t) && !/998004/.test(m.t), m.t);
await press("Dewi", btn(m, /alankan/));
const cl = await sql`select * from date.claims order by created_at`, tisu = cl.find((x: any) => x.title === "Tisu")!, kue = cl.find((x: any) => x.category === "kue")!;
ok("API juga menyembunyikan nomor rekening orang lain", (await call("Dewi", "kas.home")).b.claims.find((c: any) => c.id === tisu.id).bank === null && /998004/.test((await call("Fer", "kas.home")).b.claims.find((c: any) => c.id === tisu.id).bank));
tg.length = 0; await form("Fer", "claims.pay", { id: tisu.id }); ok("Bukti ke penerima dan pengaju", tg.filter((x) => x.method === "sendPhoto").length === 2);
await press("Dewi", `k:${tisu.id}:ok`); ok("Pengaju tidak bisa menjawab untuk Andi", (await sql`select status from date.claims where id = ${tisu.id}`)[0].status === "paid");
await press("Andi", `k:${tisu.id}:ok`); ok("Andi menjawab → selesai", (await sql`select status from date.claims where id = ${tisu.id}`)[0].status === "done");
await form("Fer", "claims.pay", { id: kue.id }); await press("Dewi", `k:${kue.id}:ok`); ok("Rekening toko: pengaju yang menjawab", (await sql`select status from date.claims where id = ${kue.id}`)[0].status === "done");
const rp = (await call("Citra", "kas.report")).b.expenses; ok("Laporan menyebut penerima tanpa nomor rekening", rp.some((x: any) => x.payee === "Toko Kue Manis" && x.who === "Dewi") && rp.some((x: any) => x.payee === "Andi") && !/1234567890|998004/.test(JSON.stringify(rp)), rp);
ok("Rekening anggota kosong tidak bisa dijalankan", (await form("Dewi", "claims.save", { category: "lain", title: "x", amount: 1000, payee: id("Citra") })).b.review.can_run === false);
await start("Dewi", "Kue"); ok("/batal menghentikan", /dibatalkan/.test((await say("Dewi", "/batal")).t) && /\/bantuan/.test((await say("Dewi", "Citra")).t));
await start("Dewi", "Kue"); await sql`update date.bot_sessions set updated_at = now() - interval '2 hours'`; ok("Sesi lebih dari 1 jam kedaluwarsa", /\/bantuan/.test((await say("Dewi", "Citra")).t));
{ // mode produksi: dijawab seketika, dikerjakan di latar belakang, update yang dikirim ulang dilewati
  const jobs: Promise<unknown>[] = []; (globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => jobs.push(p) };
  const upd = { update_id: 77, message: { chat: { id: U.Dewi.id, type: "private" }, from: U.Dewi, text: "/saldo_kas" } };
  tg.length = 0; const a1 = await bot(upd); await bot(upd); await Promise.all(jobs);
  ok("Update dikirim ulang Telegram hanya dikerjakan sekali", a1.status === 200 && tg.filter((x) => x.method === "sendMessage").length === 1);
  jobs.length = 0; tg.length = 0;
  await realFetch("http://localhost:8000/date/bot", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "salah" }, body: JSON.stringify({ ...upd, update_id: 78 }) }); await Promise.all(jobs);
  ok("Secret webhook salah tidak dikerjakan", tg.length === 0); delete (globalThis as any).EdgeRuntime;
}
ok("Isi callback tombol ≤ 64 byte", tg.flatMap((x) => (x.body?.reply_markup?.inline_keyboard ?? []).flat()).every((b: any) => !b.callback_data || b.callback_data.length <= 64));
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(0);
