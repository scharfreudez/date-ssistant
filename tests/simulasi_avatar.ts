// Simulasi avatar & foto diri: simpan, ganti, hapus foto lama, hak akses, dan ikut backup.
// deno-lint-ignore-file no-explicit-any
const { bot, call, realFetch, U, upload } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
await new Promise((r) => setTimeout(r, 300));
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, i: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)}`); };
for (const w of ["fer", "andi", "eka"]) await bot({ message: { chat: { id: U[w].id, type: "private" }, from: U[w], text: "/start" } });
const ms = (await call("fer", "members.list")).body as any[], id = (n: string) => ms.find((m) => m.name === n).id;
await call("fer", "members.approve", { id: id("Andi"), accept: true }); // Eka tetap menunggu
const people = async (w: string) => (await call(w, "home")).body.people as any[];
const file = (type = "image/jpeg", size = 2000) => new File([new Uint8Array(size)], "a.jpg", { type });
const dbAv = async (n: string) => (await sql`select avatar from date.members where id = ${id(n)}`)[0].avatar as string | null;

let p = await people("andi");
ok("Awal: semua inisial, hanya anggota aktif", p.length === 2 && p.every((x) => !x.gen && !x.url), p);
ok("Avatar buatan tersimpan", (await call("andi", "profile.avatar", { avatar: "gen:3-1-0-2-1-0" })).status === 200 && (await people("fer")).find((x) => x.name === "Andi").gen === "3-1-0-2-1-0");
for (const bad of ["gen:1", "gen:3-1-0-2-1-0;x", "photo:avatars/x/y.jpg", "https://jahat.example/x.png"]) ok(`Ditolak: ${bad}`, (await call("andi", "profile.avatar", { avatar: bad })).status === 400);
let r = await upload("andi", "profile.avatar", file()); const first = await dbAv("Andi");
ok("Foto terunggah di folder miliknya", r.status === 200 && !!r.body.url && first!.startsWith(`photo:avatars/${id("Andi")}/`), [r, first]);
ok("Fer melihat foto Andi", !!(await people("fer")).find((x) => x.name === "Andi").url);
ok("Path foto tidak ikut terkirim", !/photo:avatars/.test(JSON.stringify((await call("andi", "home")).body)) && (await call("andi", "home")).body.me.avatar === "photo");
const bk = await (await realFetch("http://localhost:8000/date/backup", { headers: { "x-backup-secret": "testbackup" } })).json();
ok("Foto ikut backup Drive", bk.proofs.some((x: any) => "photo:" + x.path === first), bk.proofs);
await upload("andi", "profile.avatar", file());
ok("Ganti foto: path baru", (await dbAv("Andi")) !== first);
ok("Bukan gambar ditolak", (await upload("andi", "profile.avatar", file("image/svg+xml"))).status === 400);
ok("Lebih dari 1 MB ditolak", (await upload("andi", "profile.avatar", file("image/jpeg", 1100000))).status === 400);
ok("Foto Telegram: ditolak bila tidak ada", (await call("andi", "profile.avatar", { avatar: "tg" })).status === 400);
await sql`update date.members set photo_url = 'https://t.me/i/userpic/320/x.jpg' where id = ${id("Fer")}`;
ok("Foto Telegram tidak tampil tanpa dipilih", !(await people("andi")).find((x) => x.name === "Fer").url);
await call("fer", "profile.avatar", { avatar: "tg" });
ok("Foto Telegram tampil setelah dipilih", (await people("andi")).find((x) => x.name === "Fer").url === "https://t.me/i/userpic/320/x.jpg");
await call("andi", "profile.avatar", { avatar: "" });
ok("Kembali ke inisial", (await dbAv("Andi")) === null);
ok("Yang belum disetujui tidak bisa mengubah atau melihat", (await call("eka", "profile.avatar", { avatar: "gen:3-1-0-2-1-0" })).status === 403 && !(await call("eka", "home")).body.people);
console.log(`\n${pass} lulus, ${fail} gagal`); await sql.end(); Deno.exit(0);
