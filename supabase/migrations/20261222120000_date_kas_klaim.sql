-- Uang kas: klaim pengeluaran, tagihan dari teks (ditahan dulu untuk cek akhir), dan pengingatnya.
-- Hanya menambah tabel/pengaturan; tidak mengubah data yang ada.

-- Klaim ke kas. review = ditahan, menunggu pengaju menjalankan sendiri.
create table date.claims (
  id            uuid primary key default gen_random_uuid(),
  claimant_id   uuid not null references date.members(id),
  category      text not null check (category in ('snack','kue','lain')),
  title         text not null check (length(title) between 1 and 120),
  event_id      uuid references date.events(id) on delete set null,
  amount        bigint not null check (amount > 0 and amount <= 100000000),
  budget        bigint check (budget >= 0),
  note          text check (length(note) <= 300),
  -- Penerima uang: anggota (payee_id), atau rekening lain yang diketik (payee_id kosong).
  payee_id      uuid references date.members(id),
  payee_name    text check (length(payee_name) <= 120),
  payee_bank    text check (length(payee_bank) <= 60),
  payee_account text check (length(payee_account) <= 40),
  receipt_path  text not null,
  receipt_hash  text check (length(receipt_hash) <= 64),
  status        text not null default 'review'
                check (status in ('review','submitted','needs_fix','paid','not_received','done','cancelled')),
  reason        text check (length(reason) <= 300),
  payout_path   text,
  paid_by       uuid references date.members(id),
  created_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  paid_at       timestamptz,
  closed_at     timestamptz,
  check (payee_id is not null or (payee_name is not null and payee_bank is not null and payee_account is not null))
);
create index claims_payee_idx on date.claims (payee_id);
create index claims_claimant_idx on date.claims (claimant_id);
create index claims_event_idx on date.claims (event_id);
create index claims_paid_by_idx on date.claims (paid_by);
create index claims_status_idx on date.claims (status);

-- Pesanan/item yang ditagihkan ke orang itu, mis. "Bakmi ayam, es teh". (kolom note sudah dipakai untuk "tunai")
alter table date.bill_items add column detail text check (length(detail) <= 300);

-- Tagihan dari teks. rows = JSON [{name, amount, detail}] apa adanya, supaya bisa diperiksa ulang.
create table date.bill_drafts (
  id            uuid primary key default gen_random_uuid(),
  created_by    uuid not null references date.members(id),
  kind          text not null check (kind in ('patungan','kas','piutang')),
  title         text not null check (length(title) between 1 and 120),
  creditor_id   uuid not null references date.members(id),
  due_date      date,
  total         bigint not null check (total >= 0),
  rows          text not null,
  shot_path     text,
  shot_hash     text check (length(shot_hash) <= 64),
  status        text not null default 'review' check (status in ('review','waiting','sent','cancelled')), -- waiting = menunggu persetujuan penerima
  reason        text check (length(reason) <= 300),
  bill_id       uuid references date.bills(id) on delete set null,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create index bill_drafts_created_by_idx on date.bill_drafts (created_by);
create index bill_drafts_creditor_idx on date.bill_drafts (creditor_id);
create index bill_drafts_bill_idx on date.bill_drafts (bill_id);

-- Percakapan command bot yang sedang berjalan (satu per anggota, kedaluwarsa 1 jam).
create table date.bot_sessions (
  member_id   uuid primary key references date.members(id) on delete cascade,
  flow        text not null check (flow in ('tagihan','klaim','bayar')),
  step        text not null,
  data        text not null default '{}',
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['claims','bill_drafts','bot_sessions'] loop
    execute format('alter table date.%I enable row level security', t);
    execute format('revoke all on date.%I from anon, authenticated', t);
  end loop;
end $$;

alter table date.notification_log drop constraint notification_log_slot_check;
alter table date.notification_log add constraint notification_log_slot_check
  check (slot in ('pagi','siang','sore','plan','plan_sore','klaim'));

-- kas_holder_id kosong = Date Leader aktif yang paling lama terdaftar.
insert into date.settings (key, value) values
  ('kas_holder_id', ''), ('kas_opening', '0'), ('kas_snack_per_person', '20000'), ('kas_cake_budget', '200000')
on conflict (key) do nothing;
