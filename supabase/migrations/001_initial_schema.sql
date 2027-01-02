-- Cutline: Personal Fitness & Diet Progress Tracker
-- Supabase PostgreSQL Initial Schema + Row Level Security (RLS)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  start_weight_kg numeric(5, 2) not null default 66.0,
  target_weight_kg numeric(5, 2) not null default 61.0,
  daily_kcal_target integer not null default 1650,
  daily_protein_target integer not null default 125,
  daily_carbs_target integer not null default 211,
  daily_fat_target integer not null default 31,
  daily_steps_target integer not null default 10000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- 2. daily_logs
-- ---------------------------------------------------------------------------
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5, 2),
  steps integer not null default 0 check (steps >= 0),
  sleep_hours numeric(4, 2) check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  water_liters numeric(4, 2) not null default 0 check (water_liters >= 0),
  workout_completed boolean not null default false,
  workout_type text check (workout_type is null or workout_type in ('Push', 'Pull', 'Legs', 'Rest')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_daily_logs_user_date on public.daily_logs (user_id, log_date desc);

alter table public.daily_logs enable row level security;

drop policy if exists "Users can view own daily_logs" on public.daily_logs;
create policy "Users can view own daily_logs"
  on public.daily_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own daily_logs" on public.daily_logs;
create policy "Users can insert own daily_logs"
  on public.daily_logs for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own daily_logs" on public.daily_logs;
create policy "Users can update own daily_logs"
  on public.daily_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own daily_logs" on public.daily_logs;
create policy "Users can delete own daily_logs"
  on public.daily_logs for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 3. food_templates (reusable staple meals for one-tap logging)
-- ---------------------------------------------------------------------------
create table if not exists public.food_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  default_quantity text not null,
  calories integer not null check (calories >= 0),
  protein numeric(6, 2) not null default 0 check (protein >= 0),
  carbs numeric(6, 2) not null default 0 check (carbs >= 0),
  fat numeric(6, 2) not null default 0 check (fat >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_food_templates_user on public.food_templates (user_id, is_active, sort_order);

alter table public.food_templates enable row level security;

drop policy if exists "Users can view own food_templates" on public.food_templates;
create policy "Users can view own food_templates"
  on public.food_templates for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own food_templates" on public.food_templates;
create policy "Users can insert own food_templates"
  on public.food_templates for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own food_templates" on public.food_templates;
create policy "Users can update own food_templates"
  on public.food_templates for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own food_templates" on public.food_templates;
create policy "Users can delete own food_templates"
  on public.food_templates for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. meal_entries (daily consumed/planned food checklist)
-- ---------------------------------------------------------------------------
create table if not exists public.meal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  food_template_id uuid references public.food_templates (id) on delete set null,
  name text not null,
  quantity_label text not null,
  calories integer not null check (calories >= 0),
  protein numeric(6, 2) not null default 0 check (protein >= 0),
  carbs numeric(6, 2) not null default 0 check (carbs >= 0),
  fat numeric(6, 2) not null default 0 check (fat >= 0),
  consumed boolean not null default true,
  multiplier numeric(4, 2) not null default 1.0 check (multiplier > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_meal_entries_user_date on public.meal_entries (user_id, log_date);

alter table public.meal_entries enable row level security;

drop policy if exists "Users can view own meal_entries" on public.meal_entries;
create policy "Users can view own meal_entries"
  on public.meal_entries for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own meal_entries" on public.meal_entries;
create policy "Users can insert own meal_entries"
  on public.meal_entries for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own meal_entries" on public.meal_entries;
create policy "Users can update own meal_entries"
  on public.meal_entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own meal_entries" on public.meal_entries;
create policy "Users can delete own meal_entries"
  on public.meal_entries for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 5. workout_sets (6-day PPL progressive overload tracking)
-- ---------------------------------------------------------------------------
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  split_day text not null check (split_day in ('Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B', 'Rest')),
  exercise_id text not null,
  exercise_name text not null,
  set_number integer not null check (set_number > 0),
  weight_kg numeric(6, 2) not null default 0 check (weight_kg >= 0),
  reps integer not null default 0 check (reps >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, log_date, exercise_id, set_number)
);

create index if not exists idx_workout_sets_user_date on public.workout_sets (user_id, log_date desc);

alter table public.workout_sets enable row level security;

drop policy if exists "Users can view own workout_sets" on public.workout_sets;
create policy "Users can view own workout_sets"
  on public.workout_sets for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own workout_sets" on public.workout_sets;
create policy "Users can insert own workout_sets"
  on public.workout_sets for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own workout_sets" on public.workout_sets;
create policy "Users can update own workout_sets"
  on public.workout_sets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workout_sets" on public.workout_sets;
create policy "Users can delete own workout_sets"
  on public.workout_sets for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Helper: updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists set_daily_logs_updated_at on public.daily_logs;
create trigger set_daily_logs_updated_at
  before update on public.daily_logs
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- Helper: auto-seed 10 staple foods for any user
-- ---------------------------------------------------------------------------
create or replace function public.seed_default_food_templates(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.food_templates where user_id = target_user_id
  ) then
    return;
  end if;

  insert into public.food_templates (user_id, name, default_quantity, calories, protein, carbs, fat, is_active, sort_order)
  values
    (target_user_id, 'Cooked Chicken Breast', '200g', 330, 62.0, 0.0, 7.0, true, 1),
    (target_user_id, 'Soya Chunks (dry weight)', '55g', 190, 28.0, 18.0, 0.5, true, 2),
    (target_user_id, 'Bhuna Chana', '60g', 220, 13.0, 35.0, 3.5, true, 3),
    (target_user_id, 'Rolled Oats (dry weight)', '50g', 190, 6.0, 33.0, 3.5, true, 4),
    (target_user_id, 'Amul Taaza Toned Milk', '120ml', 70, 3.6, 6.0, 3.6, true, 5),
    (target_user_id, 'Mixed Seeds', '10g', 55, 2.0, 2.0, 4.5, true, 6),
    (target_user_id, 'Banana, medium', '1 medium', 105, 1.0, 27.0, 0.3, true, 7),
    (target_user_id, 'Cooked White Rice', '240g', 310, 6.0, 68.0, 0.7, true, 8),
    (target_user_id, 'Cooking Oil / Ghee', '1.5 tsp', 70, 0.0, 0.0, 7.5, true, 9),
    (target_user_id, 'Veggies & Vitamin Add-ons', '100g palak, 1 carrot, 1/2 capsicum, cucumber, onion, 1/2 lemon', 110, 3.0, 22.0, 0.0, true, 10);
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: auto-create profile + seed 10 staple foods on user signup
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  perform public.seed_default_food_templates(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Grants & Realtime (required on Supabase projects with restricted defaults)
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.daily_logs to authenticated;
grant select, insert, update, delete on public.food_templates to authenticated;
grant select, insert, update, delete on public.meal_entries to authenticated;
grant execute on function public.seed_default_food_templates(uuid) to authenticated;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['profiles', 'daily_logs', 'food_templates', 'meal_entries'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
exception when undefined_object then
  null;
end $$;

