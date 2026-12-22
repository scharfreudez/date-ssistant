-- Daftar ulang tahun anggota + pengingat jam 00.00 WIB. Hanya menambah tabel/fungsi; tidak mengubah data yang ada.
-- Repo ini publik: JANGAN menulis nama atau tanggal lahir asli di sini. Datanya diisi langsung di database.
create table date.birthdays (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(name) between 1 and 120),
  month      smallint not null check (month between 1 and 12),
  day        smallint not null check (day between 1 and 31),
  -- Opsional: akun Telegram orangnya. Kosong = dicocokkan dari nama (birthday.ts).
  member_id  uuid unique references date.members(id) on delete set null,
  created_at timestamptz not null default now(),
  -- 2000 = tahun kabisat, jadi 29 Feb sah dan 31 Apr ditolak
  constraint birthdays_valid_date check (day <= extract(day from (make_date(2000, month, 1) + interval '1 month' - interval '1 day')))
);
alter table date.birthdays enable row level security;
revoke all on date.birthdays from anon, authenticated;

-- Siapa yang berulang tahun pada tanggal d. Lahir 29 Feb dirayakan 28 Feb di tahun bukan kabisat.
create function date.birthdays_on(d date) returns setof date.birthdays
language sql stable set search_path = '' as $$
  select b.* from date.birthdays b
  where (b.month = extract(month from d) and b.day = extract(day from d))
     or (b.month = 2 and b.day = 29 and extract(month from d) = 2 and extract(day from d) = 28 and extract(month from d + 1) = 3)
  order by b.name;
$$;
revoke all on function date.birthdays_on(date) from public, anon, authenticated;

alter table date.notification_log drop constraint notification_log_slot_check;
alter table date.notification_log add constraint notification_log_slot_check
  check (slot in ('pagi','siang','sore','plan','plan_sore','klaim','ultah'));
