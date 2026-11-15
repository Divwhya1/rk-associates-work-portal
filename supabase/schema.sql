-- RK ASSOCIATES Work Portal
-- Run this in Supabase SQL Editor after creating the project.
-- Then invite users from Supabase Authentication > Users.
-- Create one profile row for the administrator and employee profile rows.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  role text not null default 'employee' check (role in ('admin','employee')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  assigned_to uuid not null references public.profiles(id),
  assigned_by uuid not null references public.profiles(id),
  due_date date,
  priority text not null default 'Medium' check (priority in ('High','Medium','Low')),
  status text not null default 'Not Started'
    check (status in ('Not Started','In Progress','Under Review','Completed','Blocked')),
  progress integer not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  update_text text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active = true); $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.active = true); $$;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_updates enable row level security;

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "admin manages profiles" on public.profiles;
create policy "admin manages profiles" on public.profiles
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "active users read assigned tasks" on public.tasks;
create policy "active users read assigned tasks" on public.tasks
for select to authenticated using (
  public.is_active_user() and (public.is_admin() or assigned_to = auth.uid())
);

drop policy if exists "admin creates tasks" on public.tasks;
create policy "admin creates tasks" on public.tasks
for insert to authenticated with check (public.is_admin() and assigned_by = auth.uid());

drop policy if exists "admin updates tasks" on public.tasks;
create policy "admin updates tasks" on public.tasks
for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Employee updates are limited to their own task rows. For production, route
-- employee changes through a validated RPC so only status/progress can change.
drop policy if exists "employees update own tasks" on public.tasks;
create policy "employees update own tasks" on public.tasks
for update to authenticated using (assigned_to = auth.uid() and public.is_active_user())
with check (assigned_to = auth.uid() and public.is_active_user());

drop policy if exists "users read task updates" on public.task_updates;
create policy "users read task updates" on public.task_updates
for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.tasks t where t.id = task_id and t.assigned_to = auth.uid()
  )
);

drop policy if exists "users add updates to accessible tasks" on public.task_updates;
create policy "users add updates to accessible tasks" on public.task_updates
for insert to authenticated with check (
  user_id = auth.uid() and (
    public.is_admin() or exists (
      select 1 from public.tasks t where t.id = task_id and t.assigned_to = auth.uid()
    )
  )
);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at before update on public.tasks
for each row execute function public.touch_updated_at();

-- IMPORTANT:
-- 1) Disable public sign-ups in Supabase Auth settings.
-- 2) Invite employees individually from the Supabase dashboard.
-- 3) Insert profile rows using each invited user's auth UUID.
-- 4) Set exactly one profile role to 'admin'. Do not expose the service-role key.
-- 5) Configure email provider / SMTP and URL allow-list before launch.
