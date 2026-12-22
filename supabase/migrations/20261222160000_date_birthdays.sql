-- Daftar ulang tahun anggota. Hanya menambah tabel; tidak mengubah data yang ada. Tidak ada pengingat bot (sudah ada di myJPCC).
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
