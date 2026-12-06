-- Phase 5D.1. The login has no password until an operator provisions one.
create role crm_public_intake login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password null;
create role crm_intake_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
-- PostgreSQL already grants the role creator ADMIN. Only SET is needed for
-- ALTER FUNCTION OWNER, and the migration role need not inherit privileges.
grant crm_intake_owner to current_user with set true, inherit false;
grant connect on database postgres to crm_public_intake;
alter role crm_public_intake set search_path = '';
alter role crm_public_intake set statement_timeout = '4s';
alter role crm_public_intake set idle_in_transaction_session_timeout = '4s';

create schema crm_intake;
revoke all on schema crm_intake from public, anon, authenticated, service_role;
grant usage on schema crm_intake to crm_public_intake;
grant usage on schema private, public to crm_intake_owner;
grant usage, create on schema crm_intake to crm_intake_owner;

create table private.crm_rate_windows (
  scope text not null check (scope in ('global','network_day','network_short','email','phone')),
  key_hmac bytea not null check (octet_length(key_hmac) = 32),
  window_start timestamptz not null,
  hits integer not null check (hits between 0 and 121),
  expires_at timestamptz not null check (expires_at > window_start),
  primary key (scope, key_hmac, window_start)
);
create index crm_rate_expiry_idx on private.crm_rate_windows(expires_at);

create table private.crm_submissions (
  key_hmac bytea primary key check (octet_length(key_hmac) = 32),
  payload_hmac bytea not null check (octet_length(payload_hmac) = 32),
  request_id uuid references public.crm_requests(id) on delete cascade,
  created_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > created_at),
  dedupe_until timestamptz check (
    dedupe_until is null or (request_id is not null and dedupe_until > created_at and dedupe_until <= expires_at)
  )
);
create index crm_submission_payload_idx on private.crm_submissions(payload_hmac, dedupe_until)
  where dedupe_until is not null;
create index crm_submission_expiry_idx on private.crm_submissions(expires_at);
create index crm_submission_request_idx on private.crm_submissions(request_id);

alter table private.crm_rate_windows enable row level security;
alter table private.crm_submissions enable row level security;
revoke all on table private.crm_rate_windows, private.crm_submissions from public, anon, authenticated, service_role;
grant select, insert, update, delete on private.crm_rate_windows to crm_intake_owner;
grant select, insert, delete on private.crm_submissions to crm_intake_owner;
-- Row locks used by expiry need an UPDATE grant. The policy disallows real updates.
grant update (expires_at) on private.crm_submissions to crm_intake_owner;
create policy crm_intake_windows on private.crm_rate_windows for all to crm_intake_owner
  using (true) with check (true);
create policy crm_intake_receipt_read on private.crm_submissions for select to crm_intake_owner using (true);
create policy crm_intake_receipt_insert on private.crm_submissions for insert to crm_intake_owner with check (true);
create policy crm_intake_receipt_delete on private.crm_submissions for delete to crm_intake_owner using (true);
create policy crm_intake_receipt_lock on private.crm_submissions for update to crm_intake_owner
  using (true) with check (false);

grant select (id, publication, estado, marca, modelo, ano), update (id) on public.vehicles to crm_intake_owner;
create policy crm_intake_vehicle_publication on public.vehicles for select to crm_intake_owner
  using (publication = 'published');
-- SELECT FOR SHARE requires UPDATE privileges and applies the UPDATE visibility predicate.
create policy crm_intake_vehicle_lock on public.vehicles for update to crm_intake_owner
  using (publication = 'published') with check (false);

grant insert (id, kind, origin, entry_point, vehicle_id, vehicle_label, submitted_name, submitted_email, submitted_phone, message)
  on public.crm_requests to crm_intake_owner;
grant insert (request_id, make, model, year, mileage_km) on public.crm_trade_ins to crm_intake_owner;
grant insert (request_id, preferred_from, preferred_until) on public.crm_test_drives to crm_intake_owner;
create policy crm_intake_pending on public.crm_requests for insert to crm_intake_owner
  with check (status = 'pending' and origin = 'site' and entry_point <> 'manual');
create policy crm_intake_trade on public.crm_trade_ins for insert to crm_intake_owner with check (true);
create policy crm_intake_test_drive on public.crm_test_drives for insert to crm_intake_owner
  with check (status = 'requested' and scheduled_at is null);

create function private.crm_intake_count(p_scope text, p_key bytea, p_start timestamptz, p_end timestamptz, p_max integer)
returns boolean language plpgsql set search_path = '' as $$
declare total integer;
begin
  insert into private.crm_rate_windows as w (scope, key_hmac, window_start, hits, expires_at)
  values (p_scope, p_key, p_start, 1, p_end + interval '1 minute')
  on conflict (scope, key_hmac, window_start) do update set hits = w.hits + 1
    where w.hits <= p_max
  returning hits into total;
  return coalesce(total <= p_max, false);
end
$$;
revoke all on function private.crm_intake_count(text,bytea,timestamptz,timestamptz,integer)
  from public, anon, authenticated, service_role;
grant execute on function private.crm_intake_count(text,bytea,timestamptz,timestamptz,integer) to crm_intake_owner;

create function crm_intake.submit(
  p_request jsonb, p_key bytea, p_payload bytea, p_network bytea, p_email bytea, p_phone bytea
) returns table(outcome text, retry_after integer)
language plpgsql security definer
set search_path = ''
set timezone = 'UTC'
set lock_timeout = '1500ms'
as $$
declare
  stamp timestamptz := clock_timestamp();
  epoch constant timestamptz := '2000-01-01 00:00:00+00';
  minute_start timestamptz := date_bin('1 minute', stamp, epoch);
  short_start timestamptz := date_bin('10 minutes', stamp, epoch);
  hour_start timestamptz := date_bin('1 hour', stamp, epoch);
  day_start timestamptz := date_bin('24 hours', stamp, epoch);
  global_key constant bytea := decode(repeat('00', 32), 'hex');
  global_hits integer;
  data record;
  prior_payload bytea;
  duplicate_id uuid;
  label text;
  request_id uuid;
  email_allowed boolean := true;
  phone_allowed boolean := true;
begin
  if jsonb_typeof(p_request) is distinct from 'object' or octet_length(p_request::text) > 10240
      or octet_length(p_key) is distinct from 32 or octet_length(p_payload) is distinct from 32
      or octet_length(p_network) is distinct from 32
      or (p_email is not null and octet_length(p_email) <> 32)
      or (p_phone is not null and octet_length(p_phone) <> 32) then
    return query select 'unavailable'::text, null::integer;
    return;
  end if;

  select * into data from jsonb_to_record(p_request) as x(
    kind text, name text, email text, phone text, message text, vehicle_id uuid,
    trade_make text, trade_model text, trade_year smallint, trade_mileage_km integer,
    preferred_from timestamptz, preferred_until timestamptz
  );
  if not coalesce(data.kind in ('general','vehicle_info','trade_in','test_drive'), false)
      or data.name is null or num_nonnulls(data.email, data.phone) = 0
      or (data.email is null) <> (p_email is null) or (data.phone is null) <> (p_phone is null)
      or (data.kind = 'general' and data.vehicle_id is not null)
      or (data.kind in ('vehicle_info','test_drive') and data.vehicle_id is null)
      or (case when data.kind = 'trade_in' then
            num_nonnulls(data.trade_make, data.trade_model, data.trade_year, data.trade_mileage_km) <> 4
            or data.trade_year > extract(year from stamp at time zone 'Europe/Lisbon') + 1
          else num_nonnulls(data.trade_make, data.trade_model, data.trade_year, data.trade_mileage_km) <> 0 end)
      or (data.preferred_from is null) <> (data.preferred_until is null)
      or (data.preferred_from is not null and (
        data.kind <> 'test_drive' or not isfinite(data.preferred_from) or not isfinite(data.preferred_until)
        or data.preferred_from <= stamp or data.preferred_until <= data.preferred_from
      )) then
    return query select 'unavailable'::text, null::integer;
    return;
  end if;

  -- The global row guards admission across instances. Network rejections do not
  -- spend the global budget, and a full minute does not allocate new network keys.
  insert into private.crm_rate_windows (scope, key_hmac, window_start, hits, expires_at)
  values ('global', global_key, minute_start, 0, minute_start + interval '2 minutes') on conflict do nothing;
  select w.hits into strict global_hits from private.crm_rate_windows w
  where w.scope = 'global' and w.key_hmac = global_key and w.window_start = minute_start for update;
  if global_hits >= 120 then
    return query select 'limited'::text, greatest(1, ceil(extract(epoch from minute_start + interval '1 minute' - clock_timestamp()))::integer);
    return;
  end if;
  if not private.crm_intake_count('network_day', p_network, day_start, day_start + interval '24 hours', 20) then
    return query select 'limited'::text, greatest(1, ceil(extract(epoch from day_start + interval '24 hours' - clock_timestamp()))::integer);
    return;
  end if;
  if not private.crm_intake_count('network_short', p_network, short_start, short_start + interval '10 minutes', 5) then
    return query select 'limited'::text, greatest(1, ceil(extract(epoch from short_start + interval '10 minutes' - clock_timestamp()))::integer);
    return;
  end if;
  update private.crm_rate_windows w set hits = w.hits + 1
    where w.scope = 'global' and w.key_hmac = global_key and w.window_start = minute_start;

  -- Expiry includes a grace minute for submissions already in flight across a window boundary.
  -- SKIP LOCKED avoids taking another submission's locks.
  delete from private.crm_rate_windows where ctid in (
    select ctid from private.crm_rate_windows where expires_at <= stamp order by expires_at limit 32 for update skip locked
  );
  delete from private.crm_submissions where ctid in (
    select ctid from private.crm_submissions where expires_at <= stamp order by expires_at limit 32 for update skip locked
  );

  -- Separate lock domains and take the key lock before the fingerprint lock, also
  -- across minute boundaries. A retry alias cannot extend the deduplication period.
  perform pg_advisory_xact_lock(50101, hashtext(encode(p_key, 'hex')));
  delete from private.crm_submissions s where s.key_hmac = p_key and s.expires_at <= stamp;
  select s.payload_hmac into prior_payload from private.crm_submissions s where s.key_hmac = p_key;
  if found then
    return query select case when prior_payload = p_payload then 'received' else 'conflict' end, null::integer;
    return;
  end if;
  perform pg_advisory_xact_lock(50102, hashtext(encode(p_payload, 'hex')));
  select s.request_id into duplicate_id from private.crm_submissions s
    where s.payload_hmac = p_payload and s.dedupe_until > stamp order by s.dedupe_until desc limit 1;
  if found then
    insert into private.crm_submissions (key_hmac, payload_hmac, request_id, created_at, expires_at)
    values (p_key, p_payload, duplicate_id, stamp, stamp + interval '24 hours');
    return query select 'received'::text, null::integer;
    return;
  end if;

  if data.vehicle_id is not null then
    select left(btrim(concat(v.marca, ' ', v.modelo, ' ', v.ano)), 300) into label
    from public.vehicles v where v.id = data.vehicle_id and v.publication = 'published'
      and (data.kind <> 'test_drive' or v.estado = 'Disponível') for share;
    if not found then
      return query select 'invalid_vehicle'::text, null::integer;
      return;
    end if;
  end if;

  if p_email is not null then
    email_allowed := private.crm_intake_count('email', p_email, hour_start, hour_start + interval '1 hour', 3);
  end if;
  if p_phone is not null then
    phone_allowed := private.crm_intake_count('phone', p_phone, hour_start, hour_start + interval '1 hour', 3);
  end if;
  if not (email_allowed and phone_allowed) then
    insert into private.crm_submissions (key_hmac, payload_hmac, created_at, expires_at)
    values (p_key, p_payload, stamp, stamp + interval '24 hours');
    return query select 'received'::text, null::integer;
    return;
  end if;

  -- Direct PostgreSQL clients may set custom JWT GUCs. Public intake never
  -- supplies a staff identity to the existing audit triggers.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  request_id := gen_random_uuid();
  insert into public.crm_requests (
    id, kind, origin, entry_point, vehicle_id, vehicle_label, submitted_name, submitted_email, submitted_phone, message
  ) values (
    request_id, data.kind, 'site',
    case data.kind when 'general' then 'contact' when 'trade_in' then 'trade_in' else 'vehicle' end,
    data.vehicle_id, label, data.name, data.email, data.phone, data.message
  );
  if data.kind = 'trade_in' then
    insert into public.crm_trade_ins (request_id, make, model, year, mileage_km)
    values (request_id, data.trade_make, data.trade_model, data.trade_year, data.trade_mileage_km);
  elsif data.kind = 'test_drive' then
    insert into public.crm_test_drives (request_id, preferred_from, preferred_until)
    values (request_id, data.preferred_from, data.preferred_until);
  end if;
  insert into private.crm_submissions (key_hmac, payload_hmac, request_id, created_at, expires_at, dedupe_until)
  values (p_key, p_payload, request_id, stamp, stamp + interval '24 hours', stamp + interval '10 minutes');
  return query select 'received'::text, null::integer;
exception
  when query_canceled or others then
    -- The exception block rolls back every write, including the audit and counters.
    -- Never return or log the SQL exception, which can include submitted fields.
    return query select 'unavailable'::text, null::integer;
end
$$;
alter function crm_intake.submit(jsonb,bytea,bytea,bytea,bytea,bytea) owner to crm_intake_owner;
revoke create on schema crm_intake from crm_intake_owner;
revoke all on function crm_intake.submit(jsonb,bytea,bytea,bytea,bytea,bytea) from public, anon, authenticated, service_role;
grant execute on function crm_intake.submit(jsonb,bytea,bytea,bytea,bytea,bytea) to crm_public_intake;

comment on table public.crm_requests is 'Internal triage queue. Public site intake uses only the restricted PostgreSQL submission operation.';
