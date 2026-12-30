// Webhook Telegram bot: /start, /status, tombol RSVP, tombol konfirmasi transfer.
// GET ?setup=<CRON_SECRET> => daftarkan webhook, menu button, dan daftar perintah.
import { COMMANDS, handleCommand, handleCommandButton, sendHelp } from "./commands.ts";
import { confirmClaim } from "./kas.ts";
import {
  activeLeads, approveMember, buildReminder, dayLabel, respondSwap, decidePayment, db, eventsOnDay, isActive, isLead, loadRuntime, memberName, quickCreateWeekly, getMemberByTelegram, HttpError, pendingFor, respondDuty, rsvpFollowUp, sendTo,
  setRsvp, snapshot, upsertMember,
} from "./core.ts";
import { esc, fmtDateTime, hasBotToken, openAppButton, RUNTIME, tg } from "./telegram.ts";
import { invalidateConfig } from "./db.ts";

async function setup(projectUrl: string, webhookSecret: string) {
  const WEBAPP_URL = RUNTIME.webappUrl;
  const hook = `${projectUrl}/functions/v1/date/bot`;
  return {
    webhook: await tg("setWebhook", {
      url: hook, secret_token: webhookSecret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
    }),
    menu: WEBAPP_URL
      ? await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Buka App", web_app: { url: WEBAPP_URL } } })
      : { ok: false, description: "WEBAPP_URL belum di-set" },
    commands: await tg("setMyCommands", {
      commands: COMMANDS,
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

  if (me.status === "pending") {
    await sendTo(me, `Halo ${esc(me.first_name || "teman")}! 👋 Pendaftaranmu di <b>DATE-ssistant</b> sudah diterima sistem dan sedang menunggu persetujuan Date Leader / Core Team. Kamu akan dapat pesan di sini begitu disetujui.`);
    return;
  }
  if (me.status === "inactive") {
    await sendTo(me, "Akunmu di DATE-ssistant sedang tidak aktif. Hubungi Date Leader kalau ini keliru.");
    return;
  }

  if (text.startsWith("/status")) {
    const r = buildReminder(me, pendingFor(await snapshot(), me.id), "pagi");
    await sendTo(me, r?.text ?? "Semua beres 🎉 Tidak ada outstanding atau acara yang perlu dikonfirmasi.", r?.reply_markup ?? markup);
    return;
  }
  if (text.startsWith("/start") || text.startsWith("/app")) {
    await sendHelp(me, `Halo ${esc(me.first_name || "teman")}! 👋 Selamat datang di <b>DATE-ssistant</b>.\nPengingat otomatis jam 08.00, 12.00 & 18.00 WIB, hanya kalau ada yang perlu ditindaklanjuti.\n\n`);
    return;
  }
  if (await handleCommand(me, msg)) return;
  await sendTo(me, "Ketik /bantuan untuk melihat yang bisa dilakukan, atau buka app 👇", markup);
}

// deno-lint-ignore no-explicit-any
async function handleCallback(cq: any) {
  const answer = (text: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: alert });
  const me = await getMemberByTelegram(cq.from.id) ?? await upsertMember(cq.from, { botStarted: true });
  const [type, id, val] = String(cq.data ?? "").split(":");
  try {
    if (!isActive(me)) throw new HttpError(403, me.status === "pending" ? "Akunmu masih menunggu persetujuan." : "Akunmu sudah tidak aktif.");
    if (type === "a") {
      const accept = val === "y";
      const res = await approveMember(me, id, accept);
      await answer(!res.changed ? "Sudah diproses sebelumnya" : accept ? "Diterima ✅" : "Ditolak");
      if (cq.message) {
        await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
        await tg("sendMessage", {
          chat_id: cq.message.chat.id, reply_to_message_id: cq.message.message_id,
          text: !res.changed ? `${memberName(res.member)} sudah diproses sebelumnya (${res.member.status}).`
            : accept ? `✅ ${memberName(res.member)} diterima sebagai Probation oleh ${memberName(me)}.` : `${memberName(res.member)} ditolak oleh ${memberName(me)}.`,
        });
      }
    } else if (type === "w") { // perencanaan acara mingguan (khusus DL/CT)
      if (!isLead(me)) throw new HttpError(403, "Khusus Date Leader dan Core Team.");
      const conf = await loadRuntime();
      const target = val;
      const clear = () => cq.message && tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      // DL/CT lain diberi tahu siapa yang sudah mengonfirmasi, supaya tidak menekan tombol yang sama.
      const tellOthers = async (text: string) => {
        for (const l of await activeLeads()) if (l.id !== me.id) await sendTo(l, text).catch(() => {});
      };
      if (id === "x") {
        const existing = await eventsOnDay(target);
        if (existing.length) throw new HttpError(400, `Sudah ada acara: ${existing[0].title}`);
        await db.from("settings").upsert({ key: "skip_date", value: target }, { onConflict: "key" });
        invalidateConfig();
        await answer("Ditandai libur");
        await clear();
        await sendTo(me, `🚫 ${esc(dayLabel(target))} ditandai <b>libur</b>. Pengingat perencanaan berhenti sampai minggu depan.`);
        await tellOthers(`ℹ️ ${esc(memberName(me))} menandai ${esc(dayLabel(target))} <b>libur</b>. Pengingat perencanaan berhenti, tidak perlu konfirmasi lagi.`);
      } else {
        // c = sesuai Google Sheet; d/o/h = DL/CT memilih jenisnya sendiri (offline/online/hangout)
        const mode = id === "c" ? "sheet" : id === "o" ? "date_online" : id === "h" ? "hangout" : "date";
        const r = await quickCreateWeekly(conf, me, target, mode);
        await answer("Acara dibuat ✅");
        await clear();
        const lines = [`✅ <b>${esc(r.ev.title)}</b> dibuat untuk ${fmtDateTime(r.ev.starts_at)}. Undangan terkirim ke ${r.sent} anggota.`];
        for (const d of r.duties) lines.push(`🧩 ${esc(d.role)}: ${d.names.map(esc).join(", ")} (${d.notified} dikabari)`);
        if (r.unknown.length) lines.push(`⚠️ Tugas belum dibuat untuk: ${r.unknown.map(esc).join(", ")}. Nama tidak dikenali → minta Claude menambahkan alias; belum disetujui/nonaktif → aktifkan di tab Tim, lalu tambahkan tugasnya di tab Jadwal.`);
        if (r.sheetError) lines.push(`⚠️ Google Sheet tidak bisa dibaca (${esc(r.sheetError)}), jadi tugas tidak dibuat otomatis. Tambahkan di tab Jadwal.`);
        lines.push("Ubah detailnya di app kalau perlu.");
        await sendTo(me, lines.join("\n"), { inline_keyboard: [openAppButton("Buka app")].filter((x) => x.length) });
        await tellOthers(`ℹ️ ${esc(memberName(me))} sudah mengonfirmasi <b>${esc(r.ev.title)}</b> (${fmtDateTime(r.ev.starts_at)}). Pengingat perencanaan berhenti, tidak perlu konfirmasi lagi.${r.unknown.length ? `\n⚠️ Tugas belum dibuat untuk: ${r.unknown.map(esc).join(", ")}.` : ""}`);
      }
    } else if (type === "r") {
      const status = val === "h" ? "hadir" : "tidak";
      const res = await setRsvp(id, me, status);
      await answer(status === "hadir" ? "Tercatat: Hadir ✅" : "Tercatat: Tidak hadir");
      const f = rsvpFollowUp(res, status);
      await sendTo(me, f.text, f.reply_markup);
    } else if (type === "d") {
      const ok = val === "y";
      const { duty, event } = await respondDuty(id, me, ok ? "confirmed" : "declined");
      await answer(ok ? "Siap, tugas dikonfirmasi 👍" : "Tercatat tidak bisa");
      await sendTo(me, ok
        ? `👍 Kamu terkonfirmasi tugas <b>${esc(duty.role)}</b> di ${esc(event.title)}.\nPakai chat tugas di app untuk koordinasi (mis. siapa bawa apa).`
        : `Oke, DL/CT sudah dikabari untuk cari pengganti tugas <b>${esc(duty.role)}</b>.`,
        { inline_keyboard: [openAppButton("Buka chat tugas")].filter((r) => r.length) });
    } else if (type === "s") { // pengganti tugas: si pengganti menjawab "Saya ambil" / "Tidak bisa"
      const accept = val === "y";
      const res = await respondSwap(id, me, accept);
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      if (!res.changed) await answer("Sudah diproses sebelumnya");
      else {
        await answer(accept ? "Tugas pindah ke kamu 👍" : "Tercatat tidak bisa");
        await sendTo(me, accept
          ? `👍 Kamu sekarang bertugas <b>${esc(res.duty!.role)}</b> di ${esc(res.event!.title)}, menggantikan ${esc(res.fromName!)}.\nPakai chat tugas di app untuk koordinasi.`
          : `Oke, dicatat. Tugas <b>${esc(res.duty!.role)}</b> tetap pada ${esc(res.fromName!)}.`,
          accept ? { inline_keyboard: [openAppButton("Buka chat tugas")].filter((x) => x.length) } : undefined);
      }
    } else if (type === "q") { // approve pembayaran (bisa beberapa hutang sekaligus), khusus penalang
      const accept = val === "ok";
      const res = await decidePayment(id, me, accept);
      await answer(!res.changed ? "Sudah diproses sebelumnya" : accept ? "Di-approve ✅" : "Ditolak");
      if (cq.message) {
        await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
        await tg("sendMessage", {
          chat_id: cq.message.chat.id, reply_to_message_id: cq.message.message_id,
          text: !res.changed ? `Sudah diproses sebelumnya (${res.payment.status}).` : accept ? "✅ Approved. Hutangnya selesai." : "Oke, hutangnya dibuka lagi dan pengirim diminta cek & upload ulang.",
        });
      }
    } else if (type === "k") { // pengaju klaim menjawab: uangnya sudah masuk atau belum
      const accept = val === "ok";
      const res = await confirmClaim(id, me, accept);
      await answer(!res.changed ? "Sudah diproses sebelumnya" : accept ? "Tercatat sudah masuk ✅" : "Tercatat belum masuk");
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
    } else {
      const r = await handleCommandButton(me, type, id, val);
      if (!r) return void await answer("Tombol tidak dikenal");
      await answer(r.answer);
      if (r.clear && cq.message) await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
    }
  } catch (e) {
    await answer(e instanceof HttpError ? e.message : "Terjadi kesalahan", true);
    if (!(e instanceof HttpError)) console.error(e);
  }
}

// Telegram mengirim ulang update yang sama kalau tidak dijawab dalam ±60 detik. Update dijawab 200 seketika dan dikerjakan
// di latar belakang; update_id yang sudah diterima instance ini dilewati.
const seen = new Set<number>();
// deno-lint-ignore no-explicit-any
async function work(update: any) {
  if (typeof update.update_id === "number") {
    if (seen.has(update.update_id)) return;
    seen.add(update.update_id);
    if (seen.size > 500) seen.delete(seen.values().next().value!);
  }
  try {
    if (update.message) await handleMessage(update.message);
    else if (update.callback_query) await handleCallback(update.callback_query);
  } catch (e) {
    console.error(e);
  }
}

export async function handleBot(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "POST") {
    const update = await req.json().catch(() => ({})), secret = req.headers.get("x-telegram-bot-api-secret-token");
    const allowed = async () => { const c = await loadRuntime(); return !!c.webhookSecret && secret === c.webhookSecret; };
    // deno-lint-ignore no-explicit-any
    const bg = (globalThis as any).EdgeRuntime?.waitUntil;
    if (bg && secret) { // produksi
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime.waitUntil(allowed().then((ok) => ok ? work(update) : undefined).catch((e: unknown) => console.error(e)));
      return new Response("ok");
    }
    if (!(await allowed())) return new Response("unauthorized", { status: 401 });
    await work(update);
    return new Response("ok"); // selalu 200 agar Telegram tidak mengulang update
  }
  const conf = await loadRuntime();
  if (url.searchParams.has("setup")) {
    // Dipicu dari SQL (pg_net) dengan secret cron dari vault — tidak perlu ada yang mengetik secret.
    if (!conf.cronSecret || req.headers.get("x-cron-secret") !== conf.cronSecret) return new Response("unauthorized", { status: 401 });
    if (!hasBotToken()) return new Response(JSON.stringify({ ok: false, error: "Secret DATE_BOT_TOKEN belum diisi" }), { status: 400 });
    return new Response(JSON.stringify(await setup(conf.projectUrl, conf.webhookSecret), null, 2), { headers: { "content-type": "application/json" } });
  }
  return new Response("DATE-ssistant bot", { status: 200 });
}
