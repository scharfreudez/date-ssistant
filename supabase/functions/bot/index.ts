// Webhook Telegram bot: /start, /status, tombol RSVP, tombol konfirmasi transfer.
// GET ?setup=<CRON_SECRET> => daftarkan webhook, menu button, dan daftar perintah.
import {
  buildReminder, confirmPayment, getMemberByTelegram, HttpError, pendingFor, respondDuty, rsvpFollowUp, sendTo,
  setRsvp, snapshot, upsertMember,
} from "../_shared/core.ts";
import { esc, openAppButton, tg, WEBAPP_URL } from "../_shared/telegram.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

async function setup() {
  const hook = `${Deno.env.get("SUPABASE_URL")}/functions/v1/bot`;
  return {
    webhook: await tg("setWebhook", {
      url: hook, secret_token: WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
    }),
    menu: WEBAPP_URL
      ? await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Buka App", web_app: { url: WEBAPP_URL } } })
      : { ok: false, description: "WEBAPP_URL belum di-set" },
    commands: await tg("setMyCommands", {
      commands: [
        { command: "start", description: "Daftar & buka DATE-ssistant" },
        { command: "status", description: "Cek outstanding & acara yang belum dikonfirmasi" },
        { command: "app", description: "Buka aplikasi" },
      ],
    }),
  };
}

// deno-lint-ignore no-explicit-any
async function handleMessage(msg: any) {
  if (msg.chat?.type !== "private" || !msg.from) return;
  const text: string = msg.text ?? "";
  const me = await upsertMember(msg.from, { botStarted: true });
  const app = openAppButton();
  const markup = app.length ? { inline_keyboard: [app] } : undefined;

  if (text.startsWith("/status")) {
    const r = buildReminder(me, pendingFor(await snapshot(), me.id), "pagi");
    await sendTo(me, r?.text ?? "Semua beres 🎉 Tidak ada outstanding atau acara yang perlu dikonfirmasi.", r?.reply_markup ?? markup);
    return;
  }
  if (text.startsWith("/start") || text.startsWith("/app")) {
    await sendTo(me,
      `Halo ${esc(me.first_name || "teman")}! 👋 Selamat datang di <b>DATE-ssistant</b>.\n\n` +
        `Di sini kamu bisa:\n• konfirmasi kehadiran DATE / hangout\n• konfirmasi jadwal tugas (mis. konsumsi) & chat dengan partner tugas\n• lihat & bayar outstanding (patungan, kas)\n` +
        `• tulis resolusi tahunan & personal notes\n\nPengingat otomatis jam 08.00 & 18.00 WIB, hanya kalau ada yang perlu ditindaklanjuti.`,
      markup);
    return;
  }
  await sendTo(me, "Ketik /status untuk cek pengingat, atau buka app 👇", markup);
}

// deno-lint-ignore no-explicit-any
async function handleCallback(cq: any) {
  const answer = (text: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: alert });
  const me = await getMemberByTelegram(cq.from.id) ?? await upsertMember(cq.from, { botStarted: true });
  const [type, id, val] = String(cq.data ?? "").split(":");
  try {
    if (type === "r") {
      const status = val === "h" ? "hadir" : "tidak";
      const ev = await setRsvp(id, me, status);
      await answer(status === "hadir" ? "Tercatat: Hadir ✅" : "Tercatat: Tidak hadir");
      const f = rsvpFollowUp(ev, status);
      await sendTo(me, f.text, f.reply_markup);
    } else if (type === "d") {
      const ok = val === "y";
      const { duty, event } = await respondDuty(id, me, ok ? "confirmed" : "declined");
      await answer(ok ? "Siap, tugas dikonfirmasi 👍" : "Tercatat tidak bisa");
      await sendTo(me, ok
        ? `👍 Kamu terkonfirmasi tugas <b>${esc(duty.role)}</b> di ${esc(event.title)}.\nPakai chat tugas di app untuk koordinasi (mis. siapa bawa apa).`
        : `Oke, DL/CT sudah dikabari untuk cari pengganti tugas <b>${esc(duty.role)}</b>.`,
        { inline_keyboard: [openAppButton("Buka chat tugas")].filter((r) => r.length) });
    } else if (type === "p") {
      const accept = val === "ok";
      const res = await confirmPayment(id, me, accept);
      await answer(accept ? "Dikonfirmasi ✅" : "Ditandai belum masuk");
      if (cq.message) {
        await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
        await tg("sendMessage", {
          chat_id: cq.message.chat.id, reply_to_message_id: cq.message.message_id,
          text: accept ? (res.changed ? "✅ Tercatat lunas." : "Sudah lunas sebelumnya.") : "Oke, pengirim diminta cek & upload ulang.",
        });
      }
    } else {
      await answer("Tombol tidak dikenal");
    }
  } catch (e) {
    await answer(e instanceof HttpError ? e.message : "Terjadi kesalahan", true);
    if (!(e instanceof HttpError)) console.error(e);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    if (CRON_SECRET && url.searchParams.get("setup") === CRON_SECRET) {
      return new Response(JSON.stringify(await setup(), null, 2), { headers: { "content-type": "application/json" } });
    }
    return new Response("DATE-ssistant bot", { status: 200 });
  }
  if (!WEBHOOK_SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) {
    return new Response("unauthorized", { status: 401 });
  }
  const update = await req.json().catch(() => ({}));
  try {
    if (update.message) await handleMessage(update.message);
    else if (update.callback_query) await handleCallback(update.callback_query);
  } catch (e) {
    console.error(e);
  }
  return new Response("ok"); // selalu 200 agar Telegram tidak mengulang update
});
