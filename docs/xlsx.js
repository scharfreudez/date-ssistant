/* Pembaca kecil .xlsx/.csv/teks tempel, tanpa library luar. File dibaca di HP pengguna, tidak dikirim ke mana pun. */
window.DATE_SPLIT = (() => {
  async function unzip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf), out = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("File ini bukan Excel (.xlsx). Simpan ulang sebagai .xlsx, atau tempel isinya.");
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      if (/sharedStrings\.xml$|worksheets\/[^/]+\.xml$|xl\/workbook\.xml$|workbook\.xml\.rels$/.test(name)) {
        const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u8.subarray(s, s + size);
        out[name] = method === 0 ? new TextDecoder().decode(raw)
          : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
  const colNo = (ref) => [...ref.replace(/\d/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  async function xlsxGrid(buf) {
    const z = await unzip(buf), xml = (s) => new DOMParser().parseFromString(s, "application/xml");
    const all = (n, t) => [...n.getElementsByTagNameNS("*", t)];
    const strings = z["xl/sharedStrings.xml"] ? all(xml(z["xl/sharedStrings.xml"]), "si").map((si) => all(si, "t").map((t) => t.textContent).join("")) : [];
    // lembar pertama menurut urutan di workbook, bukan nama file
    const first = all(xml(z["xl/workbook.xml"]), "sheet")[0];
    const rid = [...first.attributes].find((a) => a.localName === "id").value;
    const rel = all(xml(z["xl/_rels/workbook.xml.rels"]), "Relationship").find((r) => r.getAttribute("Id") === rid).getAttribute("Target");
    const sheet = z[rel.startsWith("/") ? rel.slice(1) : "xl/" + rel];
    const grid = [];
    for (const row of all(xml(sheet), "row").slice(0, 300)) {
      const r = [];
      for (const c of all(row, "c")) {
        const t = c.getAttribute("t"), v = all(c, "v")[0], raw = v ? v.textContent : "";
        r[colNo(c.getAttribute("r"))] = t === "s" ? strings[Number(raw)] : t === "inlineStr" ? all(c, "t").map((x) => x.textContent).join("") : raw === "" ? "" : t === "str" ? raw : t === "e" ? "" : Number(raw);
      }
      grid.push(Array.from(r, (x) => x ?? ""));
    }
    return grid;
  }
  /** "Rp 85.000", "85,000", "85.000,00", "85000.00", "85rb", "1,5jt" → rupiah bulat; bukan angka → null */
  function amount(x) {
    if (typeof x === "number") return Math.round(x);
    let s = String(x ?? "").trim().toLowerCase().replace(/^rp\.?\s*/, "").replace(/,-$/, "").replace(/\s+/g, "");
    const k = s.match(/^(\d+(?:[.,]\d+)?)(rb|ribu|k|jt|juta)$/);
    if (k) return Math.round(Number(k[1].replace(",", ".")) * (k[2][0] === "j" ? 1e6 : 1e3));
    if (!/^\d[\d.,]*$/.test(s)) return null;
    s = s.replace(/[.,]\d{1,2}$/, "");
    return Number(s.replace(/[.,]/g, ""));
  }
  const isTotal = (s) => /^(grand\s*|sub\s*)?(total|jumlah)\b/i.test(s);
  function fromGrid(grid) {
    const low = grid.map((r) => r.map((c) => String(c).trim().toLowerCase()));
    let total = null, rows = [];
    low.forEach((r, i) => r.forEach((c, j) => { if (/^total seharusnya/.test(c) && total === null) total = amount(grid[i][j + 1]); }));
    let h = low.findIndex((r) => r.some((c) => /^nama/.test(c)) && r.some((c) => /^(nominal|jumlah|total|bayar)/.test(c)));
    let n = 0, a = 1;
    if (h >= 0) { n = low[h].findIndex((c) => /^nama/.test(c)); a = low[h].findIndex((c) => /^(nominal|jumlah|total|bayar)/.test(c)); }
    for (const r of grid.slice(h + 1)) {
      const name = String(r[n] ?? "").trim(), v = amount(r[a]);
      if (!name) continue;
      if (isTotal(name)) { if (total === null) total = v; continue; }
      if (v === null && h < 0) continue;
      rows.push({ name, amount: v || 0 });
    }
    return { rows, total };
  }
  function fromText(text) {
    const rows = []; let total = null;
    for (const line of text.split(/\r?\n/)) {
      const l = line.replace(/^[\s|*•-]+|[\s|]+$/g, "");
      const m = l.match(/^(.*?)[\s:=|;,-]*((?:rp\.?\s*)?\d[\d.,]*\s*(?:rb|ribu|k|jt|juta)?(?:,-)?)$/i);
      if (!m || !m[1].trim()) continue;
      const name = m[1].replace(/^\d+[.)]\s*/, "").replace(/[*_]/g, "").trim(), v = amount(m[2]);
      if (!name || v === null) continue;
      if (isTotal(name)) { total ??= v; continue; }
      rows.push({ name, amount: v });
    }
    return { rows, total };
  }
  async function fromFile(file) {
    if (/\.xls$/i.test(file.name)) throw new Error("Format .xls lama tidak didukung. Simpan ulang sebagai .xlsx.");
    if (/\.(csv|tsv|txt)$/i.test(file.name)) return fromText((await file.text()).replace(/^\ufeff/, "").replace(/"/g, "").replace(/[;\t]/g, " "));
    return fromGrid(await xlsxGrid(await file.arrayBuffer()));
  }
  return { fromFile, fromText, fromGrid, amount };
})();
