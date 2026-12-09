// Perhitungan bill struk. Dari struk diinput: subtotal, diskon (kalau ada), dan total yang dibayar.
// Selisih total − (subtotal − diskon) = service + pajak (+ pembulatan) dari struk.
// Tiap orang menanggung diskon dan service/pajak SEBANDING dengan subtotal item yang dia makan:
//   bagian_i = item_i × total / subtotal.
// Semua bagian dibulatkan ke rupiah penuh dengan metode sisa terbesar, sehingga jumlahnya
// SELALU sama persis dengan total, diskon, dan subtotal di struk. Tidak menyentuh database.

export type Line = { name: string; qty: number; amount: number; shares: { member_id: string; units: number }[] };
export type Allocation = {
  member_id: string; items_amount: number; discount_amount: number; charges_amount: number; extra_amount: number; total: number;
};

export class BillError extends Error {}

/** Bulatkan pecahan ke bilangan bulat dengan jumlah tetap `target` (metode sisa terbesar). */
export function largestRemainder(values: Map<string, number>, target: number): Map<string, number> {
  const out = new Map<string, number>();
  const rows = [...values.entries()].map(([k, v]) => ({ k, floor: Math.floor(v + 1e-9), frac: v - Math.floor(v + 1e-9) }));
  let rest = target - rows.reduce((a, r) => a + r.floor, 0);
  rows.sort((a, b) => b.frac - a.frac || a.k.localeCompare(b.k)); // seri: urutan id, supaya deterministik
  for (const r of rows) {
    out.set(r.k, r.floor + (rest > 0 ? 1 : 0));
    if (rest > 0) rest--;
  }
  return out;
}

/**
 * @param lines   item struk, masing-masing sudah dipilih punya siapa
 * @param c.discount diskon di struk (≥ 0)
 * @param c.total    total yang dibayar sesuai struk
 * @param c.subtotal subtotal di struk; kalau diisi, jumlah semua item harus sama persis
 */
export function computeBill(lines: Line[], c: { discount: number; total: number; subtotal?: number }) {
  if (!lines.length) throw new BillError("Tambahkan minimal satu item dari struk.");
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  if (c.subtotal !== undefined && c.subtotal !== subtotal) {
    const d = c.subtotal - subtotal;
    throw new BillError(`Jumlah item (Rp${subtotal.toLocaleString("id-ID")}) belum sama dengan subtotal struk (Rp${c.subtotal.toLocaleString("id-ID")}): ${d > 0 ? "kurang" : "lebih"} Rp${Math.abs(d).toLocaleString("id-ID")}.`);
  }
  if (subtotal <= 0) throw new BillError("Subtotal masih Rp0.");
  if (c.discount < 0) throw new BillError("Diskon tidak boleh minus.");
  if (c.discount > subtotal) throw new BillError("Diskon lebih besar dari subtotal.");
  if (c.total <= 0) throw new BillError("Total harus lebih dari Rp0.");
  const extra = c.total - (subtotal - c.discount); // service + pajak + pembulatan (bisa minus kalau ada potongan lain)

  const items = new Map<string, number>();
  lines.forEach((l, i) => {
    const units = l.shares.reduce((a, s) => a + s.units, 0);
    if (!l.shares.length || units <= 0) throw new BillError(`Item "${l.name}" (baris ${i + 1}) belum dipilih punya siapa.`);
    for (const s of l.shares) items.set(s.member_id, (items.get(s.member_id) ?? 0) + (l.amount * s.units) / units);
  });
  const scale = (f: number) => new Map([...items].map(([k, v]) => [k, (v * f) / subtotal]));
  const totals = largestRemainder(scale(c.total), c.total);
  const itemsR = largestRemainder(items, subtotal);
  const discR = largestRemainder(scale(c.discount), c.discount);
  const allocations: Allocation[] = [...totals.keys()].sort().map((member_id) => {
    const total = totals.get(member_id)!, ia = itemsR.get(member_id)!, da = discR.get(member_id)!;
    // total = item − diskon + service/pajak
    return { member_id, items_amount: ia, discount_amount: da, extra_amount: total - ia + da, charges_amount: total - ia, total };
  });
  return { subtotal, discount: c.discount, extra, grand_total: c.total, allocations };
}
