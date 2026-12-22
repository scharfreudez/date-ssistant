// Simulasi keputusan pembayaran bersamaan (approve/tolak) dan penerima iuran kas.
// deno-lint-ignore-file no-explicit-any
const { bot, call: api, U } = await import("./sim_lib.ts");
await import("../supabase/functions/date/index.ts");
const { sql } = await import("../supabase/functions/date/db.ts");
const { decidePayment } = await import("../supabase/functions/date/core.ts");
await new Promise((r) => setTimeout(r, 300));
let bad = 0; const ok = (n: string, c: boolean, i: unknown = "") => { if (!c) bad++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : " → " + JSON.stringify(i)?.slice(0, 400)}`); };
const NAMES = ["Fer", "Sherli", "Dewi", "Citra"]; NAMES.forEach((n, i) => U[n] = { id: 7101 + i, first_name: n });
const call = async (w: string, a: string, d: any = {}) => { const r = await api(w, a, d); return { s: r.status, b: r.body }; };
for (const n of NAMES) await bot({ message: { chat: { id: U[n].id, type: "private" }, from: U[n], text: "/start" } });
const ms = (await call("Fer", "members.list")).b as any[], id = (n: string) => ms.find((m) => m.name === n).id;
for (const n of NAMES.slice(1)) { await call("Fer", "members.approve", { id: id(n), accept: true }); await call("Fer", "members.set_role", { id: id(n), role: n === "Sherli" ? "ct" : "dm" }); }
const member = async (n: string) => (await sql`select * from date.members where id = ${id(n)}`)[0] as any;
/** Tagihan dengan satu pembayaran "submitted" per orang. */
async function bill(title: string, debtors: string[]) {
  const b = (await call("Fer", "bills.create", { kind: "patungan", title, items: debtors.map((n) => ({ debtor_id: id(n), amount: 10000 })) })).b.bill, pays: string[] = [];
  for (const n of debtors) {
    const [p] = await sql`insert into date.payments (debtor_id, creditor_id, amount, proof_path) values (${id(n)}, ${id("Fer")}, 10000, 'x') returning id`;
    await sql`update date.bill_items set status = 'submitted', payment_id = ${p.id}, submitted_at = now() where bill_id = ${b.id} and debtor_id = ${id(n)}`; pays.push(p.id);
  }
  return { id: b.id as string, pays };
}

console.log("— Keputusan bersamaan");
const fer = await member("Fer"), wrong: any[] = []; let two = 0;
for (let k = 0; k < 40; k++) {
  const b = await bill("T" + k, ["Citra"]);
  const order = k % 2 ? [true, false] : [false, true];
  const res = await Promise.all(order.map((a) => decidePayment(b.pays[0], fer, a)));
  if (res.filter((r) => r.changed).length !== 1) two++;
  const [p] = await sql`select status from date.payments where id = ${b.pays[0]}`, [i] = await sql`select status from date.bill_items where bill_id = ${b.id}`, [x] = await sql`select closed from date.bills where id = ${b.id}`;
  const fine = p.status === "approved" ? i.status === "paid" && x.closed : p.status === "rejected" && i.status === "unpaid" && !x.closed;
  if (!fine) wrong.push([p.status, i.status, x.closed]);
}
ok("40× approve & tolak bersamaan: pembayaran, hutang, dan tagihan selalu cocok", wrong.length === 0, wrong);
ok("Hanya satu keputusan yang berlaku tiap kali", two === 0, two);
let open = 0; for (let k = 0; k < 20; k++) { const b = await bill("D" + k, ["Citra", "Dewi"]); await Promise.all(b.pays.map((p) => decidePayment(p, fer, true))); if (!(await sql`select closed from date.bills where id = ${b.id}`)[0].closed) open++; }
ok("20× dua pembayaran terakhir di-approve bersamaan: tagihan tertutup", open === 0, open);
const s = await bill("S", ["Citra", "Dewi"]); await call("Fer", "payments.decide", { id: s.pays[0], accept: true });
ok("Baru satu yang lunas: tagihan tetap terbuka", !(await sql`select closed from date.bills where id = ${s.id}`)[0].closed);
const again = await call("Fer", "payments.decide", { id: s.pays[0], accept: false }); ok("Keputusan kedua diabaikan dan status asli dikembalikan", again.b.changed === false && again.b.status === "approved", again);
await call("Fer", "payments.decide", { id: s.pays[1], accept: false }); const [it] = await sql`select status, payment_id from date.bill_items where bill_id = ${s.id} and debtor_id = ${id("Dewi")}`; ok("Ditolak: hutang terbuka lagi", it.status === "unpaid" && it.payment_id === null, it);

console.log("— Penerima iuran kas");
const saldo = async () => (await call("Fer", "kas.home")).b.saldo;
let r = await call("Sherli", "bills.create", { kind: "kas", title: "Iuran", creditor_id: id("Dewi"), bank_info: "BCA 999 a.n. Dewi", items: [{ debtor_id: id("Citra"), amount: 50000 }] });
ok("Iuran kas selalu ke pemegang kas, bukan nama yang dipilih", r.s === 200 && r.b.bill.creditor_id === id("Fer"), r); ok("Rekening orang lain tidak ikut ditampilkan", r.b.bill.bank_info === null, r.b.bill);
const [ki] = await sql`select id from date.bill_items where bill_id = ${r.b.bill.id}`, before = await saldo();
ok("Yang bukan pemegang kas tidak bisa menandai lunas", (await call("Dewi", "items.mark_paid", { id: ki.id })).s === 403 && await saldo() === before);
ok("Pemegang kas bisa, dan saldo naik", (await call("Fer", "items.mark_paid", { id: ki.id })).s === 200 && await saldo() === before + 50000);
await sql`insert into date.settings values ('kas_holder_id', ${id("Dewi")}) on conflict (key) do update set value = excluded.value`;
r = await call("Sherli", "bills.create", { kind: "kas", title: "Iuran 2", items: [{ debtor_id: id("Citra"), amount: 1000 }] }); ok("Pemegang kas diganti: iuran baru ke pemegang baru", r.b.bill?.creditor_id === id("Dewi"), r);
r = await call("Sherli", "bills.create", { kind: "patungan", title: "Kado", creditor_id: id("Dewi"), bank_info: "BCA 1", items: [{ debtor_id: id("Citra"), amount: 1000 }] }); ok("Patungan biasa tetap bisa memilih penalang", r.b.bill?.creditor_id === id("Dewi") && r.b.bill.bank_info === "BCA 1", r);
ok("Anggota biasa tetap tidak bisa membuat iuran kas", (await call("Dewi", "bills.create", { kind: "kas", title: "x", items: [{ debtor_id: id("Citra"), amount: 1 }] })).s === 403);
console.log(bad ? `${bad} gagal` : "semua lulus"); Deno.exit(bad ? 1 : 0);
