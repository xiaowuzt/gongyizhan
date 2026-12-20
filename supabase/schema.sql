-- Gongyizhan Supabase Schema: 4-Tier Admin RBAC + User Submissions
-- Levels:
--   anon (0) | user (1)
--   L1 inspector (10)    : inspect/edit site status & text info (NO editing invite links, NO reviewing, NO adding/deleting)
--   L2 reviewer (20)     : L1 + review user submissions; new sites require L3/L4 approval
--   L3 senior_admin (30) : L2 + edit invite links, reorder sites, update verified date, review L1/L2 submissions, manage L1/L2 roles; new sites require L4 approval; NO deleting sites
--   L4 super_admin (100) : full permissions (direct add, delete sites, bulk import, review all, manage all roles)

create extension if not exists pgcrypto;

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

alter table public.sites
  add column if not exists models jsonb not null default '[]'::jsonb,
  add column if not exists tags jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'sites_models_array_check' and conrelid = 'public.sites'::regclass
  ) then
    alter table public.sites add constraint sites_models_array_check check (jsonb_typeof(models) = 'array');
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'sites_tags_array_check' and conrelid = 'public.sites'::regclass
  ) then
    alter table public.sites add constraint sites_tags_array_check check (jsonb_typeof(tags) = 'array');
  end if;
end $$;
create index if not exists sites_sort_order_idx on public.sites (sort_order asc, created_at asc);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'reviewer',
  created_at timestamptz not null default now()
);

alter table public.admin_users
  add column if not exists role text not null default 'reviewer';

-- Migrate legacy 'admin' role to 'reviewer' and enforce 4-tier constraint
alter table public.admin_users drop constraint if exists admin_users_role_check;
update public.admin_users set role = 'reviewer' where role = 'admin';
alter table public.admin_users alter column role set default 'reviewer';
alter table public.admin_users
  add constraint admin_users_role_check
  check (role in ('inspector', 'reviewer', 'senior_admin', 'super_admin'));

create table if not exists public.site_submissions (
  id uuid primary key default gen_random_uuid(),
  site_id text not null,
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
  submitter_note text not null default '',
  submitted_by uuid not null references auth.users (id) on delete cascade,
  submitted_by_email text not null default '',
  submitted_by_role text not null default 'user',
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  review_note text not null default '',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_by_email text not null default '',
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migrate legacy submitted_by_role constraint & data
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.site_submissions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%submitted_by_role%'
  loop
    execute format('alter table public.site_submissions drop constraint %I', c.conname);
  end loop;
end $$;

update public.site_submissions set submitted_by_role = 'reviewer' where submitted_by_role = 'admin';
alter table public.site_submissions
  add constraint site_submissions_submitted_by_role_check
  check (submitted_by_role in ('user', 'inspector', 'reviewer', 'senior_admin', 'super_admin'));

alter table public.site_submissions
  add column if not exists models jsonb not null default '[]'::jsonb,
  add column if not exists tags jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'site_submissions_models_array_check' and conrelid = 'public.site_submissions'::regclass
  ) then
    alter table public.site_submissions add constraint site_submissions_models_array_check check (jsonb_typeof(models) = 'array');
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'site_submissions_tags_array_check' and conrelid = 'public.site_submissions'::regclass
  ) then
    alter table public.site_submissions add constraint site_submissions_tags_array_check check (jsonb_typeof(tags) = 'array');
  end if;
end $$;
create index if not exists site_submissions_status_idx on public.site_submissions (review_status, created_at desc);
create index if not exists site_submissions_submitter_idx on public.site_submissions (submitted_by, created_at desc);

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

drop trigger if exists trg_site_submissions_updated_at on public.site_submissions;
create trigger trg_site_submissions_updated_at
  before update on public.site_submissions
  for each row execute function public.set_updated_at();

-- Role level & helper functions
create or replace function public.role_level(p_role text)
returns integer
language sql
immutable
as $$
  select case p_role
    when 'super_admin' then 100
    when 'senior_admin' then 30
    when 'reviewer' then 20
    when 'inspector' then 10
    when 'user' then 1
    else 0
  end;
$$;

create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then 'anon'
    else coalesce(
      (select role from public.admin_users where user_id = auth.uid()),
      'user'
    )
  end;
$$;

create or replace function public.get_my_role_level()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.role_level(public.get_my_role());
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_my_role_level() >= 10;
$$;

create or replace function public.is_reviewer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_my_role_level() >= 20;
$$;

create or replace function public.is_senior_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_my_role_level() >= 30;
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_my_role_level() >= 100;
$$;

-- Guard sensitive fields on public.sites update: L1/L2 cannot tamper with invite links or sort_order
create or replace function public.guard_site_update_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_level integer;
begin
  if auth.uid() is null then
    return new;
  end if;

  caller_level := public.get_my_role_level();
  if caller_level < 30 then
    if new.links is distinct from old.links then
      raise exception '权限不足：仅 L3 高级管理员及以上可修改站点邀请链接' using errcode = '42501';
    end if;
    if new.sort_order is distinct from old.sort_order then
      raise exception '权限不足：仅 L3 高级管理员及以上可调整站点排序' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_site_update_fields on public.sites;
create trigger trg_guard_site_update_fields
  before update on public.sites
  for each row execute function public.guard_site_update_fields();

-- Deduplication helpers (ID, normalized name, canonical invite link host / channel path)
create or replace function public.normalize_site_name(p_name text)
returns text
language sql
immutable
as $$
  select lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', '', 'g'));
$$;

create or replace function public.extract_link_key(raw_url text)
returns text
language plpgsql
immutable
as $$
declare
  cleaned text := trim(coalesce(raw_url, ''));
  without_proto text;
  without_qf text;
  slash_pos integer;
  host_part text;
  path_part text;
begin
  if cleaned = '' then
    return '';
  end if;

  without_proto := regexp_replace(cleaned, '^https?://', '', 'i');
  without_qf := split_part(split_part(without_proto, '#', 1), '?', 1);
  slash_pos := strpos(without_qf, '/');

  if slash_pos > 0 then
    host_part := lower(substring(without_qf from 1 for slash_pos - 1));
    path_part := regexp_replace(substring(without_qf from slash_pos), '/+$', '');
  else
    host_part := lower(without_qf);
    path_part := '';
  end if;

  host_part := regexp_replace(host_part, '^www\.', '');
  if host_part = '' then
    return '';
  end if;

  if host_part in ('t.me', 'telegram.me', 'discord.gg', 'discord.com', 'github.com', 'linux.do', 'qm.qq.com', 'jq.qq.com') then
    if path_part = '' then
      return host_part;
    end if;
    if host_part in ('t.me', 'telegram.me') and left(path_part, 2) = '/+' then
      return host_part || path_part;
    end if;
    return host_part || lower(path_part);
  end if;

  return host_part;
end;
$$;

create or replace function public.extract_link_keys(p_links jsonb)
returns text[]
language sql
immutable
as $$
  select coalesce(
    array(
      select distinct key_val
      from (
        select public.extract_link_key(elem->>'url') as key_val
        from jsonb_array_elements(
          case when p_links is not null and jsonb_typeof(p_links) = 'array' then p_links else '[]'::jsonb end
        ) as elem
      ) t
      where key_val <> ''
    ),
    array[]::text[]
  );
$$;

create or replace function public.check_site_duplicate(
  p_site_id text,
  p_name text,
  p_links jsonb,
  p_ignore_submission_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  norm_id text := lower(trim(coalesce(p_site_id, '')));
  norm_name text := public.normalize_site_name(p_name);
  req_keys text[] := public.extract_link_keys(p_links);
  rec record;
  shared_key text;
begin
  -- 1. Check already-published sites
  if norm_id <> '' then
    select id, name into rec from public.sites where id = norm_id limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'site',
        'reason', 'id',
        'matched_id', rec.id,
        'matched_name', rec.name,
        'matched_key', norm_id
      );
    end if;
  end if;

  if norm_name <> '' then
    select id, name into rec
    from public.sites
    where public.normalize_site_name(name) = norm_name
    limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'site',
        'reason', 'name',
        'matched_id', rec.id,
        'matched_name', rec.name,
        'matched_key', rec.name
      );
    end if;
  end if;

  if coalesce(array_length(req_keys, 1), 0) > 0 then
    select s.id, s.name, k as shared_k into rec
    from public.sites s,
         unnest(public.extract_link_keys(s.links)) as k
    where k = any(req_keys)
    limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'site',
        'reason', 'link',
        'matched_id', rec.id,
        'matched_name', rec.name,
        'matched_key', rec.shared_k
      );
    end if;
  end if;

  -- 2. Check pending submissions
  if norm_id <> '' then
    select id, site_id, name into rec
    from public.site_submissions
    where review_status = 'pending'
      and (p_ignore_submission_id is null or id <> p_ignore_submission_id)
      and site_id = norm_id
    limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'pending_submission',
        'reason', 'id',
        'matched_id', rec.site_id,
        'matched_name', rec.name,
        'matched_key', norm_id
      );
    end if;
  end if;

  if norm_name <> '' then
    select id, site_id, name into rec
    from public.site_submissions
    where review_status = 'pending'
      and (p_ignore_submission_id is null or id <> p_ignore_submission_id)
      and public.normalize_site_name(name) = norm_name
    limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'pending_submission',
        'reason', 'name',
        'matched_id', rec.site_id,
        'matched_name', rec.name,
        'matched_key', rec.name
      );
    end if;
  end if;

  if coalesce(array_length(req_keys, 1), 0) > 0 then
    select s.site_id, s.name, k as shared_k into rec
    from public.site_submissions s,
         unnest(public.extract_link_keys(s.links)) as k
    where s.review_status = 'pending'
      and (p_ignore_submission_id is null or s.id <> p_ignore_submission_id)
      and k = any(req_keys)
    limit 1;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'source', 'pending_submission',
        'reason', 'link',
        'matched_id', rec.site_id,
        'matched_name', rec.name,
        'matched_key', rec.shared_k
      );
    end if;
  end if;

  return jsonb_build_object('duplicate', false);
end;
$$;

-- Server-side trigger: enforce authoritative submitter identity/role, pending state, and deduplication
create or replace function public.prepare_site_submission()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller_uid uuid := auth.uid();
  caller_email text;
  caller_role text;
  dup jsonb;
  dup_source_label text;
  dup_reason_label text;
begin
  if caller_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if new.site_id is null or lower(trim(new.site_id)) !~ '^[a-z0-9][a-z0-9_-]{0,63}$' then
    raise exception 'invalid site_id format' using errcode = '22023';
  end if;

  if new.name is null or trim(new.name) = '' then
    raise exception 'site name is required' using errcode = '22023';
  end if;

  if new.links is null or jsonb_typeof(new.links) <> 'array' or jsonb_array_length(new.links) = 0 then
    raise exception 'at least one invite link is required' using errcode = '22023';
  end if;

  new.site_id := lower(trim(new.site_id));
  new.name := trim(new.name);

  dup := public.check_site_duplicate(new.site_id, new.name, new.links, null);
  if coalesce((dup->>'duplicate')::boolean, false) then
    dup_source_label := case when dup->>'source' = 'site' then '已收录站点' else '待审核投稿' end;
    dup_reason_label := case dup->>'reason'
      when 'id' then '站点 ID 重复（' || coalesce(dup->>'matched_key', '') || '）'
      when 'name' then '站点名称重复（' || coalesce(dup->>'matched_name', '') || '）'
      else '链接地址重复（' || coalesce(dup->>'matched_key', '') || '）'
    end;
    raise exception '重复投稿：与%「%」冲突，%', dup_source_label, coalesce(dup->>'matched_name', ''), dup_reason_label
      using errcode = '23505';
  end if;

  select email into caller_email from auth.users where id = caller_uid;
  caller_role := public.get_my_role();

  new.submitted_by := caller_uid;
  new.submitted_by_email := coalesce(caller_email, '');
  new.submitted_by_role := case
    when caller_role in ('inspector', 'reviewer', 'senior_admin', 'super_admin') then caller_role
    else 'user'
  end;
  new.review_status := 'pending';
  new.review_note := '';
  new.reviewed_by := null;
  new.reviewed_by_email := '';
  new.reviewed_at := null;

  return new;
end;
$$;

drop trigger if exists trg_prepare_site_submission on public.site_submissions;
create trigger trg_prepare_site_submission
  before insert on public.site_submissions
  for each row execute function public.prepare_site_submission();

-- L3+ (senior_admin / super_admin): reorder published sites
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
  if not public.is_senior_admin() then
    raise exception '权限不足：仅 L3 高级管理员及以上可调整排序' using errcode = '42501';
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

-- Atomic tiered review RPC:
--   user submission           -> requires L2 reviewer+ (level >= 20)
--   inspector/reviewer sub    -> requires L3 senior_admin+ (level >= 30)
--   senior_admin/super sub    -> requires L4 super_admin (level >= 100)
create or replace function public.review_submission(
  p_submission_id uuid,
  p_decision text,
  p_review_note text default '',
  p_site_id_override text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller_uid uuid := auth.uid();
  caller_role text;
  caller_level integer;
  caller_email text;
  sub public.site_submissions%rowtype;
  required_level integer;
  final_site_id text;
  next_sort integer;
begin
  if caller_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  caller_role := public.get_my_role();
  caller_level := public.role_level(caller_role);
  if caller_level < 20 then
    raise exception '权限不足：仅 L2 审核员及以上可审核投稿' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'invalid review decision' using errcode = '22023';
  end if;

  select * into sub
  from public.site_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception '投稿记录不存在' using errcode = 'P0002';
  end if;

  if sub.review_status <> 'pending' then
    raise exception '该投稿已被审核处理，请刷新列表' using errcode = '22023';
  end if;

  required_level := case sub.submitted_by_role
    when 'user' then 20
    when 'inspector' then 30
    when 'reviewer' then 30
    else 100
  end;

  if caller_level < required_level then
    if required_level >= 100 then
      raise exception '权限不足：高级管理员提交的公益站必须由 L4 超级管理员审核' using errcode = '42501';
    else
      raise exception '权限不足：管理员提交的公益站需由 L3 高级管理员或 L4 超级管理员审核' using errcode = '42501';
    end if;
  end if;

  if sub.submitted_by = caller_uid and caller_level < 100 then
    raise exception '不能审核自己提交的公益站' using errcode = '42501';
  end if;

  select email into caller_email from auth.users where id = caller_uid;

  if p_decision = 'approved' then
    final_site_id := coalesce(nullif(lower(trim(p_site_id_override)), ''), sub.site_id);
    if final_site_id !~ '^[a-z0-9][a-z0-9_-]{0,63}$' then
      raise exception '站点 ID 格式无效（仅支持小写字母、数字、连字符和下划线）' using errcode = '22023';
    end if;

    if exists (select 1 from public.sites where id = final_site_id) then
      raise exception '站点 ID "%" 已存在，请修改站点 ID 后再通过', final_site_id using errcode = '23505';
    end if;

    if exists (
      select 1 from public.sites
      where public.normalize_site_name(name) = public.normalize_site_name(sub.name)
    ) then
      raise exception '已存在同名站点「%」，请核对后拒绝重复投稿', sub.name using errcode = '23505';
    end if;

    if exists (
      select 1
      from public.sites s,
           unnest(public.extract_link_keys(s.links)) as k
      where k = any(public.extract_link_keys(sub.links))
    ) then
      raise exception '该投稿的邀请链接域名/频道已存在于已上架站点中，请核对是否重复' using errcode = '23505';
    end if;

    select coalesce(max(sort_order), 0) + 10 into next_sort from public.sites;

    insert into public.sites (
      id, name, subtitle, status, category, has_checkin, checkin_score,
      checkin_highlight, concurrency_value, signup_bonus, daily_checkin,
      invite_reward, concurrency, links, models, tags, sort_order
    ) values (
      final_site_id, sub.name, sub.subtitle, sub.status, sub.category,
      sub.has_checkin, sub.checkin_score, sub.checkin_highlight,
      sub.concurrency_value, sub.signup_bonus, sub.daily_checkin,
      sub.invite_reward, sub.concurrency, sub.links,
      coalesce(sub.models, '[]'::jsonb), coalesce(sub.tags, '[]'::jsonb), next_sort
    );

    update public.site_submissions
    set
      site_id = final_site_id,
      review_status = 'approved',
      review_note = coalesce(trim(p_review_note), ''),
      reviewed_by = caller_uid,
      reviewed_by_email = coalesce(caller_email, ''),
      reviewed_at = now()
    where id = p_submission_id;

    return jsonb_build_object(
      'id', p_submission_id,
      'site_id', final_site_id,
      'review_status', 'approved'
    );
  else
    update public.site_submissions
    set
      review_status = 'rejected',
      review_note = coalesce(trim(p_review_note), ''),
      reviewed_by = caller_uid,
      reviewed_by_email = coalesce(caller_email, ''),
      reviewed_at = now()
    where id = p_submission_id;

    return jsonb_build_object(
      'id', p_submission_id,
      'site_id', sub.site_id,
      'review_status', 'rejected'
    );
  end if;
end;
$$;

-- Role management RPCs (L3 manages L1/L2; L4 manages all L1..L4)
create or replace function public.list_admin_users()
returns table (
  user_id uuid,
  email text,
  role text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_senior_admin() then
    raise exception '权限不足：仅 L3 高级管理员及以上可查看管理员列表' using errcode = '42501';
  end if;

  return query
  select
    a.user_id,
    coalesce(nullif(a.email, ''), u.email, '') as email,
    a.role,
    a.created_at
  from public.admin_users a
  left join auth.users u on u.id = a.user_id
  order by public.role_level(a.role) desc, a.created_at asc;
end;
$$;

create or replace function public.set_admin_role_by_email(
  target_email text,
  target_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller_uid uuid := auth.uid();
  caller_level integer := public.get_my_role_level();
  target_level integer;
  normalized_email text := lower(trim(coalesce(target_email, '')));
  target_uid uuid;
  actual_email text;
  existing_role text;
  existing_level integer;
  super_count integer;
begin
  if caller_level < 30 then
    raise exception '权限不足：仅 L3 高级管理员及以上可管理管理员角色' using errcode = '42501';
  end if;

  if target_role not in ('inspector', 'reviewer', 'senior_admin', 'super_admin') then
    raise exception '无效的角色类型' using errcode = '22023';
  end if;

  target_level := public.role_level(target_role);
  if caller_level < 100 and target_level >= caller_level then
    raise exception '权限不足：L3 高级管理员仅可任命 L1 巡检员或 L2 审核员' using errcode = '42501';
  end if;

  if normalized_email = '' then
    raise exception '请输入邮箱地址' using errcode = '22023';
  end if;

  select id, email into target_uid, actual_email
  from auth.users
  where lower(email) = normalized_email
  limit 1;

  if target_uid is null then
    raise exception '未找到该注册邮箱，请先让对方注册账号' using errcode = 'P0002';
  end if;

  select role into existing_role from public.admin_users where user_id = target_uid;
  existing_level := public.role_level(coalesce(existing_role, 'user'));

  if caller_level < 100 and existing_level >= caller_level then
    raise exception '权限不足：不能修改同级或更高级管理员的角色' using errcode = '42501';
  end if;

  if existing_role = 'super_admin' and target_role <> 'super_admin' then
    select count(*) into super_count from public.admin_users where role = 'super_admin';
    if super_count <= 1 then
      raise exception '系统至少需要保留一位 L4 超级管理员' using errcode = '22023';
    end if;
  end if;

  insert into public.admin_users (user_id, email, role)
  values (target_uid, actual_email, target_role)
  on conflict (user_id) do update
    set email = excluded.email,
        role = excluded.role;

  return jsonb_build_object(
    'user_id', target_uid,
    'email', actual_email,
    'role', target_role
  );
end;
$$;

create or replace function public.remove_admin_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_level integer := public.get_my_role_level();
  existing_role text;
  existing_level integer;
  super_count integer;
begin
  if caller_level < 30 then
    raise exception '权限不足：仅 L3 高级管理员及以上可移除管理员' using errcode = '42501';
  end if;

  select role into existing_role from public.admin_users where user_id = target_user_id;
  if existing_role is null then
    return;
  end if;

  existing_level := public.role_level(existing_role);
  if caller_level < 100 and existing_level >= caller_level then
    raise exception '权限不足：不能移除同级或更高级管理员' using errcode = '42501';
  end if;

  if existing_role = 'super_admin' then
    select count(*) into super_count from public.admin_users where role = 'super_admin';
    if super_count <= 1 then
      raise exception '系统至少需要保留一位 L4 超级管理员' using errcode = '22023';
    end if;
  end if;

  delete from public.admin_users where user_id = target_user_id;
end;
$$;

-- Enable Row Level Security on all tables
alter table public.sites enable row level security;
alter table public.site_meta enable row level security;
alter table public.admin_users enable row level security;
alter table public.site_submissions enable row level security;

-- public.sites policies
drop policy if exists "sites_public_select" on public.sites;
create policy "sites_public_select"
  on public.sites
  for select
  to anon, authenticated
  using (true);

-- Only L4 super_admin can directly insert into public.sites (L1/L2/L3 go through submission review)
drop policy if exists "sites_admin_insert" on public.sites;
create policy "sites_admin_insert"
  on public.sites
  for insert
  to authenticated
  with check (public.is_super_admin());

-- L1..L4 can update existing sites (links & sort_order guarded for L1/L2 by trigger)
drop policy if exists "sites_admin_update" on public.sites;
create policy "sites_admin_update"
  on public.sites
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Strictly L4 super_admin only can delete sites
drop policy if exists "sites_admin_delete" on public.sites;
create policy "sites_admin_delete"
  on public.sites
  for delete
  to authenticated
  using (public.is_super_admin());

-- public.site_meta policies (L3+ writes)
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
  with check (public.is_senior_admin());

drop policy if exists "site_meta_admin_update" on public.site_meta;
create policy "site_meta_admin_update"
  on public.site_meta
  for update
  to authenticated
  using (public.is_senior_admin())
  with check (public.is_senior_admin());

drop policy if exists "site_meta_admin_delete" on public.site_meta;
create policy "site_meta_admin_delete"
  on public.site_meta
  for delete
  to authenticated
  using (public.is_super_admin());

-- public.admin_users policies
drop policy if exists "admin_users_self_select" on public.admin_users;
create policy "admin_users_self_select"
  on public.admin_users
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_senior_admin());

-- public.site_submissions policies
drop policy if exists "submissions_select" on public.site_submissions;
create policy "submissions_select"
  on public.site_submissions
  for select
  to authenticated
  using (submitted_by = auth.uid() or public.is_reviewer());

drop policy if exists "submissions_insert" on public.site_submissions;
create policy "submissions_insert"
  on public.site_submissions
  for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "submissions_delete" on public.site_submissions;
create policy "submissions_delete"
  on public.site_submissions
  for delete
  to authenticated
  using ((submitted_by = auth.uid() and review_status = 'pending') or public.is_super_admin());

-- Grants
grant usage on schema public to anon, authenticated;
grant select on public.sites, public.site_meta to anon, authenticated;
grant insert, update, delete on public.sites, public.site_meta to authenticated;
grant select on public.admin_users to authenticated;
grant select, insert, delete on public.site_submissions to authenticated;

grant execute on function public.role_level(text) to anon, authenticated;
grant execute on function public.get_my_role() to anon, authenticated;
grant execute on function public.get_my_role_level() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_reviewer() to anon, authenticated;
grant execute on function public.is_senior_admin() to anon, authenticated;
grant execute on function public.is_super_admin() to anon, authenticated;
grant execute on function public.reorder_sites(text[]) to authenticated;
grant execute on function public.review_submission(uuid, text, text, text) to authenticated;
grant execute on function public.list_admin_users() to authenticated;
grant execute on function public.set_admin_role_by_email(text, text) to authenticated;
grant execute on function public.remove_admin_user(uuid) to authenticated;
grant execute on function public.normalize_site_name(text) to anon, authenticated;
grant execute on function public.extract_link_key(text) to anon, authenticated;
grant execute on function public.extract_link_keys(jsonb) to anon, authenticated;
grant execute on function public.check_site_duplicate(text, text, jsonb, uuid) to authenticated;
-- Daily unique visitor counter (Beijing date Asia/Shanghai, deduplicated per visitor_hash per day)
create table if not exists public.daily_visitors (
  visit_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  visitor_hash text not null,
  created_at timestamptz not null default now(),
  primary key (visit_date, visitor_hash)
);

create index if not exists daily_visitors_date_idx on public.daily_visitors (visit_date);

alter table public.daily_visitors enable row level security;

create or replace function public.get_daily_visit_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  today_bj date := (now() at time zone 'Asia/Shanghai')::date;
  today_cnt integer;
begin
  select count(*)::integer into today_cnt
  from public.daily_visitors
  where visit_date = today_bj;

  return jsonb_build_object(
    'date', to_char(today_bj, 'YYYY-MM-DD'),
    'today_visitors', coalesce(today_cnt, 0)
  );
end;
$$;

create or replace function public.record_daily_visit(p_visitor_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned_hash text := trim(coalesce(p_visitor_hash, ''));
  today_bj date := (now() at time zone 'Asia/Shanghai')::date;
  today_cnt integer;
begin
  if cleaned_hash !~ '^[a-zA-Z0-9_-]{16,128}$' then
    raise exception 'invalid visitor identifier' using errcode = '22023';
  end if;

  insert into public.daily_visitors (visit_date, visitor_hash)
  values (today_bj, cleaned_hash)
  on conflict (visit_date, visitor_hash) do nothing;

  select count(*)::integer into today_cnt
  from public.daily_visitors
  where visit_date = today_bj;

  return jsonb_build_object(
    'date', to_char(today_bj, 'YYYY-MM-DD'),
    'today_visitors', coalesce(today_cnt, 0)
  );
end;
$$;

grant execute on function public.get_daily_visit_stats() to anon, authenticated;
grant execute on function public.record_daily_visit(text) to anon, authenticated;