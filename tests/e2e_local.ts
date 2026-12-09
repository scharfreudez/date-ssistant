// E2E lokal: jalankan date-api terhadap Postgres lokal, Telegram & Storage dimock.
const realFetch = globalThis.fetch;
const tgCalls: { method: string; body: any }[] = [];
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("https://api.telegram.org/")) {
    const method = url.split("/").pop()!;
    let body: any = {};
    try { body = typeof init?.body === "string" ? JSON.parse(init.body) : {}; } catch { /* form */ }
    tgCalls.push({ method, body });
    return new Response(JSON.stringify({ ok: true, result: {} }));
  }
  return realFetch(input, init);
}) as typeof fetch;

const TOKEN = Deno.env.get("DATE_BOT_TOKEN")!;
async function initData(user: Record<string, unknown>) {
  const enc = new TextEncoder();
  const f: Record<string, string> = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  const dcs = Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join("\n");
  const k1 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sec = await crypto.subtle.sign("HMAC", k1, enc.encode(TOKEN));
  const k2 = await crypto.subtle.importKey("raw", sec, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = [...new Uint8Array(await crypto.subtle.sign("HMAC", k2, enc.encode(dcs)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return new URLSearchParams({ ...f, hash: h }).toString();
}

await import("/home/claude/date-ssistant/supabase/functions/date/index.ts");
await new Promise((r) => setTimeout(r, 300));

const U = {
  fer: { id: 1001, first_name: "Fer", allows_write_to_pm: true },
  citra: { id: 1002, first_name: "Citra" },
  eka: { id: 1003, first_name: "Eka" },
};
const ids: Record<string, string> = {};
for (const [k, u] of Object.entries(U)) ids[k] = await initData(u);

let fails = 0;
const check = (name: string, cond: boolean, extra?: unknown) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`, cond ? "" : JSON.stringify(extra)?.slice(0, 300));
  if (!cond) fails++;
};
async function call(who: string, action: string, data: Record<string, unknown> = {}) {
  const r = await realFetch("http://localhost:8000/date/api", {
    method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": ids[who] },
    body: JSON.stringify({ action, ...data }),
  });
  return { status: r.status, body: await r.json() };
}

// 1. login pertama jadi DL, berikutnya Probation + DL dikabari
let r = await call("fer", "home");
check("Fer (pertama) jadi DL", r.body.me?.role === "dl", r.body);
tgCalls.length = 0;
r = await call("citra", "home");
check("Citra jadi Probation", r.body.me?.role === "probation", r.body);
check("DL dikabari anggota baru", tgCalls.some((c) => c.method === "sendMessage" && c.body.chat_id == 1001 && /Anggota baru/.test(c.body.text)), tgCalls);
await call("eka", "home");
// login palsu ditolak
const bad = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": ids.fer.replace("Fer", "Fex") }, body: "{}" });
check("initData palsu ditolak 401", bad.status === 401);

// 2. peran
const members = (await call("fer", "members.list")).body;
const mid = (n: string) => members.find((m: any) => m.name === n).id;
r = await call("fer", "members.set_role", { id: mid("Citra"), role: "dm" });
check("DL ubah Citra -> DM", r.status === 200, r.body);
await call("fer", "members.set_role", { id: mid("Eka"), role: "dm" });
r = await call("citra", "members.set_role", { id: mid("Eka"), role: "ct" });
check("DM tidak bisa ubah peran (403)", r.status === 403, r.body);
r = await call("citra", "members.list");
check("DM hanya dapat id+nama anggota", r.body.every((m: any) => Object.keys(m).sort().join() === "id,name"), r.body[0]);

// 3. acara + RSVP
tgCalls.length = 0;
r = await call("fer", "events.create", { kind: "date", title: "DATE Mingguan", starts_at: new Date(Date.now() + 2 * 86400e3).toISOString(), location: "Kopi" });
const evId = r.body.event?.id;
check("DL buat acara + broadcast 3 orang", !!evId && r.body.sent === 3, r.body);
r = await call("citra", "events.create", { title: "x", starts_at: new Date().toISOString() });
check("DM tidak bisa buat acara (403)", r.status === 403);
await call("citra", "rsvp.set", { event_id: evId, status: "hadir" });
r = await call("eka", "events.list");
const evEka = r.body.events.find((e: any) => e.id === evId);
check("DM lihat angka saja, tanpa nama", evEka.count.hadir === 1 && evEka.hadir === undefined, evEka);
r = await call("fer", "events.list");
check("DL lihat nama yang hadir", r.body.events.find((e: any) => e.id === evId).hadir.includes("Citra"));

// 4. jadwal tugas + chat
tgCalls.length = 0;
r = await call("fer", "duties.save", { event_id: evId, role: "Konsumsi", member_ids: [mid("Citra"), mid("Fer")] });
const dutyId = r.body.duty?.id;
check("Jadwal konsumsi dibuat, 2 orang dikabari", !!dutyId && r.body.sent === 2, r.body);
check("Pesan tugas punya tombol Siap", tgCalls.some((c) => JSON.stringify(c.body.reply_markup ?? {}).includes(`d:${dutyId}:y`)));
r = await call("eka", "duties.list");
check("Eka (tidak bertugas) tidak lihat jadwal orang lain", r.body.duties.length === 0, r.body);
r = await call("eka", "duties.messages", { duty_id: dutyId });
check("Eka tidak bisa buka chat tugas (403)", r.status === 403);
await call("citra", "duties.respond", { duty_id: dutyId, status: "confirmed" });
tgCalls.length = 0;
r = await call("citra", "duties.post", { duty_id: dutyId, body: "Aku bawa nasi kotak 15" });
check("Chat tugas tersimpan & partner dikabari", r.status === 200 && tgCalls.some((c) => c.body.chat_id == 1001 && /nasi kotak/.test(c.body.text)), tgCalls);
r = await call("fer", "duties.messages", { duty_id: dutyId });
check("Partner lihat pesan chat", r.body.messages?.[0]?.body === "Aku bawa nasi kotak 15");

// 5. notes acara
await call("eka", "event_notes.save", { event_id: evId, body: "Pertanyaan: 1. ... link https://alkitab.mobi" });
r = await call("citra", "event_notes.list", { event_id: evId });
check("Notes acara terlihat semua anggota + nama penulis", r.body.notes?.[0]?.name === "Eka", r.body);
r = await call("citra", "event_notes.delete", { id: r.body.notes[0].id });
check("DM tidak bisa hapus notes orang lain", r.status === 403);

// 6. tagihan
tgCalls.length = 0;
r = await call("citra", "bills.create", { kind: "patungan", title: "Kado Andi", bank_info: "BCA 123", items: [{ debtor_id: mid("Eka"), amount: 75000 }] });
check("DM buat patungan, Eka dikabari", r.status === 200 && tgCalls.some((c) => c.body.chat_id == 1003), r.body);
r = await call("citra", "bills.create", { kind: "kas", title: "Kas", items: [{ debtor_id: mid("Eka"), amount: 1 }] });
check("DM tidak bisa buat uang kas (403)", r.status === 403);
r = await call("eka", "home");
const item = r.body.pending.outstanding[0];
check("Outstanding Eka Rp75.000 (angka, bukan string)", item?.amount === 75000 && r.body.pending.outstandingUnpaidTotal === 75000, r.body.pending);
r = await call("fer", "bills.list");
check("DL lihat semua tagihan", r.body.managed.some((b: any) => b.title === "Kado Andi"));
r = await call("eka", "items.confirm", { item_id: item.id });
check("Debitur tidak bisa konfirmasi sendiri (403)", r.status === 403);
r = await call("citra", "items.confirm", { item_id: item.id, accept: true });
check("Penerima tandai lunas", r.body.status === "paid", r.body);
r = await call("eka", "home");
check("Outstanding Eka jadi kosong", r.body.pending.outstanding.length === 0);

// 7. resolusi
const rs = (await call("citra", "resolutions.save", { year: 2027, category: "kesehatan", content: "Lari 5K tiap minggu" })).body;
r = await call("eka", "resolutions.list", { year: 2027 });
check("DM lihat resolusi orang lain tanpa nama", r.body[0]?.author === null && r.body[0]?.member_id === null, r.body[0]);
r = await call("eka", "resolutions.adopt", { id: rs.id });
check("DM ambil resolusi", r.status === 200);
r = await call("eka", "resolutions.adopt", { id: rs.id });
check("Tidak bisa ambil dua kali", r.status === 400);
r = await call("fer", "resolutions.list", { year: 2027 });
check("DL lihat nama penulis + jumlah diambil", r.body.find((x: any) => x.id === rs.id)?.author === "Citra" && r.body.find((x: any) => x.id === rs.id)?.adopt_count === 1);

// 8. notes pribadi
await call("citra", "notes.save", { title: "rahasia", body: "isi" });
r = await call("fer", "notes.list");
check("DL tidak bisa lihat notes pribadi DM", r.body.length === 0);

console.log(fails ? `\n${fails} FAIL` : "\nSEMUA PASS");
Deno.exit(fails ? 1 : 0);
