begin;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists users_username_lower_idx
  on public.users (lower(username));

create table if not exists public.chargers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  location text not null
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  charger_id uuid not null references public.chargers (id),
  user_id uuid not null references public.users (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),

  constraint reservations_duration_check check (
    ends_at - starts_at in (
      interval '1 hour', interval '2 hours', interval '3 hours',
      interval '4 hours', interval '5 hours', interval '6 hours'
    )
  ),

  constraint reservations_no_overlap exclude using gist (
    charger_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
);

create index if not exists reservations_user_idx
  on public.reservations (user_id, starts_at);

alter table public.users enable row level security;
alter table public.chargers enable row level security;
alter table public.reservations enable row level security;

insert into public.chargers (name, location) values
  ('A', 'London, King''s Cross'),
  ('B', 'London, King''s Cross'),
  ('C', 'London, King''s Cross'),
  ('D', 'London, King''s Cross')
on conflict (name) do nothing;

commit;

-- na początku pliku
-- Schemat i dane startowe. Skrypt można bezpiecznie uruchomić ponownie.

-- nad "create schema if not exists extensions;"
-- btree_gist pozwala łączyć "=" z nakładaniem zakresów w jednym indeksie GiST.

-- nad "constraint reservations_no_overlap"
  -- Zakres [) pozwala na stykające się terminy (10-11 i 11-12).

-- nad pierwszym "alter table"
-- RLS bez polityk blokuje publiczne API Supabase. Backend łączy się jako właściciel tabel.