-- Pasang SETELAH function versi ulang tahun aktif. Function hanya dipanggil bila memang ada yang berulang tahun.
-- 00.00 WIB = 17.00 UTC. Run 00.05 hanya mengulang yang gagal (notification_log mencegah kiriman dobel).
select cron.schedule('date-birthday', '0,5 17 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/birthday',
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from date.birthdays_on((now() at time zone 'Asia/Jakarta')::date));
$$);
-- Pemanasan 23.58 WIB supaya pesan 00.00 tidak tertahan start dingin.
select cron.schedule('date-birthday-warmup', '58 16 * * *', $$
  select net.http_get(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/health',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    timeout_milliseconds := 120000)
  where exists (select 1 from date.birthdays_on((now() at time zone 'Asia/Jakarta')::date + 1));
$$);
