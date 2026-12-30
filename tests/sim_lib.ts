export const realFetch = globalThis.fetch;
export const tg: { method: string; body: any }[] = [];
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("https://api.telegram.org/file/")) return new Response(new TextEncoder().encode(url.split("/").pop()!)); // isi foto = nama file
  if (url.startsWith("https://api.telegram.org/")) {
    let body: any = {}; try { body = typeof init?.body === "string" ? JSON.parse(init.body) : {}; } catch { /**/ }
    tg.push({ method: url.split("/").pop()!, body });
    if ((globalThis as any).__tgFail?.has(body?.chat_id)) return new Response(JSON.stringify({ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }));
    return new Response(JSON.stringify({ ok: true, result: { username: "date_test_bot", file_path: `photos/${body?.file_id ?? "x"}` } }));
  }
  if (url.startsWith("https://docs.google.com/spreadsheets/")) { // Google Sheet palsu: atur lewat globalThis.__sheet
    const sh = (globalThis as any).__sheet ?? { status: 200, body: "", type: "text/csv" };
    if (sh.throw) throw new DOMException("timeout", "TimeoutError");
    return new Response(sh.body, { status: sh.status, headers: { "content-type": sh.type ?? "text/csv" } });
  }
  if (url.startsWith("http://storage.mock")) {
    // tanda tangan banyak file sekaligus (createSignedUrls) → array
    if (/\/object\/sign\/[^/]+$/.test(url.split("?")[0]) && init?.body) {
      const { paths } = JSON.parse(String(init.body));
      return new Response(JSON.stringify(paths.map((p: string) => ({ path: p, signedURL: `/object/sign/date-proofs/${p}?token=t`, error: null }))), { headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ Key: "x", signedURL: "/x" }), { headers: { "content-type": "application/json" } });
  }
  return realFetch(input, init);
}) as typeof fetch;
const TOKEN = Deno.env.get("DATE_BOT_TOKEN")!;
export async function initData(user: Record<string, unknown>) {
  const enc = new TextEncoder();
  const f: Record<string, string> = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  const dcs = Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join("\n");
  const k1 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sec = await crypto.subtle.sign("HMAC", k1, enc.encode(TOKEN));
  const k2 = await crypto.subtle.importKey("raw", sec, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = [...new Uint8Array(await crypto.subtle.sign("HMAC", k2, enc.encode(dcs)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return new URLSearchParams({ ...f, hash: h }).toString();
}
const ids: Record<string, string> = {};
export const U: Record<string, { id: number; first_name: string }> = {
  fer: { id: 1001, first_name: "Fer" }, andi: { id: 1002, first_name: "Andi" }, citra: { id: 1003, first_name: "Citra" },
  dewi: { id: 1004, first_name: "Dewi" }, eka: { id: 1005, first_name: "Eka" }, asing: { id: 9999, first_name: "Orang Asing" },
};
export async function call(who: string, action: string, data: Record<string, unknown> = {}) {
  ids[who] ??= await initData(U[who]);
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "content-type": "application/json", "x-telegram-init-data": ids[who] }, body: JSON.stringify({ action, ...data }) });
  return { status: r.status, body: await r.json() };
}
export async function upload(who: string, action: string, file: File) {
  ids[who] ??= await initData(U[who]);
  const fd = new FormData(); fd.append("action", action); fd.append("file", file);
  const r = await realFetch("http://localhost:8000/date/api", { method: "POST", headers: { "x-telegram-init-data": ids[who] }, body: fd });
  return { status: r.status, body: await r.json() };
}
export async function bot(update: unknown) {
  return realFetch("http://localhost:8000/date/bot", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "testhook" }, body: JSON.stringify(update) });
}
export const sent = (chat: number) => tg.filter((c) => c.body?.chat_id == chat);
