-- CityTrace: admin console support and a shared rate limiter.
-- Run after 20261212_01_auth_profiles_rbac.sql. Safe to run again.
--
-- 1. role_requests.supporting_info: a short note from the applicant (as in the
--    reference implementation), max 600 characters.
-- 2. A rate limiter shared by every server instance. Limits kept in server
--    memory reset on every new serverless instance, so a determined attacker
--    could guess passwords or two-factor codes far faster than intended. This
--    counter lives in Postgres instead; only the service role can call it.

alter table public.role_requests
  add column if not exists supporting_info text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'role_requests_supporting_info_len'
  ) then
    alter table public.role_requests
      add constraint role_requests_supporting_info_len
      check (supporting_info is null or char_length(supporting_info) <= 600);
  end if;
end $$;

create table if not exists public.rate_limit_hits (
  key text primary key check (char_length(key) between 1 and 300),
  window_started_at timestamptz not null default now(),
  hits integer not null default 0 check (hits >= 0)
);

alter table public.rate_limit_hits enable row level security;
-- No policies: nobody reaches this table except through hit_rate_limit().
revoke all on public.rate_limit_hits from public, anon, authenticated;

create index if not exists idx_rate_limit_hits_window on public.rate_limit_hits (window_started_at);

-- Counts one attempt for p_key and says whether it is allowed.
-- Atomic: concurrent calls for the same key are serialised by the row lock.
create or replace function public.hit_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.rate_limit_hits%rowtype;
  v_now timestamptz := clock_timestamp();
  v_window interval;
begin
  if p_key is null or char_length(p_key) = 0 or char_length(p_key) > 300 then
    raise exception 'Invalid rate-limit key' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'Invalid rate-limit settings' using errcode = '22023';
  end if;
  v_window := make_interval(secs => p_window_seconds);

  insert into public.rate_limit_hits as r (key, window_started_at, hits)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set hits = case when r.window_started_at + v_window <= v_now then 1 else r.hits + 1 end,
        window_started_at = case when r.window_started_at + v_window <= v_now then v_now else r.window_started_at end
  returning * into v_row;

  -- Occasionally clear out old windows so the table stays small.
  if random() < 0.01 then
    delete from public.rate_limit_hits where window_started_at < v_now - interval '1 day';
  end if;

  return jsonb_build_object(
    'allowed', v_row.hits <= p_limit,
    'remaining', greatest(p_limit - v_row.hits, 0),
    'retry_after_seconds',
      case when v_row.hits <= p_limit then 0
           else greatest(1, ceil(extract(epoch from (v_row.window_started_at + v_window - v_now)))::int)
      end
  );
end;
$$;

revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- Trigger functions are never meant to be called through the API (Postgres
-- refuses anyway); revoking EXECUTE clears Supabase's security warnings.
-- Triggers still fire: EXECUTE is checked when a trigger is created, not run.
revoke all on function public.prevent_audit_log_mutation() from public, anon, authenticated;
revoke all on function public.prevent_last_admin_removal() from public, anon, authenticated;
revoke all on function public.protect_profile_security_fields() from public, anon, authenticated;

notify pgrst, 'reload schema';
