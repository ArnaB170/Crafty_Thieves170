-- CityTrace: accounts, roles and administration (Supabase Auth).
--
-- Run once in the Supabase SQL Editor of each project, after supabase/setup.sql.
-- Safe to run again: every statement is idempotent. Does not touch app_state.
--
-- What it sets up:
--   profiles          one row per Supabase Auth user. Every new account is a
--                     citizen; nothing a person sends at sign-up can change that.
--   role_requests     citizens apply to become a verifier or an official;
--                     only an administrator can approve.
--   admin_audit_logs  append-only record of every role or account change.
--   functions         the only ways to change a role, each one logged:
--                       review_role_request       (admin approves/rejects)
--                       admin_update_user_profile (admin changes a person)
--                       operator_assign_role      (setup scripts, server key only)
--
-- Security model: the browser can read and edit only its own profile, and never
-- its role, department, organisation, assigned sectors or account status. Those
-- columns change only inside the functions above (a database trigger blocks
-- every other route, including the server's own key), so every change is
-- logged. The functions can be called only with the server's service-role key.
-- These functions must be owned by postgres (the default in the SQL Editor).

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------
-- Profiles
-- ------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  -- The id CityTrace records use for this person. The demo accounts keep their
  -- historical ids (USR-001 …) so the seeded reports stay theirs; everyone else
  -- uses their Supabase Auth id.
  public_id text unique,
  full_name text not null,
  email text not null,
  role text not null default 'citizen'
    check (role in ('citizen', 'verifier', 'official', 'admin')),
  department text,
  designation text,
  organization text,
  registration_no text,
  assigned_sector_ids text[] not null default '{}',
  sector_id text not null default 'S04',
  initials text not null default 'CT',
  avatar_color text not null default '#15140F',
  account_status text not null default 'active'
    check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_official_needs_department check (role <> 'official' or department is not null)
);

create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_status on public.profiles (account_status);
create unique index if not exists idx_profiles_email_lower on public.profiles (lower(email));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.compute_profile_initials(p_name text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_cleaned text;
  v_parts text[];
begin
  v_cleaned := regexp_replace(coalesce(trim(p_name), ''), '^(engr|dr|mr|mrs|ms)\.?\s+', '', 'i');
  v_parts := regexp_split_to_array(trim(v_cleaned), '\s+');
  if array_length(v_parts, 1) is null or v_parts[1] = '' then
    return 'CT';
  end if;
  if array_length(v_parts, 1) = 1 then
    return upper(substr(v_parts[1], 1, 2));
  end if;
  return upper(substr(v_parts[1], 1, 1) || substr(v_parts[array_length(v_parts, 1)], 1, 1));
end;
$$;

-- Every new Supabase Auth user becomes an active citizen. Only the display name,
-- home sector and ward are taken from what the person typed; role, department
-- and status in the sign-up data are ignored.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_sector text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'CityTrace User'
  );
  v_sector := coalesce(nullif(trim(new.raw_user_meta_data ->> 'sector_id'), ''), 'S04');
  if v_sector !~ '^S[0-9]{2}$' then
    v_sector := 'S04';
  end if;

  insert into public.profiles (id, public_id, full_name, email, role, sector_id, initials, account_status)
  values (
    new.id,
    new.id::text,
    left(v_name, 80),
    lower(coalesce(new.email, '')),
    'citizen',
    v_sector,
    public.compute_profile_initials(v_name),
    'active'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Security-sensitive columns change only inside the logged functions below.
--
-- This trigger deliberately runs as the caller (no SECURITY DEFINER): inside a
-- SECURITY DEFINER function, current_user is the function's owner, so a check
-- like "current_user = 'postgres'" would always pass and block nothing. Here
-- current_user is the role really making the change:
--   authenticated / anon  the browser            -> blocked
--   service_role          the app's server key   -> blocked (so a server bug
--                         cannot change a role without an audit entry)
--   postgres              the logged functions below (they run as their
--                         owner) and the SQL Editor  -> allowed
create or replace function public.protect_profile_security_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.public_id is distinct from old.public_id
     or new.email is distinct from old.email
     or new.role is distinct from old.role
     or new.department is distinct from old.department
     or new.designation is distinct from old.designation
     or new.organization is distinct from old.organization
     or new.registration_no is distinct from old.registration_no
     or new.assigned_sector_ids is distinct from old.assigned_sector_ids
     or new.account_status is distinct from old.account_status
     or new.created_at is distinct from old.created_at then
    raise exception 'Forbidden: role and account fields can only be changed by an administrator.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_security_fields on public.profiles;
create trigger trg_protect_profile_security_fields
  before update on public.profiles
  for each row execute function public.protect_profile_security_fields();

-- Never leave the platform without an active administrator once it has one.
create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
begin
  if old.role = 'admin' and old.account_status = 'active' then
    if tg_op = 'DELETE' or new.role <> 'admin' or new.account_status <> 'active' then
      select count(*) into v_remaining
        from public.profiles
       where role = 'admin' and account_status = 'active' and id <> old.id;
      if v_remaining = 0 then
        raise exception 'Cannot remove, suspend or demote the last active administrator.'
          using errcode = 'P0001';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_last_admin_removal on public.profiles;
create trigger trg_prevent_last_admin_removal
  before update or delete on public.profiles
  for each row execute function public.prevent_last_admin_removal();

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update to authenticated
  using (auth.uid() = id and account_status = 'active')
  with check (auth.uid() = id and account_status = 'active');

-- Accounts that existed before this migration become citizens.
insert into public.profiles (id, public_id, full_name, email, role, sector_id, initials, account_status)
select
  u.id,
  u.id::text,
  left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1), 'CityTrace User'), 80),
  lower(coalesce(u.email, '')),
  'citizen',
  'S04',
  public.compute_profile_initials(coalesce(u.raw_user_meta_data ->> 'full_name', u.email)),
  'active'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ------------------------------------------------------------------
-- Role requests
-- ------------------------------------------------------------------

create table if not exists public.role_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_role text not null check (requested_role in ('verifier', 'official')),
  requested_department text,
  designation text,
  organization text,
  registration_no text,
  justification text not null check (char_length(trim(justification)) between 15 and 1500),
  supporting_doc_path text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  decision_notes text,
  constraint role_requests_official_needs_dept check (
    requested_role <> 'official'
    or (requested_department is not null and char_length(trim(requested_department)) > 0)
  ),
  constraint role_requests_verifier_needs_org check (
    requested_role <> 'verifier'
    or (organization is not null and char_length(trim(organization)) > 0)
  )
);

create unique index if not exists idx_role_requests_one_pending_per_user
  on public.role_requests (user_id) where status = 'pending';
create index if not exists idx_role_requests_status_created
  on public.role_requests (status, created_at desc);

alter table public.role_requests enable row level security;

drop policy if exists role_requests_select_own on public.role_requests;
create policy role_requests_select_own
  on public.role_requests for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists role_requests_insert_own on public.role_requests;
create policy role_requests_insert_own
  on public.role_requests for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and decision_notes is null
  );

drop policy if exists role_requests_withdraw_own on public.role_requests;
create policy role_requests_withdraw_own
  on public.role_requests for update to authenticated
  using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'withdrawn' and reviewed_at is null and reviewed_by is null);

-- Supporting documents: private bucket, read only through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('role-documents', 'role-documents', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------------
-- Audit log (append-only)
-- ------------------------------------------------------------------

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  -- The administrator who acted; empty for setup scripts (see actor_label).
  admin_id uuid references public.profiles(id) on delete restrict,
  actor_label text not null default 'admin',
  action text not null,
  target_type text not null,
  target_id text not null,
  previous_values jsonb,
  new_values jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created on public.admin_audit_logs (created_at desc);
create index if not exists idx_admin_audit_logs_target on public.admin_audit_logs (target_type, target_id);

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'admin_audit_logs is append-only; updates and deletes are not allowed.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_admin_audit_logs_immutable on public.admin_audit_logs;
create trigger trg_admin_audit_logs_immutable
  before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_audit_log_mutation();

-- No policies: only the server (service role) can read or add entries.
alter table public.admin_audit_logs enable row level security;

-- ------------------------------------------------------------------
-- The only ways to change a role
-- ------------------------------------------------------------------

create or replace function public.review_role_request(
  p_request_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_assigned_department text default null,
  p_decision_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.role_requests%rowtype;
  v_applicant public.profiles%rowtype;
  v_dept text;
  v_notes text := trim(coalesce(p_decision_notes, ''));
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;
  if char_length(v_notes) < 5 then
    raise exception 'Decision notes must be at least 5 characters.' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = p_admin_id and role = 'admin' and account_status = 'active';
  if not found then
    raise exception 'Active administrator privileges required.' using errcode = '42501';
  end if;

  select * into v_req from public.role_requests where id = p_request_id for update;
  if not found then
    raise exception 'Role request not found.' using errcode = 'P0002';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Role request has already been processed (status: %).', v_req.status using errcode = 'P0001';
  end if;
  if v_req.user_id = p_admin_id then
    raise exception 'Administrators cannot review their own role request.' using errcode = '42501';
  end if;

  select * into v_applicant from public.profiles where id = v_req.user_id for update;
  if not found then
    raise exception 'Applicant profile not found.' using errcode = 'P0002';
  end if;

  if p_decision = 'approved' and v_req.requested_role = 'official' then
    v_dept := coalesce(nullif(trim(p_assigned_department), ''), nullif(trim(v_req.requested_department), ''));
    if v_dept is null then
      raise exception 'A department is required when approving a Government Official.' using errcode = '22023';
    end if;
  end if;

  update public.role_requests
     set status = p_decision, reviewed_at = now(), reviewed_by = p_admin_id,
         decision_notes = v_notes, requested_department = coalesce(v_dept, requested_department)
   where id = p_request_id;

  if p_decision = 'approved' then
    update public.profiles
       set role = v_req.requested_role,
           department = case when v_req.requested_role = 'official' then v_dept else null end,
           designation = coalesce(nullif(trim(v_req.designation), ''), designation),
           organization = case when v_req.requested_role = 'verifier'
                               then nullif(trim(v_req.organization), '') else organization end,
           registration_no = case when v_req.requested_role = 'verifier'
                                  then nullif(trim(v_req.registration_no), '') else registration_no end,
           assigned_sector_ids = case when v_req.requested_role = 'verifier'
                                      then array[v_applicant.sector_id] else '{}' end
     where id = v_applicant.id;
  end if;

  insert into public.admin_audit_logs (admin_id, action, target_type, target_id, previous_values, new_values, reason)
  values (
    p_admin_id,
    case when p_decision = 'approved' then 'role_request_approved' else 'role_request_rejected' end,
    'role_request',
    p_request_id::text,
    jsonb_build_object('request_status', v_req.status, 'role', v_applicant.role, 'department', v_applicant.department),
    jsonb_build_object(
      'request_status', p_decision,
      'role', case when p_decision = 'approved' then v_req.requested_role else v_applicant.role end,
      'department', case when p_decision = 'approved' then v_dept else v_applicant.department end
    ),
    v_notes
  );

  return jsonb_build_object('request_id', p_request_id, 'user_id', v_applicant.id, 'decision', p_decision);
end;
$$;

create or replace function public.admin_update_user_profile(
  p_target_user_id uuid,
  p_admin_id uuid,
  p_role text default null,
  p_department text default null,
  p_account_status text default null,
  p_assigned_sector_ids text[] default null,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles%rowtype;
  v_role text;
  v_dept text;
  v_status text;
  v_sectors text[];
  v_reason text := trim(coalesce(p_reason, ''));
  v_action text;
begin
  if char_length(v_reason) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = p_admin_id and role = 'admin' and account_status = 'active';
  if not found then
    raise exception 'Active administrator privileges required.' using errcode = '42501';
  end if;
  if p_target_user_id = p_admin_id then
    raise exception 'Administrators cannot change their own role or status.' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_target_user_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;

  v_role := coalesce(nullif(trim(p_role), ''), v_target.role);
  v_status := coalesce(nullif(trim(p_account_status), ''), v_target.account_status);
  if v_role not in ('citizen', 'verifier', 'official', 'admin') then
    raise exception 'Invalid role.' using errcode = '22023';
  end if;
  if v_status not in ('active', 'suspended') then
    raise exception 'Invalid account status.' using errcode = '22023';
  end if;
  -- Nobody becomes an administrator from the dashboard; that needs the operator script.
  if v_role = 'admin' and v_target.role <> 'admin' then
    raise exception 'Administrator accounts can only be created with the operator setup script.' using errcode = '42501';
  end if;

  if v_role = 'official' then
    v_dept := coalesce(nullif(trim(p_department), ''), v_target.department);
    if v_dept is null then
      raise exception 'Government Officials need a department.' using errcode = '22023';
    end if;
  else
    v_dept := null;
  end if;

  if v_role = 'verifier' then
    v_sectors := coalesce(p_assigned_sector_ids, nullif(v_target.assigned_sector_ids, '{}'), array[v_target.sector_id]);
  else
    v_sectors := '{}';
  end if;

  if v_target.role = v_role and v_target.department is not distinct from v_dept
     and v_target.account_status = v_status and v_target.assigned_sector_ids = v_sectors then
    raise exception 'Nothing to change.' using errcode = '22023';
  end if;
  update public.profiles
     set role = v_role, department = v_dept, account_status = v_status, assigned_sector_ids = v_sectors
   where id = v_target.id;

  v_action := case
    when v_target.account_status <> v_status and v_status = 'suspended' then 'user_suspended'
    when v_target.account_status <> v_status and v_status = 'active' then 'user_reactivated'
    else 'user_role_updated'
  end;

  insert into public.admin_audit_logs (admin_id, action, target_type, target_id, previous_values, new_values, reason)
  values (
    p_admin_id, v_action, 'profile', v_target.id::text,
    jsonb_build_object('role', v_target.role, 'department', v_target.department,
                       'account_status', v_target.account_status, 'assigned_sector_ids', v_target.assigned_sector_ids),
    jsonb_build_object('role', v_role, 'department', v_dept, 'account_status', v_status, 'assigned_sector_ids', v_sectors),
    v_reason
  );

  return jsonb_build_object('id', v_target.id, 'role', v_role, 'department', v_dept, 'account_status', v_status);
end;
$$;

-- For the operator setup scripts (demo accounts, first administrator). Callable
-- only with the service-role key, and still logged.
create or replace function public.operator_assign_role(
  p_user_id uuid,
  p_role text,
  p_department text default null,
  p_designation text default null,
  p_organization text default null,
  p_assigned_sector_ids text[] default null,
  p_public_id text default null,
  p_reason text default 'Operator setup'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles%rowtype;
begin
  if p_role not in ('citizen', 'verifier', 'official', 'admin') then
    raise exception 'Invalid role.' using errcode = '22023';
  end if;
  if p_role = 'official' and nullif(trim(coalesce(p_department, '')), '') is null then
    raise exception 'Government Officials need a department.' using errcode = '22023';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User profile not found.' using errcode = 'P0002';
  end if;
  update public.profiles
     set role = p_role,
         department = case when p_role = 'official' then trim(p_department) else null end,
         designation = coalesce(nullif(trim(coalesce(p_designation, '')), ''), designation),
         organization = case when p_role = 'verifier' then nullif(trim(coalesce(p_organization, '')), '') else organization end,
         assigned_sector_ids = case when p_role = 'verifier'
                                    then coalesce(p_assigned_sector_ids, array[sector_id]) else '{}' end,
         public_id = coalesce(nullif(trim(coalesce(p_public_id, '')), ''), public_id),
         account_status = 'active'
   where id = p_user_id;

  insert into public.admin_audit_logs (admin_id, actor_label, action, target_type, target_id, previous_values, new_values, reason)
  values (
    null, 'operator', 'operator_role_assigned', 'profile', p_user_id::text,
    jsonb_build_object('role', v_target.role, 'department', v_target.department),
    jsonb_build_object('role', p_role, 'department', case when p_role = 'official' then trim(p_department) else null end),
    left(coalesce(p_reason, 'Operator setup'), 300)
  );

  return jsonb_build_object('id', p_user_id, 'role', p_role);
end;
$$;

revoke all on function public.review_role_request(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.review_role_request(uuid, uuid, text, text, text) to service_role;

revoke all on function public.admin_update_user_profile(uuid, uuid, text, text, text, text[], text) from public, anon, authenticated;
grant execute on function public.admin_update_user_profile(uuid, uuid, text, text, text, text[], text) to service_role;

revoke all on function public.operator_assign_role(uuid, text, text, text, text, text[], text, text) from public, anon, authenticated;
grant execute on function public.operator_assign_role(uuid, text, text, text, text, text[], text, text) to service_role;

-- Trigger helpers are not meant to be called directly.
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

notify pgrst, 'reload schema';
