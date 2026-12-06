-- Phase 5B.1: only administrator reads are available to the Data API.
create table public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision between 1 and 9007199254740991)
);

create table public.crm_contact_points (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  kind text not null check (kind in ('email', 'phone')),
  normalized_value text not null,
  created_at timestamptz not null default now(),
  unique (contact_id, kind, normalized_value),
  check (normalized_value = btrim(normalized_value) and (
    (kind = 'email' and char_length(normalized_value) <= 254
      and normalized_value ~ '^[^@[:space:]]+@[^@[:space:]]+$')
    or (kind = 'phone' and normalized_value ~ '^\+[1-9][0-9]{1,14}$')
  ))
);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  vehicle_label text check (char_length(btrim(vehicle_label)) between 1 and 300),
  owner_id uuid references public.staff_profiles(id) on delete set null,
  origin text not null check (origin in ('site','whatsapp','phone','email','walk_in','referral','other')),
  stage text not null default 'new'
    check (stage in ('new','contacted','negotiating','proposal','won','lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  first_contacted_at timestamptz,
  closed_at timestamptz,
  loss_reason text check (loss_reason in ('no_response','no_interest','price','unavailable','other')),
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  check ((closed_at is not null) = (stage in ('won','lost'))),
  check ((loss_reason is not null) = (stage = 'lost')),
  check (closed_at >= created_at),
  check (first_contacted_at >= created_at and (closed_at is null or first_contacted_at <= closed_at)),
  check (stage in ('new','lost') or first_contacted_at is not null),
  check (vehicle_id is null or vehicle_label is not null)
);

create table public.crm_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('general','vehicle_info','trade_in','test_drive')),
  origin text not null check (origin in ('site','whatsapp','phone','email','walk_in','referral','other')),
  entry_point text not null check (entry_point in ('contact','vehicle','trade_in','manual')),
  received_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  reviewed_at timestamptz,
  reviewed_by uuid references public.staff_profiles(id) on delete set null,
  opportunity_id uuid references public.crm_opportunities(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  vehicle_label text check (char_length(btrim(vehicle_label)) between 1 and 300),
  submitted_name text check (char_length(btrim(submitted_name)) between 1 and 120),
  submitted_email text check (char_length(submitted_email) <= 254 and submitted_email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  submitted_phone text check (submitted_phone ~ '^\+[1-9][0-9]{1,14}$'),
  message text check (char_length(btrim(message)) between 1 and 2000),
  unique (id, kind),
  unique (id, opportunity_id),
  check ((status = 'accepted') = (opportunity_id is not null)),
  check (reviewed_at >= received_at),
  check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null
      and submitted_name is not null and (submitted_email is not null or submitted_phone is not null))
    or (status <> 'pending' and reviewed_at is not null
      and submitted_name is null and submitted_email is null and submitted_phone is null and message is null)
  ),
  check ((vehicle_id is null and kind not in ('vehicle_info','test_drive')) or vehicle_label is not null)
);

create table public.crm_trade_ins (
  request_id uuid primary key,
  request_kind text not null default 'trade_in' check (request_kind = 'trade_in'),
  make text not null check (char_length(btrim(make)) between 1 and 80),
  model text not null check (char_length(btrim(model)) between 1 and 80),
  year smallint not null check (year between 1886 and 2200),
  mileage_km integer not null check (mileage_km between 0 and 2000000),
  foreign key (request_id, request_kind) references public.crm_requests(id, kind) on delete cascade
);

create table public.crm_test_drives (
  request_id uuid primary key,
  request_kind text not null default 'test_drive' check (request_kind = 'test_drive'),
  preferred_from timestamptz,
  preferred_until timestamptz,
  scheduled_at timestamptz,
  status text not null default 'requested' check (status in ('requested','confirmed','completed','cancelled')),
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  foreign key (request_id, request_kind) references public.crm_requests(id, kind) on delete cascade,
  check ((preferred_from is null) = (preferred_until is null)),
  check (preferred_from < preferred_until),
  check (status not in ('confirmed','completed') or scheduled_at is not null)
);

create table public.crm_interactions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.crm_opportunities(id) on delete cascade,
  request_id uuid,
  actor_id uuid references public.staff_profiles(id) on delete set null,
  kind text not null check (kind in ('incoming_request','call','email','whatsapp','visit','note')),
  direction text not null check (direction in ('inbound','outbound','internal')),
  outcome text check (outcome in ('reached','attempted')),
  body text check (char_length(btrim(body)) between 1 and 2000),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (request_id, opportunity_id)
    references public.crm_requests(id, opportunity_id) on delete set null (request_id),
  check ((kind = 'note') = (direction = 'internal')),
  check (kind <> 'note' or body is not null),
  check (kind <> 'incoming_request' or direction = 'inbound'),
  check (outcome is null or kind in ('call','email','whatsapp','visit'))
);

create table public.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.crm_opportunities(id) on delete cascade,
  assignee_id uuid references public.staff_profiles(id) on delete set null,
  kind text not null check (kind in ('follow_up','review_trade_in','schedule_test_drive','other')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due_at timestamptz not null,
  status text not null default 'open' check (status in ('open','done','cancelled')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  check ((resolved_at is not null) = (status <> 'open')),
  check (resolved_at >= created_at)
);

create table public.crm_events (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.crm_contacts(id) on delete cascade,
  opportunity_id uuid references public.crm_opportunities(id) on delete cascade,
  request_id uuid references public.crm_requests(id) on delete cascade,
  actor_id uuid references public.staff_profiles(id) on delete set null,
  entity text not null check (entity in ('contact','contact_point','opportunity','request','trade_in','test_drive','interaction','task')),
  entity_id uuid not null,
  action text not null check (action in ('created','updated','deleted')),
  from_stage text check (from_stage in ('new','contacted','negotiating','proposal','won','lost')),
  to_stage text check (to_stage in ('new','contacted','negotiating','proposal','won','lost')),
  occurred_at timestamptz not null default now(),
  check (num_nonnulls(contact_id, opportunity_id, request_id) = 1),
  check ((from_stage is null and to_stage is null)
    or (entity = 'opportunity' and action = 'updated' and from_stage is not null
      and to_stage is not null and from_stage <> to_stage))
);

create table private.crm_retention_rules (
  record_class text primary key check (record_class in ('pending_request','rejected_request','closed_opportunity','open_opportunity_review','audit')),
  retention_days integer not null check (retention_days > 0),
  approved_at timestamptz not null,
  approval_ref text not null check (char_length(btrim(approval_ref)) between 1 and 120)
);

create table private.crm_contact_holds (
  contact_id uuid primary key references public.crm_contacts(id) on delete restrict,
  case_ref text not null check (char_length(btrim(case_ref)) between 1 and 120),
  review_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table private.crm_request_holds (
  request_id uuid primary key references public.crm_requests(id) on delete restrict,
  case_ref text not null check (char_length(btrim(case_ref)) between 1 and 120),
  review_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index crm_contact_points_lookup_idx on public.crm_contact_points (kind, normalized_value);
create index crm_contacts_list_idx on public.crm_contacts (created_at desc, id desc);
create index crm_opportunities_list_idx on public.crm_opportunities (created_at desc, id desc);
create index crm_opportunities_stage_idx on public.crm_opportunities (stage, created_at desc, id desc);
create index crm_opportunities_owner_idx on public.crm_opportunities (owner_id, stage, created_at desc, id desc);
create index crm_opportunities_origin_idx on public.crm_opportunities (origin, created_at desc, id desc);
create index crm_opportunities_contact_idx on public.crm_opportunities (contact_id);
create index crm_opportunities_vehicle_idx on public.crm_opportunities (vehicle_id);
create index crm_requests_queue_idx on public.crm_requests (status, received_at, id);
create index crm_requests_opportunity_idx on public.crm_requests (opportunity_id);
create index crm_requests_vehicle_idx on public.crm_requests (vehicle_id);
create index crm_requests_reviewer_idx on public.crm_requests (reviewed_by);
create index crm_interactions_timeline_idx on public.crm_interactions (opportunity_id, occurred_at desc, id);
create index crm_interactions_request_idx on public.crm_interactions (request_id, opportunity_id);
create index crm_interactions_actor_idx on public.crm_interactions (actor_id);
create unique index crm_interactions_initial_idx on public.crm_interactions (request_id) where kind = 'incoming_request';
create index crm_tasks_opportunity_idx on public.crm_tasks (opportunity_id);
create index crm_tasks_assignee_idx on public.crm_tasks (assignee_id, status, due_at, id);
create index crm_events_contact_idx on public.crm_events (contact_id);
create index crm_events_opportunity_idx on public.crm_events (opportunity_id);
create index crm_events_request_idx on public.crm_events (request_id);
create index crm_events_actor_idx on public.crm_events (actor_id);
create index crm_events_time_idx on public.crm_events (occurred_at desc, id desc);

-- The catalog predicate already checks active staff membership, account state,
-- session ownership/expiry and excludes both photographic processor scopes.
create function private.is_crm_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal' = 'aal2', false)
    and private.is_catalog_admin()
    and exists (
      select from auth.sessions s
      where s.user_id = auth.uid() and s.id::text = auth.jwt()->>'session_id'
        and s.aal = 'aal2'
    )
$$;
revoke all on function private.is_crm_admin() from public, anon, authenticated, service_role;
grant execute on function private.is_crm_admin() to authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['crm_contacts', 'crm_contact_points', 'crm_opportunities',
    'crm_requests', 'crm_trade_ins', 'crm_test_drives', 'crm_interactions', 'crm_tasks', 'crm_events']
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', relation);
    execute format('grant select on table public.%I to authenticated', relation);
    execute format('create policy crm_admin_read on public.%I for select to authenticated using ((select private.is_crm_admin()))', relation);
  end loop;
  foreach relation in array array['crm_retention_rules', 'crm_contact_holds', 'crm_request_holds']
  loop
    execute format('alter table private.%I enable row level security', relation);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role', relation);
  end loop;
end
$$;

-- Reuse the catalog's monotonic revision discipline. Changes in this phase are
-- only possible from trusted SQL. No CRM mutation RPC is installed.
create trigger crm_contact_revision before insert or update on public.crm_contacts
for each row execute function private.advance_revision();
create trigger crm_contact_updated before update on public.crm_contacts
for each row execute function private.touch_updated();
create trigger crm_opportunity_revision before insert or update on public.crm_opportunities
for each row execute function private.advance_revision();
create trigger crm_opportunity_updated before update on public.crm_opportunities
for each row execute function private.touch_updated();
create trigger crm_task_revision before insert or update on public.crm_tasks
for each row execute function private.advance_revision();
create trigger crm_test_drive_revision before insert or update on public.crm_test_drives
for each row execute function private.advance_revision();

create function private.record_crm_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  audit_entity text := tg_argv[0];
  row_id uuid;
  contact uuid;
  opportunity uuid;
  request uuid;
  previous_stage text;
  next_stage text;
  change_action text := case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;
begin
  -- Parent erasure clears all linked events with the same cascade. Child
  -- deletion while its parent survives is recorded using only identifiers.
  if tg_op = 'DELETE' then
    case audit_entity
      when 'contact_point' then row_id := old.id; contact := old.contact_id;
      when 'trade_in', 'test_drive' then row_id := old.request_id; request := old.request_id;
      when 'interaction', 'task' then row_id := old.id; opportunity := old.opportunity_id;
      else return null;
    end case;
    if (contact is not null and not exists (select from public.crm_contacts where id = contact))
      or (opportunity is not null and not exists (select from public.crm_opportunities where id = opportunity))
      or (request is not null and not exists (select from public.crm_requests where id = request))
    then return null; end if;
  else
    case audit_entity
      when 'contact' then row_id := new.id; contact := new.id;
      when 'contact_point' then row_id := new.id; contact := new.contact_id;
      when 'opportunity' then row_id := new.id; opportunity := new.id;
      when 'request' then row_id := new.id; request := new.id;
      when 'trade_in', 'test_drive' then row_id := new.request_id; request := new.request_id;
      when 'interaction', 'task' then row_id := new.id; opportunity := new.opportunity_id;
    end case;
    if audit_entity = 'opportunity' and tg_op = 'UPDATE' then
      if old.stage is distinct from new.stage then
        previous_stage := old.stage;
        next_stage := new.stage;
      end if;
    end if;
  end if;
  insert into public.crm_events (
    contact_id, opportunity_id, request_id, actor_id, entity, entity_id, action, from_stage, to_stage
  ) values (
    contact, opportunity, request, (select id from public.staff_profiles where id = auth.uid()),
    audit_entity, row_id, change_action, previous_stage, next_stage
  );
  return null;
end
$$;
revoke all on function private.record_crm_event() from public, anon, authenticated, service_role;

do $$
declare item record;
begin
  for item in select * from (values
    ('crm_contacts','contact'), ('crm_contact_points','contact_point'),
    ('crm_opportunities','opportunity'), ('crm_requests','request'),
    ('crm_trade_ins','trade_in'), ('crm_test_drives','test_drive'),
    ('crm_interactions','interaction'), ('crm_tasks','task')
  ) as audited(relation, entity)
  loop
    execute format('create trigger crm_audit after insert or update or delete on public.%I
      for each row execute function private.record_crm_event(%L)', item.relation, item.entity);
  end loop;
end
$$;

comment on table public.crm_requests is 'Internal triage queue. No public insert, credential or submission function is provisioned.';
comment on table private.crm_retention_rules is 'Operator-maintained after approval. Empty by design, with no scheduled purge.';
