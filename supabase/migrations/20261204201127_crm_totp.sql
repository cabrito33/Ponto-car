-- Keep the binding after Auth removes a factor. Only a supervised operator
-- can clear it after revoking the account's sessions.
create table private.crm_totp_bindings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  factor_id uuid not null,
  created_at timestamptz not null default now()
);
create table private.crm_mfa_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation text not null check (operation in ('enroll','verify')),
  window_at timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key(user_id,operation)
);
alter table private.crm_totp_bindings enable row level security;
alter table private.crm_mfa_limits enable row level security;
revoke all on private.crm_totp_bindings,private.crm_mfa_limits from public,anon,authenticated,service_role;

create function private.crm_live_totp() returns uuid
language sql stable set search_path = '' as $$
  select f.id from auth.sessions s
  join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
  where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
    and auth.jwt()->>'aal'='aal2' and s.aal='aal2'
    and (s.not_after is null or s.not_after>clock_timestamp())
    and f.factor_type='totp' and f.status='verified'
$$;

create or replace function private.is_crm_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_catalog_admin() and exists (
    select from private.crm_totp_bindings b where b.user_id=auth.uid() and b.factor_id=private.crm_live_totp()
  )
$$;

create or replace function private.crm_lock_authority() returns uuid
language plpgsql set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if not private.is_catalog_admin() or auth.jwt()->>'aal' is distinct from 'aal2'
     or current_setting('transaction_isolation') <> 'read committed' then
    raise insufficient_privilege using message = 'CRM AAL2 required';
  end if;
  perform private.photo_lock_authority(actor,false);
  lock table private.photo_processors in share mode;
  perform 1 from private.crm_totp_bindings b join auth.mfa_factors f on f.id=b.factor_id
    where b.user_id=actor and f.user_id=actor and f.status='verified' and f.factor_type='totp'
      and f.id=private.crm_live_totp() for share of b,f;
  if not found or not private.is_crm_admin() then
    raise insufficient_privilege using message = 'CRM AAL2 required';
  end if;
  return actor;
end
$$;

create function private.crm_mfa_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  bound uuid;
  candidate uuid;
  current_factor uuid;
begin
  if not private.is_catalog_admin() then return jsonb_build_object('state','denied'); end if;
  select b.factor_id into bound from private.crm_totp_bindings b where b.user_id=auth.uid();
  current_factor := private.crm_live_totp();
  if bound is not null then
    if bound = current_factor then return jsonb_build_object('state','ready'); end if;
    if not exists (select from auth.mfa_factors f where f.id=bound and f.user_id=auth.uid()
        and f.factor_type='totp' and f.status='verified') then
      return jsonb_build_object('state','recovery');
    end if;
    return jsonb_build_object('state','challenge','factorId',bound);
  end if;
  if current_factor is not null then return jsonb_build_object('state','bind'); end if;
  select f.id into candidate from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified'
    and f.factor_type='totp' order by f.created_at,f.id limit 1;
  if candidate is not null then return jsonb_build_object('state','challenge','factorId',candidate); end if;
  if exists (select from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified') then
    return jsonb_build_object('state','recovery');
  end if;
  return jsonb_build_object('state','enroll');
end
$$;

create function private.crm_mfa_attempt(p_operation text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  instant timestamptz := clock_timestamp();
  attempt_count integer;
  state text;
begin
  if not private.is_catalog_admin() then return false; end if;
  perform private.photo_lock_authority(actor,false);
  lock table private.photo_processors in share mode;
  state := private.crm_mfa_status()->>'state';
  if p_operation is null or not ((p_operation='enroll' and state='enroll') or
          (p_operation='verify' and state in ('enroll','challenge'))) then return false; end if;
  insert into private.crm_mfa_limits as limits (user_id,operation,window_at,attempts)
    values (actor,p_operation,instant,1)
  on conflict (user_id,operation) do update set
    window_at=case when limits.window_at <= instant-interval '10 minutes' then instant else limits.window_at end,
    attempts=case when limits.window_at <= instant-interval '10 minutes' then 1 else least(limits.attempts+1,11) end
  returning attempts into attempt_count;
  return attempt_count <= case when p_operation='enroll' then 3 else 10 end;
end
$$;

create function private.crm_mfa_finish() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  factor uuid;
begin
  if not private.is_catalog_admin() then return false; end if;
  perform private.photo_lock_authority(actor,false);
  lock table private.photo_processors in share mode;
  if not private.is_catalog_admin() then return false; end if;
  select f.id into factor from auth.mfa_factors f where f.id=private.crm_live_totp()
    and f.user_id=actor and f.status='verified' and f.factor_type='totp' for share;
  if not found then return false; end if;
  insert into private.crm_totp_bindings(user_id,factor_id) values (actor,factor) on conflict (user_id) do nothing;
  return private.is_crm_admin();
end
$$;

create function public.crm_mfa_status() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.crm_mfa_status() $$;
create function public.crm_mfa_attempt(p_operation text) returns boolean
language sql security invoker set search_path = '' as $$ select private.crm_mfa_attempt(p_operation) $$;
create function public.crm_mfa_finish() returns boolean
language sql security invoker set search_path = '' as $$ select private.crm_mfa_finish() $$;
revoke all on function private.crm_live_totp() from public,anon,authenticated,service_role;
revoke all on function public.crm_mfa_status(),public.crm_mfa_attempt(text),public.crm_mfa_finish(),
  private.crm_mfa_status(),private.crm_mfa_attempt(text),private.crm_mfa_finish() from public,anon,authenticated,service_role;
grant execute on function public.crm_mfa_status(),public.crm_mfa_attempt(text),public.crm_mfa_finish(),
  private.crm_mfa_status(),private.crm_mfa_attempt(text),private.crm_mfa_finish() to authenticated;
