-- Gongyizhan Supabase Schema & RLS Policies
-- Run in Supabase SQL Editor on a fresh or existing project (idempotent).

create table if not exists public.site_meta (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.sites (
  id text primary key,
  name text not null,
  subtitle text not null default '',
  status text not null default 'active' check (status in ('active', 'paused')),
  category text not null default 'api' check (category in ('api', 'image')),
  has_checkin boolean not null default false,
  checkin_score integer not null default 0 check (checkin_score >= 0),
  checkin_highlight text not null default '无',
  concurrency_value integer check (concurrency_value is null or concurrency_value >= 0),
  signup_bonus text not null default '未标明',
  daily_checkin text not null default '无',
  invite_reward text not null default '未标明',
  concurrency text not null default '未标明',
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sites_sort_order_idx on public.sites (sort_order asc, created_at asc);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_sites_updated_at on public.sites;
create trigger trg_sites_updated_at
  before update on public.sites
  for each row execute function public.set_updated_at();

drop trigger if exists trg_site_meta_updated_at on public.site_meta;
create trigger trg_site_meta_updated_at
  before update on public.site_meta
  for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

create or replace function public.reorder_sites(ordered_ids text[])
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  idx integer;
  sid text;
begin
  if not public.is_admin() then
    raise exception 'admin permission required' using errcode = '42501';
  end if;

  if ordered_ids is null or array_length(ordered_ids, 1) is null then
    return;
  end if;

  for idx in 1..array_length(ordered_ids, 1) loop
    sid := ordered_ids[idx];
    update public.sites
    set sort_order = idx * 10
    where id = sid;
  end loop;
end;
$$;

-- Enable Row Level Security
alter table public.sites enable row level security;
alter table public.site_meta enable row level security;
alter table public.admin_users enable row level security;

-- Public read access for catalog
drop policy if exists "sites_public_select" on public.sites;
create policy "sites_public_select"
  on public.sites
  for select
  to anon, authenticated
  using (true);

drop policy if exists "sites_admin_insert" on public.sites;
create policy "sites_admin_insert"
  on public.sites
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "sites_admin_update" on public.sites;
create policy "sites_admin_update"
  on public.sites
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "sites_admin_delete" on public.sites;
create policy "sites_admin_delete"
  on public.sites
  for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "site_meta_public_select" on public.site_meta;
create policy "site_meta_public_select"
  on public.site_meta
  for select
  to anon, authenticated
  using (true);

drop policy if exists "site_meta_admin_insert" on public.site_meta;
create policy "site_meta_admin_insert"
  on public.site_meta
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "site_meta_admin_update" on public.site_meta;
create policy "site_meta_admin_update"
  on public.site_meta
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "site_meta_admin_delete" on public.site_meta;
create policy "site_meta_admin_delete"
  on public.site_meta
  for delete
  to authenticated
  using (public.is_admin());

-- Logged-in users can check only their own admin row; writes require SQL Editor / service_role
drop policy if exists "admin_users_self_select" on public.admin_users;
create policy "admin_users_self_select"
  on public.admin_users
  for select
  to authenticated
  using (user_id = auth.uid());

grant usage on schema public to anon, authenticated;
grant select on public.sites, public.site_meta to anon, authenticated;
grant insert, update, delete on public.sites, public.site_meta to authenticated;
grant select on public.admin_users to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.reorder_sites(text[]) to authenticated;