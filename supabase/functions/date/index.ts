// DATE-ssistant — satu function, tiga rute (pola sama dengan function "tracker"):
//   /date/api     Mini App
//   /date/bot     webhook Telegram bot DATE
//   /date/notify  pengingat 08.00, 12.00 & 18.00 WIB (dipanggil pg_cron)
//   /date/health  cek database, storage, bot (secret cron)
//   /date/backup  ekspor cadangan untuk Google Drive (secret backup)
//   /date/dashboard  ringkasan acara berikutnya untuk dashboard pribadi DL (secret dashboard, hanya baca)
import { handleApi } from "./api.ts";
import { handleBot } from "./bot.ts";
import { handleNotify } from "./notify.ts";
import { handleHealth } from "./health.ts";
import { handleBackup } from "./backup.ts";
import { handleDashboard } from "./dashboard.ts";

Deno.serve(async (req) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  try {
    if (path.endsWith("/api")) return await handleApi(req);
    if (path.endsWith("/bot")) return await handleBot(req);
    if (path.endsWith("/notify")) return await handleNotify(req);
    if (path.endsWith("/health")) return await handleHealth(req);
    if (path.endsWith("/backup")) return await handleBackup(req);
    if (path.endsWith("/dashboard")) return await handleDashboard(req);
    return new Response("not found", { status: 404 });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});
