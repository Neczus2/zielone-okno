begin;

do $$
declare
  test_user_id uuid;
  test_username text := 'test_' || gen_random_uuid()::text;
  charger_a_id uuid;
  charger_b_id uuid;
  test_start timestamptz := date_trunc('hour', now()) + interval '30 days';
begin
  select id into strict charger_a_id from public.chargers where name = 'A';
  select id into strict charger_b_id from public.chargers where name = 'B';

  insert into public.users (username, password_hash)
  values (test_username, 'test')
  returning id into test_user_id;

  insert into public.reservations (charger_id, user_id, starts_at, ends_at)
  values
    (charger_a_id, test_user_id, test_start, test_start + interval '1 hour'),
    (charger_a_id, test_user_id, test_start + interval '1 hour', test_start + interval '2 hours'),
    (charger_b_id, test_user_id, test_start, test_start + interval '1 hour');

  begin
    insert into public.reservations (charger_id, user_id, starts_at, ends_at)
    values (charger_a_id, test_user_id, test_start + interval '30 minutes', test_start + interval '90 minutes');
    raise exception 'Test niezaliczony: baza dopuściła nakładającą się rezerwację na A.';
  exception when exclusion_violation then
    null;
  end;

  begin
    insert into public.reservations (charger_id, user_id, starts_at, ends_at)
    values (charger_a_id, test_user_id, test_start + interval '3 hours', test_start + interval '4 hours 30 minutes');
    raise exception 'Test niezaliczony: baza dopuściła rezerwację na 90 minut.';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.reservations (charger_id, user_id, starts_at, ends_at)
    values (charger_a_id, test_user_id, test_start + interval '3 hours', test_start + interval '10 hours');
    raise exception 'Test niezaliczony: baza dopuściła rezerwację na 7 godzin.';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.users (username, password_hash)
    values (upper(test_username), 'test');
    raise exception 'Test niezaliczony: baza dopuściła nazwę różniącą się tylko wielkością liter.';
  exception when unique_violation then
    null;
  end;
end;
$$;

rollback;

select 'Testy ograniczeń zaliczone.' as result;
