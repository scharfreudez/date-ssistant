-- Bill dari struk (per item), pembayaran gabungan beberapa hutang dengan satu bukti, data diri anggota.

-- 1. Data diri & rekening (bank_info lama tetap ada sebagai cadangan teks bebas)
alter table date.members
  add column full_name    text check (length(full_name) <= 120),
  add column phone        text check (length(phone) <= 30),
  add column bank_name    text check (length(bank_name) <= 60),
  add column bank_account text check (length(bank_account) <= 40),
  add column bank_holder  text check (length(bank_holder) <= 120),
  add column ewallet      text check (length(ewallet) <= 120);

-- 2. Bill struk: tempat, tanggal, rincian biaya sesuai struk
alter table date.bills drop constraint bills_kind_check;
alter table date.bills add constraint bills_kind_check check (kind in ('patungan','kas','piutang','bill'));
alter table date.bills
  add column place          text check (length(place) <= 120),
  add column bill_date      date,
  add column subtotal       bigint check (subtotal >= 0),
  add column discount       bigint not null default 0 check (discount >= 0),
  add column service_amount bigint not null default 0 check (service_amount >= 0),
  add column tax_amount     bigint not null default 0 check (tax_amount >= 0),
  add column adjust_amount  bigint not null default 0,          -- pembulatan / biaya lain (boleh negatif)
  add column grand_total    bigint check (grand_total >= 0),
  add column receipt_path   text;

create table date.bill_lines (
  id         uuid primary key default gen_random_uuid(),
  bill_id    uuid not null references date.bills(id) on delete cascade,
  position   int  not null,
  name       text not null check (length(name) between 1 and 120),
  qty        int  not null check (qty between 1 and 999),
  amount     bigint not null check (amount >= 0),               -- harga total baris (qty x harga satuan)
  unique (bill_id, position)
);
create table date.bill_line_shares (
  line_id   uuid not null references date.bill_lines(id) on delete cascade,
  member_id uuid not null references date.members(id) on delete restrict,
  units     int  not null default 1 check (units between 1 and 999), -- bobot: porsi/unit yang dimakan
  primary key (line_id, member_id)
);
create index bill_lines_bill_idx on date.bill_lines (bill_id);
create index bill_line_shares_member_idx on date.bill_line_shares (member_id);

-- 3. Pembayaran: satu bukti transfer untuk satu atau beberapa hutang ke penalang yang sama
create table date.payments (
  id          uuid primary key default gen_random_uuid(),
  debtor_id   uuid not null references date.members(id) on delete restrict,
  creditor_id uuid not null references date.members(id) on delete restrict,
  amount      bigint not null check (amount > 0),
  proof_path  text not null,
  note        text check (length(note) <= 300),
  status      text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references date.members(id) on delete set null
);
create index payments_creditor_idx on date.payments (creditor_id) where status = 'submitted';
create index payments_debtor_idx on date.payments (debtor_id);

alter table date.bill_items
  add column payment_id     uuid references date.payments(id) on delete set null,
  add column items_amount   bigint,   -- bagian dari item yang dimakan
  add column charges_amount bigint;   -- bagian service + pajak - diskon + pembulatan
create index bill_items_payment_idx on date.bill_items (payment_id);

alter table date.bill_lines enable row level security;
alter table date.bill_line_shares enable row level security;
alter table date.payments enable row level security;
revoke all on date.bill_lines, date.bill_line_shares, date.payments from anon, authenticated;
