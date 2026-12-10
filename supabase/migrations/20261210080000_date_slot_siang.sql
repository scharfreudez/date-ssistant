-- Pengingat kehadiran 3x sehari: 08.00, 12.00, 18.00 WIB (12.00 WIB = 05.00 UTC)
alter table date.notification_log drop constraint notification_log_slot_check;
alter table date.notification_log add constraint notification_log_slot_check check (slot in ('pagi','siang','sore','plan'));

select cron.schedule('date-notify-siang', '0 5 * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'date_project_url') || '/functions/v1/date/notify',
    headers := jsonb_build_object('Content-Type','application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'date_cron_secret')),
    body    := '{"slot":"siang"}'::jsonb, timeout_milliseconds := 60000);
$$);
