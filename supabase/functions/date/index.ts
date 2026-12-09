// DATE-ssistant — satu function, tiga rute (pola sama dengan function "tracker"):
//   /date/api     Mini App
//   /date/bot     webhook Telegram bot DATE
//   /date/notify  pengingat 08.00 & 18.00 WIB (dipanggil pg_cron)
//   /date/health  cek database, storage, bot (secret cron)
import { handleApi } from "./api.ts";
import { handleBot } from "./bot.ts";
import { handleNotify } from "./notify.ts";
import { handleHealth } from "./health.ts";

Deno.serve(async (req) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  try {
    if (path.endsWith("/api")) return await handleApi(req);
    if (path.endsWith("/bot")) return await handleBot(req);
    if (path.endsWith("/notify")) return await handleNotify(req);
    if (path.endsWith("/health")) return await handleHealth(req);
    return new Response("not found", { status: 404 });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});
