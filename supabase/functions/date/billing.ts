// Perhitungan bill struk: bagi item ke orang, lalu bagi diskon/service/pajak/pembulatan
// secara proporsional terhadap subtotal item masing-masing. Hasil dibulatkan ke rupiah penuh
// dengan metode sisa terbesar, sehingga jumlah semua bagian SELALU sama persis dengan grand total.
// Tidak menyentuh database (bisa diuji langsung).

export type Line = { name: string; qty: number; amount: number; shares: { member_id: string; units: number }[] };
export type Charges = { discount: number; service_amount: number; tax_amount: number; adjust_amount: number };
export type Allocation = { member_id: string; items_amount: number; charges_amount: number; total: number };

export class BillError extends Error {}

/** Bulatkan pecahan ke bilangan bulat dengan jumlah tetap `target` (metode sisa terbesar). */
export function largestRemainder(values: Map<string, number>, target: number): Map<string, number> {
  const out = new Map<string, number>();
  const rows = [...values.entries()].map(([k, v]) => ({ k, floor: Math.floor(v + 1e-9), frac: v - Math.floor(v + 1e-9) }));
  let rest = target - rows.reduce((a, r) => a + r.floor, 0);
  rows.sort((a, b) => b.frac - a.frac || a.k.localeCompare(b.k)); // seri: urutan id, supaya hasilnya deterministik
  for (const r of rows) {
    out.set(r.k, r.floor + (rest > 0 ? 1 : 0));
    if (rest > 0) rest--;
  }
  return out;
}

export function computeBill(lines: Line[], c: Charges) {
  if (!lines.length) throw new BillError("Tambahkan minimal satu item dari struk.");
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  if (subtotal <= 0) throw new BillError("Subtotal masih Rp0.");
  if (c.discount > subtotal) throw new BillError("Diskon lebih besar dari subtotal.");
  const grand = subtotal - c.discount + c.service_amount + c.tax_amount + c.adjust_amount;
  if (grand <= 0) throw new BillError("Grand total harus lebih dari Rp0.");

  // bagian item per orang (pecahan)
  const items = new Map<string, number>();
  lines.forEach((l, i) => {
    const units = l.shares.reduce((a, s) => a + s.units, 0);
    if (!l.shares.length || units <= 0) throw new BillError(`Item "${l.name}" (baris ${i + 1}) belum dipilih punya siapa.`);
    for (const s of l.shares) items.set(s.member_id, (items.get(s.member_id) ?? 0) + (l.amount * s.units) / units);
  });
  // total per orang = bagian item × (grand / subtotal)
  const totalsRaw = new Map([...items].map(([k, v]) => [k, (v * grand) / subtotal]));
  const totals = largestRemainder(totalsRaw, grand);
  const itemsRounded = largestRemainder(items, subtotal);
  const allocations: Allocation[] = [...totals.keys()].sort().map((member_id) => {
    const total = totals.get(member_id)!;
    const ia = itemsRounded.get(member_id)!;
    return { member_id, items_amount: ia, charges_amount: total - ia, total };
  });
  return { subtotal, grand_total: grand, allocations };
}
