// Helper Telegram Bot API + validasi login Mini App
// Token bot DATE (BUKAN bot kantor). Secret project bernama DATE_BOT_TOKEN.
const TOKEN = Deno.env.get("DATE_BOT_TOKEN") ?? "";
export const hasBotToken = () => !!TOKEN;
/** Diisi dari date.settings oleh loadRuntime() di core.ts. */
export const RUNTIME = { webappUrl: "", myjpccUrl: "" };

export type TgResult = { ok: boolean; result?: unknown; error_code?: number; description?: string };

export async function tg(method: string, payload: Record<string, unknown>): Promise<TgResult> {
  // Batas 15 detik: satu panggilan Telegram yang macet tidak boleh menahan seluruh pengingat.
  let r: Response;
  try {
    r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    console.warn(`telegram ${method} gagal:`, (e as Error).name);
    return { ok: false, description: (e as Error).name } as TgResult;
  }
  const j = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  if (!j.ok) console.warn(`telegram ${method} gagal:`, j.description);
  return j as TgResult;
}

export async function tgPhoto(
  chatId: number,
  photo: Blob,
  caption: string,
  replyMarkup?: unknown,
): Promise<TgResult> {
  const fd = new FormData();
  fd.append("chat_id", String(chatId));
  fd.append("photo", photo, "bukti.jpg");
  fd.append("caption", caption);
  fd.append("parse_mode", "HTML");
  if (replyMarkup) fd.append("reply_markup", JSON.stringify(replyMarkup));
  try {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(20_000) });
    return await r.json().catch(() => ({ ok: false })) as TgResult;
  } catch (e) { // jaringan putus / macet: pemanggil tetap mengabari lewat teks, datanya sudah tersimpan
    console.warn("telegram sendPhoto gagal:", (e as Error).name);
    return { ok: false, description: (e as Error).name };
  }
}

/** Unduh foto yang dikirim ke bot (Telegram sudah mengecilkannya). null = gagal. */
export async function tgFile(fileId: string): Promise<File | null> {
  const r = await tg("getFile", { file_id: fileId });
  const path = (r.result as { file_path?: string } | undefined)?.file_path;
  if (!r.ok || !path) return null;
  try {
    const f = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${path}`, { signal: AbortSignal.timeout(20_000) });
    if (!f.ok) return null;
    const b = await f.arrayBuffer();
    return b.byteLength && b.byteLength <= 5 * 1024 * 1024 ? new File([b], "foto.jpg", { type: "image/jpeg" }) : null;
  } catch { return null; }
}

export type TgUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
};

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Validasi Telegram.WebApp.initData (HMAC-SHA256, dokumentasi resmi Telegram Mini Apps). */
export async function validateInitData(initData: string, maxAgeSec = 7 * 86400): Promise<TgUser | null> {
  if (!initData || !TOKEN) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const enc = new TextEncoder();
  const k1 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", k1, enc.encode(TOKEN));
  const k2 = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = hex(await crypto.subtle.sign("HMAC", k2, enc.encode(dataCheck)));
  if (!safeEqual(sig, hash)) return null;
  const authDate = Number(params.get("auth_date"));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get("user") ?? "null");
    return user?.id ? user as TgUser : null;
  } catch {
    return null;
  }
}

// ---------- format ----------
export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const rupiah = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
  return `${date}, ${time} WIB`;
}

export function fmtDate(isoDate: string): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" })
    .format(new Date(isoDate + "T12:00:00+07:00"));
}

export const isHttpUrl = (u?: string | null) => !!u && /^https?:\/\/\S+$/i.test(u);

export const openAppButton = (text = "Buka DATE-ssistant") =>
  RUNTIME.webappUrl ? [{ text, web_app: { url: RUNTIME.webappUrl } }] : [];
