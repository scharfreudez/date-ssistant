// Pemeriksaan sebelum dijalankan: mencari yang dobel atau salah pada klaim dan tagihan dari teks.
// Murni (tanpa database) supaya mudah diuji. error = tidak bisa dijalankan, warn = boleh setelah dicek.
import { type NameMember, normName, resolveNames } from "./schedule.ts";

export type Issue = { level: "error" | "warn"; text: string };
export type RawRow = { name: string; amount: number; detail?: string };
export type RMember = NameMember & { bot_started?: boolean };
export type PastBill = { title: string; kind: string; total: number; day: string; key: string };

const rp = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");
const label = (m: NameMember) => [m.first_name, m.last_name].filter(Boolean).join(" ");
const names = (xs: string[]) => xs.length > 5 ? `${xs.slice(0, 5).join(", ")}, dan ${xs.length - 5} lainnya` : xs.join(", ");
/** Sidik jari pembagian: orang + nominal, tanpa peduli urutan. */
export const splitKey = (rows: { member_id: string | null; amount: number }[]) =>
  rows.map((r) => `${r.member_id}:${r.amount}`).sort().join("|");

export function reviewBill(x: {
  kind: string; title: string; total: number; rows: RawRow[]; members: RMember[]; aliases: { alias: string; member_id: string }[];
  creditorId: string; creditorHasBank: boolean; past: PastBill[]; shotUsed: string | null;
}) {
  const issues: Issue[] = [];
  const err = (text: string) => issues.push({ level: "error", text });
  const warn = (text: string) => issues.push({ level: "warn", text });
  const found = resolveNames(x.rows.map((r) => r.name), x.members, x.aliases);
  const rows = x.rows.map((r) => {
    const m = found.get(r.name) ?? null;
    return { name: r.name, amount: r.amount, detail: r.detail ?? "", member_id: m?.id ?? null, member: m ? label(m) : null, flag: "", own: m?.id === x.creditorId && x.kind !== "kas" };
  });
  if (!rows.length) err("Belum ada baris nama dan nominal yang terbaca.");

  const unknown = rows.filter((r) => !r.member_id);
  for (const r of unknown) r.flag = "tidak dikenali";
  if (unknown.length) {
    const off = unknown.filter((r) => x.members.some((m) => m.status !== "active" && normName(m.first_name) === normName(r.name)));
    if (off.length) err(`Belum aktif di aplikasi: ${names(off.map((r) => r.name))}.`);
    const rest = unknown.filter((r) => !off.includes(r));
    if (rest.length) err(`Nama tidak dikenali: ${names(rest.map((r) => r.name))}. Samakan dengan nama di aplikasi.`);
  }
  const byMember = new Map<string, typeof rows>();
  for (const r of rows) if (r.member_id) byMember.set(r.member_id, [...(byMember.get(r.member_id) ?? []), r]);
  for (const list of byMember.values()) {
    if (list.length < 2) continue;
    for (const r of list) r.flag = "dobel";
    err(`${list[0].member} muncul ${list.length} kali (${list.map((r) => `${r.name} ${rp(r.amount)}`).join(", ")}).`);
  }
  const zero = rows.filter((r) => !(r.amount > 0));
  for (const r of zero) r.flag ||= "nominal kosong";
  if (zero.length) err(`Nominal kosong: ${names(zero.map((r) => r.name))}.`);

  const sum = rows.reduce((a, r) => a + r.amount, 0);
  if (!x.total) err("Isi total seharusnya, supaya jumlahnya bisa dicek.");
  else if (rows.length && sum !== x.total) err(`Jumlah pembagian ${rp(sum)}, ${sum > x.total ? "lebih" : "kurang"} ${rp(Math.abs(sum - x.total))} dari total ${rp(x.total)}.`);
  if (rows.length && !rows.some((r) => r.member_id && !r.own)) err("Tidak ada orang lain yang perlu ditagih.");

  const key = splitKey(rows);
  const sameTitle = x.past.find((p) => p.kind === x.kind && normName(p.title) === normName(x.title));
  const sameSplit = x.past.find((p) => p !== sameTitle && p.key === key && p.total === sum);
  if (sameTitle) (x.kind === "kas" ? err : warn)(`Tagihan “${sameTitle.title}” sudah pernah dibuat (${sameTitle.day}, ${rp(sameTitle.total)}).`);
  if (sameSplit) warn(`Pembagiannya sama persis dengan “${sameSplit.title}” (${sameSplit.day}).`);
  if (x.shotUsed) warn(`Screenshot ini sudah dipakai di “${x.shotUsed}”.`);

  const ok = rows.filter((r) => r.amount > 0);
  if (x.kind === "patungan") {
    const no = rows.filter((r) => r.amount > 0 && !r.detail);
    if (no.length && no.length === rows.length) warn("Belum ada keterangan pesanan. Orang tidak tahu apa yang ditagihkan.");
    else if (no.length) warn(`Belum ada keterangan pesanan: ${names(no.map((r) => r.name))}.`);
  }
  if (x.kind === "kas") {
    if (new Set(ok.map((r) => r.amount)).size > 1) warn("Nominal iuran tidak sama untuk semua orang.");
    const missing = x.members.filter((m) => m.status === "active" && !byMember.has(m.id)).map(label);
    if (rows.length && missing.length) warn(`Anggota aktif yang belum masuk: ${names(missing)}.`);
  } else if (ok.length >= 4) {
    const s = ok.map((r) => r.amount).sort((a, b) => a - b), med = (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
    for (const r of ok) if (r.amount > med * 4 || r.amount * 8 < med) { r.flag ||= "jauh berbeda"; warn(`${r.name} ${rp(r.amount)} jauh berbeda dari yang lain (umumnya sekitar ${rp(med)}). Cek jumlah nolnya.`); }
  }
  if (!x.creditorHasBank) warn("Rekening penerima belum diisi, jadi yang ditagih tidak tahu harus transfer ke mana.");
  const silent = [...byMember.keys()].map((id) => x.members.find((m) => m.id === id)!).filter((m) => m.bot_started === false && m.id !== x.creditorId).map(label);
  if (silent.length) warn(`Tidak akan dapat notifikasi karena belum mengaktifkan bot: ${names(silent)}.`);
  return { rows, sum, issues, can_run: !issues.some((i) => i.level === "error") };
}

export type PastClaim = { title: string; category: string; amount: number; event_id: string | null; who: string; day: string; hash: string | null; days_ago: number };
export function reviewClaim(x: {
  category: string; amount: number; event_id: string | null; hash: string | null; budget: number | null; payee: { mode: "self" | "member" | "other"; name: string; text: string; hasBank: boolean }; others: PastClaim[];
}) {
  const issues: Issue[] = [];
  if (!x.payee.hasBank) issues.push({ level: "error", text: x.payee.mode === "self" ? "Rekeningmu belum diisi. Isi dulu di menu ⋯, Data diri & rekening." : `Rekening ${x.payee.name} belum diisi di aplikasi. Minta dia mengisinya, atau pilih rekening lain.` });
  if (x.payee.mode === "other") issues.push({ level: "warn", text: `Uang dikirim ke rekening yang diketik sendiri: ${x.payee.text}. Cek lagi nomornya.` });
  const same = x.hash ? x.others.find((c) => c.hash === x.hash) : undefined;
  if (same) issues.push({ level: "warn", text: `Struk ini sudah dipakai di klaim ${same.who}: ${same.title}, ${rp(same.amount)} (${same.day}).` });
  const twin = x.others.find((c) => c !== same && c.category === x.category && c.amount === x.amount && (x.event_id ? c.event_id === x.event_id : c.days_ago <= 14));
  if (twin) issues.push({ level: "warn", text: `Mirip klaim ${twin.who}: ${twin.title}, nominal sama ${rp(twin.amount)} (${twin.day}).` });
  const event = x.event_id ? x.others.filter((c) => c.event_id === x.event_id && c.category === x.category) : [];
  const total = x.amount + event.reduce((a, c) => a + c.amount, 0);
  if (event.length) issues.push({ level: "warn", text: `Acara ini sudah diklaim ${names(event.map((c) => `${c.who} ${rp(c.amount)}`))}. Totalnya jadi ${rp(total)}.` });
  if (x.budget && total > x.budget) issues.push({ level: "warn", text: `Di atas budget ${rp(x.budget)}, lebih ${rp(total - x.budget)}. Tetap diganti kas dan ditandai di laporan.` });
  return { issues, over: x.budget ? Math.max(0, total - x.budget) : 0, can_run: !issues.some((i) => i.level === "error") };
}
