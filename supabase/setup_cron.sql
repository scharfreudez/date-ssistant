-- Jalankan SEKALI di SQL Editor Supabase setelah function `notify` ter-deploy.
-- Ganti <PROJECT_REF> dan <CRON_SECRET> (sama dengan secret CRON_SECRET di Edge Functions).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://<PROJECT_REF>.supabase.co/functions/v1/notify', 'date_notify_url');
select vault.create_secret('<CRON_SECRET>', 'date_cron_secret');

-- 08.00 WIB = 01.00 UTC, 18.00 WIB = 11.00 UTC
select cron.schedule('date-notify-pagi', '0 1 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_notify_url'),
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"pagi"}'::jsonb,
    timeout_milliseconds := 60000);
$$);

select cron.schedule('date-notify-sore', '0 11 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_notify_url'),
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"sore"}'::jsonb,
    timeout_milliseconds := 60000);
$$);

-- Cek jadwal:   select * from cron.job;
-- Cek hasil:    select * from cron.job_run_details order by start_time desc limit 10;
-- Hapus jadwal: select cron.unschedule('date-notify-pagi'); select cron.unschedule('date-notify-sore');
