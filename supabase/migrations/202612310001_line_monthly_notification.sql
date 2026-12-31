-- Private outbox; installing this migration alone cannot send messages.
begin;
create schema wuwish_notify;
revoke all on schema wuwish_notify from public, anon, authenticated, service_role;

create table wuwish_notify.settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  first_period date check (extract(day from first_period) = 1),
  check (not enabled or first_period is not null)
);
insert into wuwish_notify.settings default values;

create table wuwish_notify.group_candidates (
  group_id text primary key check (group_id ~ '^C[0-9a-fA-F]{32}$'),
  group_name text not null,
  verified_at timestamptz not null default now()
);

create table wuwish_notify.outbox (
  period date primary key check (extract(day from period) = 1),
  due_at timestamptz not null,
  next_attempt_at timestamptz not null,
  state text not null default 'pending'
    check (state in ('pending', 'sending', 'accepted', 'review', 'external_confirmed')),
  group_id text,
  group_name text,
  message text,
  retry_key uuid not null default gen_random_uuid(),
  key_started_at timestamptz,
  uncertain boolean not null default false,
  lease_token uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  last_error text,
  accepted_request_id text,
  accepted_at timestamptz,
  updated_at timestamptz not null default now()
);

revoke all on all tables in schema wuwish_notify from public, anon, authenticated, service_role;
alter table wuwish_notify.settings enable row level security;
alter table wuwish_notify.group_candidates enable row level security;
alter table wuwish_notify.outbox enable row level security;

-- YYYY-MM remains the unique billing period even after a month rollover.
create function wuwish_notify.due_periods(p_first date, p_now timestamptz)
returns table(period date, due_at timestamptz)
language sql stable set search_path = '' as $$
  select m::date, ((m + interval '1 month' - interval '1 day')::date + time '10:00')
    at time zone 'Asia/Taipei'
  from generate_series(p_first::timestamp,
    date_trunc('month', p_now at time zone 'Asia/Taipei'), interval '1 month') m
  where ((m + interval '1 month' - interval '1 day')::date + time '10:00')
    at time zone 'Asia/Taipei' <= p_now
$$;

create function public.line_monthly_register_candidate(p_group_id text, p_group_name text)
returns void language sql security definer set search_path = '' as $$
  insert into wuwish_notify.group_candidates(group_id, group_name)
  values (p_group_id, p_group_name)
  on conflict (group_id) do update set group_name = excluded.group_name, verified_at = now()
$$;

-- Serialize claims per outbox record; a crash is treated as possibly accepted.
-- 23h is a conservative buffer for LINE's 24h retry-key lifetime.
create function public.line_monthly_claim(
  p_group_id text, p_group_name text, p_template text, p_now timestamptz default now()
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg wuwish_notify.settings%rowtype;
  item wuwish_notify.outbox%rowtype;
begin
  select * into cfg from wuwish_notify.settings where singleton for share;
  if not cfg.enabled then return null; end if;
  if p_group_id is null or p_group_id !~ '^C[0-9a-fA-F]{32}$'
    or coalesce(p_group_name,'') = '' or coalesce(p_template,'') not like '%{month}%'
    or char_length(p_template) > 4500 then
    raise exception 'invalid notification configuration';
  end if;

  insert into wuwish_notify.outbox(period, due_at, next_attempt_at)
    select period, due_at, due_at from wuwish_notify.due_periods(cfg.first_period, p_now)
    on conflict (period) do nothing;

  update wuwish_notify.outbox set state = 'review', lease_token = null, lease_until = null,
    last_error = 'retry_key_expired_uncertain', updated_at = p_now
  where state in ('pending', 'sending')
    and (state <> 'sending' or lease_until <= p_now)
    and key_started_at <= p_now - interval '23 hours'
    and (uncertain or state = 'sending');

  select * into item from wuwish_notify.outbox
    where period >= cfg.first_period and next_attempt_at <= p_now
      and (state = 'pending' or (state = 'sending' and lease_until <= p_now))
    order by period limit 1 for update skip locked;
  if not found then return null; end if;

  update wuwish_notify.outbox set
    group_id = coalesce(group_id, p_group_id),
    group_name = coalesce(group_name, p_group_name),
    message = coalesce(message, replace(p_template, '{month}', extract(month from period)::int::text)),
    retry_key = case when key_started_at <= p_now - interval '23 hours'
      then gen_random_uuid() else retry_key end,
    key_started_at = case when key_started_at is null or key_started_at <= p_now - interval '23 hours'
      then p_now else key_started_at end,
    uncertain = uncertain or state = 'sending',
    state = 'sending', lease_token = gen_random_uuid(), lease_until = p_now + interval '2 minutes',
    next_attempt_at = date_bin(interval '4 hours', p_now, timestamptz '2000-01-01 02:00:00+00')
      + interval '4 hours', attempts = attempts + 1, updated_at = p_now
    where period = item.period returning * into item;
  return jsonb_build_object('period', item.period, 'group_id', item.group_id,
    'group_name', item.group_name, 'message', item.message, 'retry_key', item.retry_key,
    'lease_token', item.lease_token);
end $$;

create function public.line_monthly_finish(
  p_period date, p_lease_token uuid, p_outcome text, p_request_id text,
  p_error text, p_now timestamptz default now()
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_outcome not in ('accepted', 'rejected', 'uncertain') or p_outcome is null then
    raise exception 'invalid notification outcome';
  end if;
  update wuwish_notify.outbox set
    state = case when p_outcome = 'accepted' then 'accepted' else 'pending' end,
    uncertain = uncertain or p_outcome = 'uncertain',
    accepted_at = case when p_outcome = 'accepted' then p_now else null end,
    accepted_request_id = case when p_outcome = 'accepted' then left(p_request_id, 200) else null end,
    last_error = case when p_outcome = 'accepted' then null else left(p_error, 100) end,
    -- The worker's bounded requests end shortly after claiming. Keep the
    -- original four-hour schedule rather than adding drift to every retry.
    lease_token = null, lease_until = null, updated_at = p_now
  where period = p_period and state = 'sending' and lease_token = p_lease_token;
  return found;
end $$;

create function public.line_monthly_needs_review()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from wuwish_notify.outbox where state = 'review'
$$;

revoke execute on function public.line_monthly_register_candidate(text,text) from public, anon, authenticated;
revoke execute on function public.line_monthly_claim(text,text,text,timestamptz) from public, anon, authenticated;
revoke execute on function public.line_monthly_finish(date,uuid,text,text,text,timestamptz) from public, anon, authenticated;
revoke execute on function public.line_monthly_needs_review() from public, anon, authenticated;
grant execute on function public.line_monthly_register_candidate(text,text) to service_role;
grant execute on function public.line_monthly_claim(text,text,text,timestamptz) to service_role;
grant execute on function public.line_monthly_finish(date,uuid,text,text,text,timestamptz) to service_role;
grant execute on function public.line_monthly_needs_review() to service_role;
commit;
