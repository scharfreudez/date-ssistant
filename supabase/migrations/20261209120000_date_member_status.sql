-- Status keanggotaan: anggota baru menunggu persetujuan DL/CT; keluar = dinonaktifkan (riwayat tetap ada).
alter table date.members
  add column status text not null default 'pending' check (status in ('pending','active','inactive'));
update date.members set status = 'active';
create index members_status_idx on date.members (status);

-- Menghapus anggota tidak boleh ikut menghapus tagihan yang dia kelola.
alter table date.bills drop constraint bills_creditor_id_fkey;
alter table date.bills add constraint bills_creditor_id_fkey foreign key (creditor_id) references date.members(id) on delete restrict;
