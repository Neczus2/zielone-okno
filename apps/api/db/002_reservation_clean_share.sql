alter table public.reservations
  add column if not exists clean_percentage numeric(4,1);
