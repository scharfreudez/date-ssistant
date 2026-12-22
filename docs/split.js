/* Dibuat dari supabase/functions/date/split.ts lewat tests/bangun_split.sh. Jangan diubah langsung. */
var DATE_SPLIT = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // supabase/functions/date/split.ts
  var split_exports = {};
  __export(split_exports, {
    amount: () => amount,
    fromText: () => fromText,
    toText: () => toText
  });
  var NUM = "(?:rp\\.?\\s*)?\\d[\\d.,]*(?:\\s*(?:rb|ribu|k|jt|juta))?(?:,-)?";
  function amount(x) {
    let s = String(x ?? "").trim().toLowerCase().replace(/^rp\.?\s*/, "").replace(/,-$/, "").replace(/\s+/g, "").replace(/[.,]+$/, "");
    const k = s.match(/^(\d+(?:[.,]\d+)?)(rb|ribu|k|jt|juta)$/);
    if (k) return Math.round(Number(k[1].replace(",", ".")) * (k[2][0] === "j" ? 1e6 : 1e3));
    if (!/^\d[\d.,]*$/.test(s)) return null;
    return Number(s.replace(/[.,]\d{1,2}$/, "").replace(/[.,]/g, ""));
  }
  var tidy = (s) => s.replace(/^[\s|;:,=–-]+|[\s|;:,=–-]+$/g, "").replace(/^\((.*)\)$/s, "$1").trim();
  function line(l) {
    const cut = l.search(/[:|=;\t]/);
    let name, rest;
    if (cut > 0) {
      name = l.slice(0, cut);
      rest = l.slice(cut + 1).replace(/^[\s|]+/, "");
    } else {
      const m = l.match(new RegExp(`^([^\\d]+?)[\\s,–-]+(${NUM}(?:[\\s(|,;–-].*)?)$`, "i"));
      if (!m) return null;
      name = m[1];
      rest = m[2];
    }
    name = tidy(name.replace(/[*_`]/g, ""));
    const first = rest.match(new RegExp(`^(${NUM})(?=$|[\\s(|;,–-])(.*)$`, "i")), last = rest.match(new RegExp(`^(.*?)[\\s=:|,(–-]+(${NUM})\\)?$`, "i"));
    let v = first ? amount(first[1]) : null, detail = first ? first[2] : "";
    if (last && (v === null || v < 500 && (amount(last[2]) ?? 0) >= 500)) {
      v = amount(last[2]);
      detail = last[1];
    }
    return name && v !== null ? { name, amount: v, detail: tidy(detail.replace(/[*`]/g, "")).slice(0, 300) } : null;
  }
  function fromText(text) {
    const rows = [], bad = [];
    let total = null;
    for (const raw of text.split(/\r?\n/)) {
      const l = raw.replace(/^[\s|*•-]+|[\s|]+$/g, "").replace(/^\d+[.)]\s+/, "");
      if (!l || /^`+\w*$/.test(l) || /^[-:|\s]+$/.test(l) || /^[^:\d]+:$/.test(l) || /^nama\b/i.test(l) && !/\d/.test(l)) continue;
      const r = line(l);
      if (!r) bad.push(raw.trim());
      else if (/^(grand\s*|sub\s*)?(total|jumlah)\b/i.test(r.name)) total ?? (total = r.amount);
      else rows.push(r);
    }
    return { rows, total, bad };
  }
  var toText = (rows) => rows.map((r) => `${r.name}: ${Number(r.amount).toLocaleString("id-ID")}${r.detail ? ` (${r.detail})` : ""}`).join("\n");
  return __toCommonJS(split_exports);
})();
window.DATE_SPLIT = DATE_SPLIT;
