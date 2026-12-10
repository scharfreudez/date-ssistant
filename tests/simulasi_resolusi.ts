// Simulasi alur resolusi: tulis → submit → pool → ambil → tetapkan, plus percobaan menembus celah.
import { bot, call, sent, tg, U } from "./sim_lib.ts";
U.fajar = { id: 1006, first_name: "Fajar" };
await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
const dbm = await import("/home/claude/date-ssistant/supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let fails = 0; const log: string[] = [];
const ok = (sec: string, name: string, cond: boolean, extra?: unknown) => { log.push(`${cond ? "✅" : "❌"} [${sec}] ${name}${cond ? "" : "  → " + JSON.stringify(extra)?.slice(0, 300)}`); if (!cond) fails++; };
const start = (w: string) => bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const Y = 2027;
for (const w of ["fer", "andi", "citra", "dewi", "eka", "fajar"]) await start(w);
const ms = (await call("fer", "members.list")).body; const id = (n: string) => ms.find((m: any) => m.name === n).id;
for (const n of ["Andi", "Citra", "Dewi", "Eka"]) await call("fer", "members.approve", { id: id(n), accept: true });
await call("fer", "members.set_role", { id: id("Andi"), role: "ct" });
await call("fer", "members.set_role", { id: id("Citra"), role: "dm" });
await call("fer", "members.set_role", { id: id("Dewi"), role: "dm" });
// Fajar dibiarkan pending (belum disetujui)

const add = (w: string, category: string, content: string) => call(w, "resolutions.save", { year: Y, category, content });
const list = async (w: string) => (await call(w, "resolutions.list", { year: Y })).body;
const pool = (w: string) => call(w, "resolutions.pool", { year: Y });

// ---------- 1. Menulis (privat) ----------
await add("citra", "kesehatan", "Lari 5K tiap minggu");
await add("citra", "keuangan", "Dana darurat 6x pengeluaran");
let l = await list("andi");
ok("Tulis", "Papan: Citra 'Masih menulis', Andi 'Belum mulai'", l.board.find((m: any) => m.name === "Citra").stage === "draft" && l.board.find((m: any) => m.name === "Andi").stage === "none", l.board);
ok("Tulis", "Papan hanya berisi tahap, tanpa isi/jumlah resolusi", !JSON.stringify(l.board).includes("Lari") && !("count" in l.board[0]));
ok("Tulis", "Andi (CT) tidak melihat isi resolusi Citra di list", !JSON.stringify(l).includes("Lari 5K"));
ok("Tulis", "Papan berisi 5 anggota aktif (pending Fajar tidak ikut)", l.board.length === 5 && !l.board.some((m: any) => m.name === "Fajar"), l.board.map((m: any) => m.name));
let r = await pool("citra");
ok("Tulis", "Belum submit → pool ditolak", r.status === 403, r.body);
r = await pool("fer");
ok("Tulis", "DL pun belum submit → pool ditolak", r.status === 403, r.body);
r = await call("fajar", "resolutions.list", { year: Y });
ok("Tulis", "Pendaftar pending tidak bisa akses resolusi", r.status === 403);

// ---------- 2. Submit ----------
r = await call("citra", "resolutions.submit", { year: Y });
ok("Submit", "Submit dengan 2 resolusi ditolak (minimal 3)", r.status === 400 && /minimal 3/.test(r.body.error), r.body);
await add("citra", "relasi", "Telepon orang tua tiap minggu");
r = await call("citra", "resolutions.submit", { year: Y });
ok("Submit", "Submit dengan 3 resolusi berhasil", r.body.ok === true, r.body);
r = await call("citra", "resolutions.submit", { year: Y });
ok("Submit", "Submit dua kali ditolak", r.status === 400);
r = await pool("citra");
ok("Pool", "Baru 1 orang submit → pool terkunci (anonimitas)", r.body.locked === true && r.body.items.length === 0, r.body);

for (const [w, items] of Object.entries({
  dewi: [["karier", "Naik jabatan jadi supervisor"], ["kesehatan", "Tidur sebelum jam 11"], ["pengembangan", "Baca 12 buku"]],
  andi: [["kesehatan", "Lari 5K tiap minggu"], ["gaya_hidup", "Solo trip ke Jepang"], ["keuangan", "Investasi reksa dana rutin"]],
  fer: [["karier", "Lulus Chartered Accountant"], ["keuangan", "Lunasi KPR lebih cepat"], ["relasi", "Quality time mingguan dengan Klara"]],
})) { for (const [c, t] of items) await add(w, c, t); }
await call("dewi", "resolutions.submit", { year: Y });
r = await pool("citra");
ok("Pool", "2 orang submit → masih terkunci", r.body.locked === true, r.body);
await call("andi", "resolutions.submit", { year: Y });
r = await pool("citra");
ok("Pool", "3 orang submit → pool terbuka", r.body.locked === false, r.body);
const cp = r.body.items;
ok("Pool", "Pool Citra = 6 resolusi Dewi + Andi, tanpa miliknya sendiri", cp.length === 6 && !cp.some((x: any) => x.content.startsWith("Telepon")), cp.map((x: any) => x.content));
ok("Pool", "Pool tidak memuat nama/ID penulis", cp.every((x: any) => !("member_id" in x) && !("author" in x) && !("created_at" in x)), cp[0]);
ok("Pool", "Resolusi Fer (belum submit) tidak masuk pool", !cp.some((x: any) => x.content.includes("Chartered")));
ok("Pool", "Urutan pool berdasarkan isi, bukan waktu tulis", JSON.stringify(cp.map((x: any) => x.content)) === JSON.stringify([...cp].sort((a: any, b: any) => a.category.localeCompare(b.category) || a.content.localeCompare(b.content, "id")).map((x: any) => x.content)));

// ---------- 3. Ambil inspirasi ----------
const tidur = cp.find((x: any) => x.content === "Tidur sebelum jam 11");
r = await call("citra", "resolutions.adopt", { id: tidur.id });
ok("Ambil", "Citra ambil 'Tidur sebelum jam 11'", r.body.ok === true, r.body);
r = await call("citra", "resolutions.adopt", { id: tidur.id });
ok("Ambil", "Ambil item yang sama dua kali ditolak", r.status === 400);
r = await call("eka", "resolutions.adopt", { id: tidur.id });
ok("Ambil", "Eka (belum submit) tidak bisa ambil lewat API langsung", r.status === 403, r.body);
const ferRes = (await list("fer")).mine[0];
r = await call("citra", "resolutions.adopt", { id: ferRes.id });
ok("Ambil", "Ambil resolusi orang yang belum submit (ID ditebak) ditolak", r.status === 404, r.body);
const citraOwn = (await list("citra")).mine.find((x: any) => x.content.startsWith("Telepon"));
r = await call("dewi", "resolutions.adopt", { id: citraOwn.id });
ok("Ambil", "Dewi ambil resolusi Citra", r.body.ok === true);
let dp = (await pool("dewi")).body.items;
ok("Pool", "Salinan hasil ambil tidak muncul dobel di pool", dp.filter((x: any) => x.content === "Tidur sebelum jam 11").length === 0 && cp.filter((x: any) => x.content === "Tidur sebelum jam 11").length === 1);
ok("Pool", "Jumlah 'diambil N orang' tercatat", dp.find((x: any) => x.content.startsWith("Telepon"))?.adopt_count === 1, dp);
l = await list("citra");
ok("Ambil", "Salinan di daftar Citra bertanda 'dari pool' dan bisa diubah", l.mine.some((x: any) => x.adopted && x.content === "Tidur sebelum jam 11"));
const copy = l.mine.find((x: any) => x.adopted);
r = await call("citra", "resolutions.save", { id: copy.id, content: "Tidur sebelum jam 10.30" });
ok("Ambil", "Salinan bisa diubah sebelum ditetapkan", r.body.content === "Tidur sebelum jam 10.30", r.body);
// sumber dihapus pemiliknya → salinan tidak boleh muncul sebagai tulisan asli di pool
await call("dewi", "resolutions.delete", { id: tidur.id });
dp = (await pool("andi")).body.items;
ok("Celah", "Sumber dihapus → salinan Citra tetap tidak muncul di pool sebagai tulisan asli", !dp.some((x: any) => x.content.startsWith("Tidur")), dp.map((x: any) => x.content));

// ---------- 4. Tetapkan ----------
r = await call("fer", "resolutions.finalize", { year: Y });
ok("Tetapkan", "Tetapkan tanpa submit ditolak", r.status === 400);
r = await call("citra", "resolutions.toggle", { id: copy.id, done: true });
ok("Tetapkan", "Centang tercapai sebelum ditetapkan ditolak", r.status === 400);
r = await call("citra", "resolutions.finalize", { year: Y });
ok("Tetapkan", "Citra menetapkan resolusi", r.body.ok === true);
r = await add("citra", "karier", "Tambahan setelah final");
ok("Tetapkan", "Setelah ditetapkan, tambah resolusi ditolak", r.status === 400 && /Ubah lagi/.test(r.body.error), r.body);
r = await call("citra", "resolutions.save", { id: copy.id, content: "x" });
ok("Tetapkan", "Setelah ditetapkan, ubah isi ditolak", r.status === 400);
r = await call("citra", "resolutions.delete", { id: copy.id });
ok("Tetapkan", "Setelah ditetapkan, hapus ditolak", r.status === 400);
const andiItem = (await pool("citra")).body.items[0];
r = await call("citra", "resolutions.adopt", { id: andiItem.id });
ok("Tetapkan", "Setelah ditetapkan, ambil dari pool ditolak", r.status === 400);
ok("Tetapkan", "Pool tetap bisa dilihat (read-only) setelah ditetapkan", (await pool("citra")).body.can_adopt === false);
r = await call("citra", "resolutions.toggle", { id: copy.id, done: true });
ok("Tetapkan", "Setelah ditetapkan, centang tercapai bisa", r.body.done === true, r.body);
r = await call("citra", "resolutions.reopen", { year: Y });
l = await list("andi");
ok("Tetapkan", "'Ubah lagi' → papan Citra kembali 'Sudah submit'", r.body.ok && l.board.find((m: any) => m.name === "Citra").stage === "submitted");
await call("citra", "resolutions.finalize", { year: Y });
{ // Notes permanen dari resolusi final
  let n = (await call("citra", "notes.list")).body.filter((x: any) => x.title === `Resolusi ${Y}`);
  ok("Notes", "Final → masuk Notes pribadi Citra 'Resolusi <tahun>' (satu catatan, tidak dobel setelah tetapkan ulang)", n.length === 1 && n[0].body.includes("• ") && n[0].body.includes("Dana darurat") && n[0].body.includes("\n\n"), n);
  await call("citra", "resolutions.reopen", { year: Y });
  n = (await call("citra", "notes.list")).body.filter((x: any) => x.title === `Resolusi ${Y}`);
  ok("Notes", "Resolusi dibuka lagi → catatan tetap ada (permanen)", n.length === 1);
  await call("citra", "resolutions.finalize", { year: Y });
  ok("Notes", "Tidak terlihat orang lain", !(await call("andi", "notes.list")).body.some((x: any) => x.title === `Resolusi ${Y}`));
}

// ---------- 5. Privasi & peran ----------
r = await call("andi", "resolutions.save", { id: copy.id, content: "dibajak" });
ok("Privasi", "CT tidak bisa mengubah resolusi orang lain", r.status === 404);
r = await call("andi", "resolutions.delete", { id: copy.id });
ok("Privasi", "CT tidak bisa menghapus resolusi orang lain", r.status === 404);
r = await call("andi", "resolutions.toggle", { id: copy.id, done: false });
ok("Privasi", "CT tidak bisa mencentang resolusi orang lain", r.status === 404);
l = await list("fer");
ok("Privasi", "DL tidak melihat isi resolusi anggota lain di list", !JSON.stringify(l).includes("Telepon") && !JSON.stringify(l).includes("Lari"));
r = await call("citra", "resolutions.save", { year: Y, category: "hackers", content: "x" });
ok("Validasi", "Kategori tak dikenal ditolak", r.status === 400);
r = await call("citra", "resolutions.list", { year: 1999 });
ok("Validasi", "Tahun tidak valid ditolak", r.status === 400);
for (let i = 0; i < 10; i++) await add("eka", "gaya_hidup", `spam ${i}`);
r = await add("eka", "gaya_hidup", "spam 11");
ok("Validasi", "Maksimal 10 per bidang (cegah banjir pool)", r.status === 400 && /Maksimal 10/.test(r.body.error), r.body);

// ---------- 6. Nudge ----------
tg.length = 0;
r = await call("citra", "resolutions.nudge", { year: Y });
ok("Nudge", "DM tidak bisa mengirim pengingat", r.status === 403);
r = await call("andi", "resolutions.nudge", { year: Y });
ok("Nudge", "CT ingatkan yang belum submit (Fer & Eka)", r.body.sent === 2 && r.body.total === 2, r.body);
ok("Nudge", "Citra (sudah tetapkan) tidak dapat pengingat", sent(U.citra.id).length === 0);
ok("Nudge", "Pengingat ke Eka tidak berisi isi resolusi siapa pun", sent(U.eka.id).length === 1 && !JSON.stringify(sent(U.eka.id)).includes("Lari"));

// ---------- 7. Anggota dinonaktifkan ----------
await call("fer", "members.set_status", { id: id("Dewi"), status: "inactive" });
l = await list("andi");
ok("Nonaktif", "Dewi nonaktif hilang dari papan", !l.board.some((m: any) => m.name === "Dewi"));
dp = (await pool("andi")).body.items;
ok("Nonaktif", "Resolusi Dewi tetap di pool (anonim)", dp.some((x: any) => x.content === "Baca 12 buku"));

console.log(log.join("\n"));
console.log(`\n${log.length - fails}/${log.length} lulus`);
await dbm.sql.end();
Deno.exit(fails ? 1 : 0);
