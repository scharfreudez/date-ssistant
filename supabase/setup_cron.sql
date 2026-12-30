-- Sekali jalan setelah migration date_init. Secret dibuat acak di dalam database,
-- tidak pernah ditampilkan ke siapa pun.
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'date_cron_secret');
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'date_webhook_secret');
select vault.create_secret('https://hxnfvmhtrwrfdevcrqus.supabase.co', 'date_project_url');
-- secret untuk Google Apps Script backup (tools/backup-apps-script.gs); terpisah dari secret cron
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'date_backup_secret');
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'date_dashboard_secret');

-- 08.00 WIB = 01.00 UTC, 12.00 WIB = 05.00 UTC, 18.00 WIB = 11.00 UTC
select cron.schedule('date-notify-pagi', '0 1 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/notify',
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"pagi"}'::jsonb, timeout_milliseconds := 150000);
$$);
select cron.schedule('date-notify-siang', '0 5 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/notify',
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"siang"}'::jsonb, timeout_milliseconds := 150000);
$$);
select cron.schedule('date-notify-sore', '0 11 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/notify',
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"sore"}'::jsonb, timeout_milliseconds := 150000);
$$);

-- Pemanasan 1 menit sebelum tiap pengingat (11 Des 2026): health check tanpa kirim pesan.
select cron.schedule('date-warmup', '59 0,4,10 * * *', $$
  select net.http_get(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/health',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    timeout_milliseconds := 120000);
$$);

-- Hubungkan bot (jalankan SETELAH secret DATE_BOT_TOKEN diisi):
-- select net.http_get(
--   url := (select decrypted_secret from vault.decrypted_secrets where name='date_project_url') || '/functions/v1/date/bot?setup=1',
--   headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name='date_cron_secret')));
