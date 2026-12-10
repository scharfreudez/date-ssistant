-- Jadwal dari Google Sheet: alias nama (dikelola lewat Claude/SQL, tanpa UI), pengingat perencanaan 2x sehari,
-- dan permintaan pengganti tugas (menunggu konfirmasi si pengganti).

-- Alias nama di sheet -> anggota. alias disimpan dalam bentuk ternormalisasi (huruf kecil, tanpa spasi/tanda baca).
create table date.member_aliases (
  alias      text primary key check (alias = lower(alias) and length(alias) between 1 and 60),
  member_id  uuid not null references date.members(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index member_aliases_member_idx on date.member_aliases (member_id);

-- Pengingat perencanaan sore (18.00) punya slot sendiri supaya tidak bentrok dengan slot 'sore' biasa.
alter table date.notification_log drop constraint notification_log_slot_check;
alter table date.notification_log add constraint notification_log_slot_check
  check (slot in ('pagi','siang','sore','plan','plan_sore'));

-- Permintaan pengganti tugas. Tugas baru pindah setelah si pengganti menekan "Saya ambil".
create table date.duty_swaps (
  id            uuid primary key default gen_random_uuid(),
  duty_id       uuid not null references date.duties(id) on delete cascade,
  from_member   uuid not null references date.members(id) on delete cascade,
  to_member     uuid not null references date.members(id) on delete cascade,
  requested_by  uuid not null references date.members(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create index duty_swaps_duty_idx on date.duty_swaps (duty_id);
create index duty_swaps_from_idx on date.duty_swaps (from_member);
create index duty_swaps_to_idx on date.duty_swaps (to_member);
create index duty_swaps_requested_by_idx on date.duty_swaps (requested_by);
create unique index duty_swaps_one_pending on date.duty_swaps (duty_id, from_member) where status = 'pending';

do $$
declare t text;
begin
  foreach t in array array['member_aliases','duty_swaps'] loop
    execute format('alter table date.%I enable row level security', t);
    execute format('revoke all on date.%I from anon, authenticated', t);
  end loop;
end $$;

-- Jam default: DATE offline & hangout 19.00, DATE online 19.30.
insert into date.settings (key, value) values ('weekly_time', '19:00'), ('online_time', '19:30')
on conflict (key) do update set value = excluded.value;
insert into date.settings (key, value) values ('schedule_sheet_url', '') on conflict (key) do nothing;
