-- Jenis acara: DATE offline (default Brokoli House), DATE online (Discord), Hangout, Acara lain.
alter table date.events drop constraint events_kind_check;
alter table date.events add constraint events_kind_check check (kind in ('date','date_online','hangout','other'));
alter table date.events add column online_url text;

-- Pengingat perencanaan mingguan untuk DL/CT memakai slot 'plan'.
alter table date.notification_log drop constraint notification_log_slot_check;
alter table date.notification_log add constraint notification_log_slot_check check (slot in ('pagi','sore','plan'));

-- weekly_day: 0=Minggu … 4=Kamis … 6=Sabtu. skip_date: tanggal acara mingguan yang diliburkan.
insert into date.settings (key, value) values
  ('weekly_day', '4'), ('weekly_time', '19:30'),
  ('default_location', 'Brokoli House'), ('discord_url', 'https://discord.gg/contoh-link'),
  ('skip_date', '')
on conflict (key) do nothing;
