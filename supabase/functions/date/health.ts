// Cek kesehatan (dipanggil dari SQL via pg_net dengan secret cron): database, storage bukti transfer, bot.
import { BUCKET, sql, storage } from "./db.ts";
import { loadRuntime } from "./core.ts";
import { hasBotToken, tg } from "./telegram.ts";

export async function handleHealth(req: Request): Promise<Response> {
  const conf = await loadRuntime();
  if (!conf.cronSecret || req.headers.get("x-cron-secret") !== conf.cronSecret) return new Response("unauthorized", { status: 401 });
  const out: Record<string, unknown> = {};
  try {
    const [r] = await sql`select count(*)::int as members, count(*) filter (where status = 'active')::int as active from date.members`;
    out.db = { ok: true, ...r };
  } catch (e) { out.db = { ok: false, error: String(e) }; }
  try {
    // PNG 1x1 (bucket hanya menerima gambar)
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (c) => c.charCodeAt(0));
    const path = `_health/${Date.now()}.png`;
    const up = await storage.from(BUCKET).upload(path, new Blob([png], { type: "image/png" }), { contentType: "image/png" });
    if (up.error) throw up.error;
    const signed = await storage.from(BUCKET).createSignedUrl(path, 60);
    await storage.from(BUCKET).remove([path]);
    out.storage = { ok: !signed.error, error: signed.error?.message };
  } catch (e) { out.storage = { ok: false, error: String((e as Error).message ?? e) }; }
  if (hasBotToken()) {
    const me = await tg("getMe", {});
    const wh = await tg("getWebhookInfo", {});
    // deno-lint-ignore no-explicit-any
    const w = wh.result as any;
    out.bot = { ok: me.ok, username: (me.result as { username?: string })?.username, webhook_ok: !!w?.url?.endsWith("/date/bot"), pending_updates: w?.pending_update_count, last_error: w?.last_error_message ?? null };
  } else out.bot = { ok: false, error: "DATE_BOT_TOKEN kosong" };
  out.webapp_url = conf.webappUrl;
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json" } });
}
