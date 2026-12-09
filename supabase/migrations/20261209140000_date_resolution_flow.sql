-- Alur resolusi: tulis sendiri → submit → lihat pool & ambil inspirasi → tetapkan.
-- Tahap per anggota per tahun. Tanpa baris = belum submit (belum mulai / masih menulis).
create table date.resolution_status (
  member_id    uuid not null references date.members(id) on delete cascade,
  year         int  not null check (year between 2024 and 2100),
  stage        text not null check (stage in ('submitted','final')),
  submitted_at timestamptz not null default now(),
  finalized_at timestamptz,
  primary key (member_id, year)
);
create index resolution_status_year_idx on date.resolution_status (year);
alter table date.resolution_status enable row level security;
revoke all on date.resolution_status from anon, authenticated;

-- Tanda permanen "diambil dari pool". adopted_from bisa jadi null kalau sumbernya dihapus;
-- tanpa tanda ini salinan akan muncul di pool sebagai tulisan asli.
alter table date.resolutions add column adopted boolean not null default false;
update date.resolutions set adopted = true where adopted_from is not null;
