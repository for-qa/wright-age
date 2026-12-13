-- Playwright Learning Path (WRIGHT-AGE) cloud sync schema (idempotent)
-- Paste into Supabase -> SQL Editor -> Run
-- Covers: profiles, user_state (progress, quiz_answers, mastery, prefs),
--         RLS policies, configurable seat cap, delete_my_account RPC,
--         write throttle, Realtime updates, and registration_seat_info.

-- ── Tables ──────────────────────────────────────────────────────────
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

comment on table public.profiles is 'Registered Playwright Learning Path learners; count(*) capped via app_config.max_users';

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schema_version int not null default 1,
  progress jsonb not null default '{"completedTopics":{},"touchedTopics":{}}'::jsonb,
  quiz_answers jsonb not null default '{}'::jsonb,
  mastery jsonb not null default '{"records":{},"completedCodeDrills":[]}'::jsonb,
  prefs jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state
  add column if not exists quiz_answers jsonb not null default '{}'::jsonb;
alter table public.user_state
  add column if not exists prefs jsonb;

comment on column public.user_state.prefs is
  'Synced UI preferences (e.g. theme). Never store API keys or secrets.';

create index if not exists user_state_updated_at_idx on public.user_state (updated_at desc);

create table if not exists public.app_config (
  key text primary key,
  value text not null
);

insert into public.app_config (key, value)
values ('max_users', '50')
on conflict (key) do nothing;

-- ── Helpers & RPCs ──────────────────────────────────────────────────
create or replace function public.touch_user_state_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_state_touch on public.user_state;
create trigger user_state_touch
  before update on public.user_state
  for each row execute function public.touch_user_state_updated_at();

create or replace function public.max_users()
returns int
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (select nullif(trim(value), '')::int from public.app_config where key = 'max_users'),
    50
  );
$$;

create or replace function public.registration_open()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select (select count(*) from public.profiles) < public.max_users();
$$;

grant execute on function public.registration_open() to anon, authenticated;

create or replace function public.registration_seat_info()
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'used', (select count(*)::int from public.profiles),
    'cap', public.max_users(),
    'open', (select count(*) from public.profiles) < public.max_users()
  );
$$;

grant execute on function public.registration_seat_info() to anon, authenticated;

create or replace function public.enforce_user_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.profiles) >= public.max_users() then
    raise exception 'WRIGHT_WAITLIST_FULL' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_user_cap on public.profiles;
create trigger profiles_user_cap
  before insert on public.profiles
  for each row execute function public.enforce_user_cap();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  );
  insert into public.user_state (user_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  delete from public.user_state where user_id = uid;
  delete from public.profiles where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

grant execute on function public.delete_my_account() to authenticated;

create or replace function public.throttle_user_state_writes()
returns trigger
language plpgsql
as $$
begin
  if old.updated_at > now() - interval '500 milliseconds' then
    raise exception 'WRIGHT_WRITE_THROTTLED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists user_state_throttle on public.user_state;
create trigger user_state_throttle
  before update on public.user_state
  for each row execute function public.throttle_user_state_writes();

-- ── Row-Level Security ──────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.user_state enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = user_id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "state_select_own" on public.user_state;
drop policy if exists "state_insert_own" on public.user_state;
drop policy if exists "state_update_own" on public.user_state;
create policy "state_select_own" on public.user_state
  for select using (auth.uid() = user_id);
create policy "state_insert_own" on public.user_state
  for insert with check (auth.uid() = user_id);
create policy "state_update_own" on public.user_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.user_state to authenticated;

-- ── Realtime ────────────────────────────────────────────────────────
alter table public.user_state replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.user_state;
exception
  when duplicate_object then null;
end;
$$;
