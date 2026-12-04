alter table public.reservations
  add column if not exists in_recommended_window boolean,
  add column if not exists comparison_clean_percentage numeric(4,1);
