-- DATE-ssistant: skema "date" (berdampingan dengan skema "tracker" di project yang sama).
-- Skema ini TIDAK dibuka ke Data API. Satu-satunya jalan masuk adalah Edge Function date-*
-- lewat koneksi Postgres langsung. RLS aktif tanpa policy + revoke sebagai lapisan tambahan.

create schema if not exists date;
revoke all on schema date from public, anon, authenticated;

-- Konfigurasi non-rahasia (URL app, link myJPCC, Telegram ID DL awal)
create table date.settings (
  key    text primary key,
  value  text not null default ''
);
insert into date.settings (key, value) values ('webapp_url', ''), ('myjpcc_url', ''), ('dl_telegram_ids', '');

create table date.members (
  id              uuid primary key default gen_random_uuid(),
  telegram_id     bigint not null unique,
  username        text,
  first_name      text not null default '',
  last_name       text,
  photo_url       text,
  -- dl = Date Leader, ct = Core Team, dm = Date Member, probation = anggota baru
  role            text not null default 'probation' check (role in ('dl','ct','dm','probation')),
  theme           text not null default 'professional',
  bot_started     boolean not null default false,   -- bot boleh kirim DM
  notify_enabled  boolean not null default true,
  bank_info       text,                              -- rekening penerima transfer
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz
);

create table date.events (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null default 'date' check (kind in ('date','hangout')),
  title             text not null check (length(title) between 1 and 120),
  starts_at         timestamptz not null,
  location          text,
  description       text,
  absen_url         text,
  status            text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  created_by        uuid references date.members(id) on delete set null,
  created_at        timestamptz not null default now(),
  broadcast_at      timestamptz
);
create index events_starts_at_idx on date.events (starts_at) where status = 'scheduled';
create index events_created_by_idx on date.events (created_by);

create table date.rsvps (
  event_id      uuid not null references date.events(id) on delete cascade,
  member_id     uuid not null references date.members(id) on delete cascade,
  status        text not null check (status in ('hadir','tidak')),
  reason        text,
  responded_at  timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index rsvps_member_idx on date.rsvps (member_id);

-- Notes acara: siapa pun boleh menulis (bahan pertanyaan, link, sharing), tampil dengan nama penulis
create table date.event_notes (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references date.events(id) on delete cascade,
  member_id   uuid not null references date.members(id) on delete cascade,
  body        text not null check (length(body) between 1 and 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index event_notes_event_idx on date.event_notes (event_id, created_at);
create index event_notes_member_idx on date.event_notes (member_id);

-- Jadwal tugas per acara (konsumsi, fasilitator, worship, dll.)
create table date.duties (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references date.events(id) on delete cascade,
  role        text not null check (length(role) between 1 and 60),
  notes       text,
  created_by  uuid references date.members(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index duties_event_idx on date.duties (event_id);
create index duties_created_by_idx on date.duties (created_by);

create table date.duty_assignees (
  duty_id       uuid not null references date.duties(id) on delete cascade,
  member_id     uuid not null references date.members(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending','confirmed','declined')),
  reason        text,
  responded_at  timestamptz,
  primary key (duty_id, member_id)
);
create index duty_assignees_member_idx on date.duty_assignees (member_id);

-- Chat tim tugas (mis. konsumsi: siapa bawa apa)
create table date.duty_messages (
  id          uuid primary key default gen_random_uuid(),
  duty_id     uuid not null references date.duties(id) on delete cascade,
  member_id   uuid not null references date.members(id) on delete cascade,
  body        text not null check (length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index duty_messages_duty_idx on date.duty_messages (duty_id, created_at);
create index duty_messages_member_idx on date.duty_messages (member_id);

-- Tagihan: patungan, uang kas, piutang antar anggota
create table date.bills (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('patungan','kas','piutang')),
  title        text not null check (length(title) between 1 and 120),
  description  text,
  creditor_id  uuid not null references date.members(id) on delete cascade,  -- penerima transfer
  bank_info    text,
  due_date     date,
  closed       boolean not null default false,
  created_by   uuid references date.members(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index bills_creditor_idx on date.bills (creditor_id);
create index bills_created_by_idx on date.bills (created_by);

create table date.bill_items (
  id            uuid primary key default gen_random_uuid(),
  bill_id       uuid not null references date.bills(id) on delete cascade,
  debtor_id     uuid not null references date.members(id) on delete cascade,
  amount        bigint not null check (amount > 0),   -- Rupiah, tanpa desimal
  status        text not null default 'unpaid' check (status in ('unpaid','submitted','paid')),
  proof_path    text,
  note          text,
  submitted_at  timestamptz,
  paid_at       timestamptz,
  confirmed_by  uuid references date.members(id) on delete set null,
  unique (bill_id, debtor_id)
);
create index bill_items_debtor_idx on date.bill_items (debtor_id) where status <> 'paid';
create index bill_items_confirmed_by_idx on date.bill_items (confirmed_by);

create table date.notes (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references date.members(id) on delete cascade,
  title       text not null default '',
  body        text not null default '',
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index notes_member_idx on date.notes (member_id, updated_at desc);

create table date.resolutions (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references date.members(id) on delete cascade,
  year          int  not null check (year between 2024 and 2100),
  category      text not null check (category in ('karier','keuangan','kesehatan','pengembangan','relasi','gaya_hidup')),
  content       text not null check (length(content) between 1 and 500),
  adopted_from  uuid references date.resolutions(id) on delete set null,
  done          boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index resolutions_year_idx on date.resolutions (year, category);
create index resolutions_member_idx on date.resolutions (member_id, year);
create index resolutions_adopted_from_idx on date.resolutions (adopted_from);
create unique index resolutions_no_double_adopt on date.resolutions (member_id, adopted_from) where adopted_from is not null;

-- Mencegah notifikasi dobel bila cron terpanggil dua kali
create table date.notification_log (
  member_id  uuid not null references date.members(id) on delete cascade,
  slot       text not null check (slot in ('pagi','sore')),
  day        date not null,
  sent_at    timestamptz not null default now(),
  primary key (member_id, slot, day)
);

-- Kunci semua tabel
do $$
declare t text;
begin
  foreach t in array array['settings','members','events','event_notes','rsvps','duties','duty_assignees','duty_messages','bills','bill_items','notes','resolutions','notification_log'] loop
    execute format('alter table date.%I enable row level security', t);
    execute format('revoke all on date.%I from anon, authenticated', t);
  end loop;
end $$;

-- Bucket privat untuk bukti transfer (maks 5 MB, gambar saja)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('date-proofs', 'date-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
