/* Pembaca teks pembagian tagihan: "Dewi: 85.000 (Bakmi ayam, es teh)". Berjalan di HP pengguna, tanpa AI dan tanpa API. */
window.DATE_SPLIT = (() => {
  const NUM = "(?:rp\\.?\\s*)?\\d[\\d.,]*(?:\\s*(?:rb|ribu|k|jt|juta))?(?:,-)?";
  /** "Rp 85.000", "85,000", "85.000,00", "85rb", "1,5jt" → rupiah bulat; bukan angka → null */
  function amount(x) {
    let s = String(x ?? "").trim().toLowerCase().replace(/^rp\.?\s*/, "").replace(/,-$/, "").replace(/\s+/g, "").replace(/[.,]+$/, "");
    const k = s.match(/^(\d+(?:[.,]\d+)?)(rb|ribu|k|jt|juta)$/);
    if (k) return Math.round(Number(k[1].replace(",", ".")) * (k[2][0] === "j" ? 1e6 : 1e3));
    if (!/^\d[\d.,]*$/.test(s)) return null;
    return Number(s.replace(/[.,]\d{1,2}$/, "").replace(/[.,]/g, ""));
  }
  const tidy = (s) => s.replace(/^[\s|;:,=–-]+|[\s|;:,=–-]+$/g, "").replace(/^\((.*)\)$/s, "$1").trim();
  function line(l) {
    const cut = l.search(/[:|=;\t]/);
    let name, rest;
    if (cut > 0) { name = l.slice(0, cut); rest = l.slice(cut + 1).replace(/^[\s|]+/, ""); }
    else { const m = l.match(new RegExp(`^([^\\d]+?)[\\s,–-]+(${NUM}(?:[\\s(|,;–-].*)?)$`, "i")); if (!m) return null; name = m[1]; rest = m[2]; }
    name = tidy(name.replace(/[*_`]/g, ""));
    const first = rest.match(new RegExp(`^(${NUM})(?=$|[\\s(|;,–-])(.*)$`, "i")), last = rest.match(new RegExp(`^(.*?)[\\s=:|,(–-]+(${NUM})\\)?$`, "i"));
    let v = first ? amount(first[1]) : null, detail = first ? first[2] : "";
    // "Dewi: 2 bakmi, 1 es teh = 85.000": angka depan adalah jumlah porsi, nominalnya di belakang
    if (last && (v === null || (v < 500 && amount(last[2]) >= 500))) { v = amount(last[2]); detail = last[1]; }
    return name && v !== null ? { name, amount: v, detail: tidy(detail.replace(/[*`]/g, "")).slice(0, 300) } : null;
  }
  function fromText(text) {
    const rows = [], bad = []; let total = null;
    for (const raw of text.split(/\r?\n/)) {
      const l = raw.replace(/^[\s|*•-]+|[\s|]+$/g, "").replace(/^\d+[.)]\s+/, "");
      if (!l || /^`+\w*$/.test(l) || /^[-:|\s]+$/.test(l) || /^[^:\d]+:$/.test(l) || (/^nama\b/i.test(l) && !/\d/.test(l))) continue;
      const r = line(l);
      if (!r) bad.push(raw.trim());
      else if (/^(grand\s*|sub\s*)?(total|jumlah)\b/i.test(r.name)) total ??= r.amount;
      else rows.push(r);
    }
    return { rows, total, bad };
  }
  const toText = (rows) => rows.map((r) => `${r.name}: ${Number(r.amount).toLocaleString("id-ID")}${r.detail ? ` (${r.detail})` : ""}`).join("\n");
  return { fromText, toText, amount };
})();
