// Jadwal mingguan dari Google Sheet (diekspor sebagai CSV) + pencocokan nama ke anggota lewat alias.
// File ini murni (tanpa akses database) supaya mudah diuji; core.ts yang memuat anggota & alias.
import type { Config } from "./db.ts";

export type SheetKind = "offline" | "online" | "hangout" | "libur";
export type SheetRow = { date: string; kind: SheetKind | null; kindRaw: string; firman: string[]; makan: string[] };
export type ScheduleLoad = { state: "off" } | { state: "ok"; rows: SheetRow[] } | { state: "error"; error: string };

/** CSV RFC 4180: tanda kutip ganda, koma/baris baru di dalam kutip, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
const pad = (n: number) => String(n).padStart(2, "0");
function valid(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** "17 Dec 2026", "Kamis, 17 Des 2026", "2026-12-17", "17/12/2026", atau "17 Dec" (tahun = yang terdekat dengan hari ini). */
export function parseSheetDate(raw: string, today: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return valid(+m[3], +m[2], +m[1]);
  m = s.match(/(\d{1,2})[\s.\-]*([A-Za-z]{3,9})\.?(?:[\s.,\-]*(\d{4}))?/);
  if (!m) return null;
  const mon = MON[m[2].slice(0, 3).toLowerCase()];
  if (!mon) return null;
  if (m[3]) return valid(+m[3], mon, +m[1]);
  const y0 = +today.slice(0, 4), t = Date.parse(today + "T00:00:00Z");
  let best: string | null = null, bd = Infinity;
  for (const y of [y0 - 1, y0, y0 + 1]) {
    const d = valid(y, mon, +m[1]);
    if (!d) continue;
    const diff = Math.abs(Date.parse(d + "T00:00:00Z") - t);
    if (diff < bd) { bd = diff; best = d; }
  }
  return best;
}

/**
 * Sheet yang menampilkan "14 Jan" tanpa tahun: tahunnya dibaca dari seluruh tabel, bukan ditebak per tanggal
 * ("9 Dec 2027" yang dibaca pada Desember 2026 akan dikira 2026). Bulan mundur ≥ 6 = ganti tahun. Tahun dasar = yang
 * paling banyak jatuh di hari acara mingguan; seri → rentang yang paling dekat dengan hari ini.
 */
export function tableDates(raws: string[], today: string, weeklyDay?: number): (string | null)[] {
  let add = 0, prev = 0;
  const parts = raws.map((raw) => {
    const s = raw.trim(), m = /\d{4}/.test(s) ? null : s.match(/(\d{1,2})[\s.\-]*([A-Za-z]{3,9})/), mon = m ? MON[m[2].slice(0, 3).toLowerCase()] : 0;
    if (!m || !mon) return null;
    if (prev - mon >= 6) add++; else if (mon - prev >= 6 && prev && add) add--;
    prev = mon;
    return { add, mon, d: +m[1] };
  });
  const t = Date.parse(today + "T00:00:00Z"), y0 = +today.slice(0, 4);
  let base = y0, best = [-1, -Infinity];
  for (const y of [y0, y0 + 1, y0 - 1]) {
    const ds = parts.flatMap((p) => { const x = p && valid(y + p.add, p.mon, p.d); return x ? [Date.parse(x + "T00:00:00Z")] : []; });
    if (!ds.length) break;
    const hit = weeklyDay === undefined ? 0 : ds.filter((x) => new Date(x).getUTCDay() === weeklyDay).length;
    const gap = -Math.max(0, Math.min(...ds) - t, t - Math.max(...ds));
    if (hit > best[0] || (hit === best[0] && gap > best[1])) { best = [hit, gap]; base = y; }
  }
  return raws.map((raw, i) => { const p = parts[i]; return p ? valid(base + p.add, p.mon, p.d) : parseSheetDate(raw, today); });
}

export function parseKind(raw: string): SheetKind | null {
  const k = raw.trim().toLowerCase();
  if (k.startsWith("off")) return "offline";
  if (k.startsWith("on")) return "online";
  if (k.startsWith("hang")) return "hangout";
  if (k.startsWith("lib")) return "libur";
  return null;
}

/** "Sam/Febe", "Sam, Febe", "Sam & Febe", "Sam dan Febe" -> ["Sam","Febe"]; "-" dan error sel (#REF!) diabaikan. */
export function splitNames(raw: string): string[] {
  return raw.split(/[\/,&+]|\bdan\b/i).map((x) => x.trim()).filter((x) => x && !/^[-–—.?]+$/.test(x) && !x.startsWith("#"));
}

/** Parse CSV jadwal. Kolom: Date, Online/Offline, Sharing Firman, MAKAN 1, MAKAN 2 (kolom lain, mis. rekap di sebelah kanan, diabaikan). */
export function parseSchedule(csv: string, today: string, weeklyDay?: number): { rows: SheetRow[] } | { error: string } {
  const grid = parseCsv(csv);
  let hi = -1;
  let cols = { date: 0, kind: 0, firman: -1, makan: [] as number[] };
  for (let i = 0; i < Math.min(grid.length, 8); i++) {
    const h = grid[i].map((c) => c.trim().toLowerCase());
    const date = h.findIndex((c) => /^(date|tanggal|tgl)/.test(c));
    const kind = h.findIndex((c) => /online\s*\/?\s*offline|^jenis|^kind/.test(c));
    if (date < 0 || kind < 0) continue;
    // tabel utama berhenti di kolom kosong pertama; rekap di sebelah kanan tidak ikut terbaca
    let limit = h.findIndex((c, j) => j > Math.max(date, kind) && c === "");
    if (limit < 0) limit = h.length;
    hi = i;
    cols = {
      date, kind,
      firman: h.findIndex((c, j) => j < limit && /firman|sharing/.test(c)),
      makan: h.map((c, j) => (j < limit && /^(makan|konsumsi)/.test(c) ? j : -1)).filter((j) => j >= 0),
    };
    break;
  }
  if (hi < 0) return { error: "header kolom tidak ditemukan (dibutuhkan kolom Date dan Online/Offline)" };
  const rows: SheetRow[] = [];
  const seen = new Set<string>();
  const body = grid.slice(hi + 1), dates = tableDates(body.map((r) => r[cols.date] ?? ""), today, weeklyDay);
  for (const [i, r] of body.entries()) {
    const date = dates[i];
    if (!date || seen.has(date)) continue;
    seen.add(date);
    const kindRaw = (r[cols.kind] ?? "").trim();
    rows.push({
      date, kindRaw, kind: parseKind(kindRaw),
      firman: cols.firman >= 0 ? splitNames(r[cols.firman] ?? "") : [],
      makan: cols.makan.flatMap((j) => splitNames(r[j] ?? "")),
    });
  }
  return { rows };
}

/** Dari link sheet apa pun (…/d/<id>/edit?gid=123#gid=123) ke URL ekspor CSV tab tersebut. */
export function sheetCsvUrl(input: string): string | null {
  const m = input.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  if (!m) return null;
  const gid = input.match(/[#?&]gid=(\d+)/);
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid[1]}` : ""}`;
}

let cache: { url: string; at: number; load: ScheduleLoad } | null = null;
export function invalidateSchedule() { cache = null; }

/** Unduh & parse sheet (cache 3 menit). Tidak pernah melempar error: kegagalan dikembalikan sebagai {state:"error"}. */
export async function loadSchedule(conf: Pick<Config, "scheduleSheetUrl"> & { weeklyDay?: number }, today: string): Promise<ScheduleLoad> {
  const url = (conf.scheduleSheetUrl ?? "").trim();
  if (!url) return { state: "off" };
  if (cache && cache.url === url && Date.now() - cache.at < 3 * 60e3) return cache.load;
  const done = (load: ScheduleLoad) => { cache = { url, at: Date.now(), load }; return load; };
  const csvUrl = sheetCsvUrl(url);
  if (!csvUrl) return done({ state: "error", error: "link sheet di pengaturan tidak valid" });
  try {
    const r = await fetch(csvUrl, { signal: AbortSignal.timeout(10000), redirect: "follow" });
    if (!r.ok) return done({ state: "error", error: `Google menjawab ${r.status}` });
    const text = await r.text();
    if ((r.headers.get("content-type") ?? "").includes("text/html") || /^\s*<(!doctype|html)/i.test(text.slice(0, 200))) {
      return done({ state: "error", error: "sheet belum dibagikan sebagai 'siapa pun dengan link'" });
    }
    const p = parseSchedule(text, today, conf.weeklyDay);
    return done("error" in p ? { state: "error", error: p.error } : { state: "ok", rows: p.rows });
  } catch (e) {
    return done({ state: "error", error: (e as Error).name === "TimeoutError" ? "Google tidak menjawab (timeout)" : "gagal mengunduh sheet" });
  }
}

// ---------- pencocokan nama ----------
export type NameMember = { id: string; first_name: string; last_name: string | null; username: string | null; status: string };
/** huruf kecil, tanpa aksen/spasi/tanda baca: "Dedy" dan " dedy." sama. */
export const normName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Cocokkan nama di sheet ke anggota aktif. Urutan: alias (tabel member_aliases) -> nama depan / nama lengkap / username.
 * Tidak cocok atau ambigu (dua anggota bernama sama) -> null: harus diinfokan ke DL/CT, tidak ditebak.
 */
export function resolveNames(names: string[], members: NameMember[], aliases: { alias: string; member_id: string }[]): Map<string, NameMember | null> {
  const active = members.filter((m) => m.status === "active");
  const byId = new Map(active.map((m) => [m.id, m]));
  const aliasMap = new Map(aliases.map((a) => [a.alias, a.member_id]));
  const out = new Map<string, NameMember | null>();
  for (const raw of names) {
    const key = normName(raw);
    const viaAlias = byId.get(aliasMap.get(key) ?? "");
    if (viaAlias) { out.set(raw, viaAlias); continue; }
    const hits = active.filter((m) =>
      normName(m.first_name) === key || normName(`${m.first_name}${m.last_name ?? ""}`) === key || (!!m.username && normName(m.username) === key));
    out.set(raw, key && hits.length === 1 ? hits[0] : null);
  }
  return out;
}
