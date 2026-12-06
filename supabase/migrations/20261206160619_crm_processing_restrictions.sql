-- Existing holds were already treated as processing blocks by CRM commands.
-- Conservation-only holds retain the FK protection and leave CRM access intact.
alter table private.crm_contact_holds add column restrict_processing boolean not null default true;
alter table private.crm_request_holds add column restrict_processing boolean not null default true;

create function private.crm_contact_restricted(p_contact uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from private.crm_contact_holds h where h.contact_id = p_contact and h.restrict_processing)
$$;

create function private.crm_channel_restricted(p_email text,p_phone text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from private.crm_channel_matches(p_email,p_phone) m
    join private.crm_contact_holds h using (contact_id)
    where h.restrict_processing
  )
$$;

create function private.crm_opportunity_restricted(p_opportunity uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.crm_opportunities o
    where o.id = p_opportunity and private.crm_contact_restricted(o.contact_id)
  ) or exists (
    select from public.crm_requests r join private.crm_request_holds h on h.request_id = r.id
    where r.opportunity_id = p_opportunity and h.restrict_processing
  )
$$;

create function private.crm_request_restricted(p_request uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from private.crm_request_holds h where h.request_id = p_request and h.restrict_processing)
    or exists (
      select from public.crm_requests r where r.id = p_request and (
        private.crm_opportunity_restricted(r.opportunity_id)
        or (r.status = 'pending' and private.crm_channel_restricted(r.submitted_email,r.submitted_phone))
      )
    )
$$;

-- These predicates resolve the same relationships for PostgREST, SQL and RPCs.
-- Resolve them as the table owner so RLS never recurses; omit absent IDs too.
create function private.crm_visible(p_contact uuid,p_opportunity uuid,p_request uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_crm_admin() then return false; end if;
  if p_contact is not null then
    return exists (select from public.crm_contacts c where c.id = p_contact)
      and not private.crm_contact_restricted(p_contact);
  elsif p_opportunity is not null then
    return exists (select from public.crm_opportunities o where o.id = p_opportunity)
      and not private.crm_opportunity_restricted(p_opportunity)
      and not private.crm_request_restricted(p_request);
  elsif p_request is not null then
    return exists (select from public.crm_requests r where r.id = p_request)
      and not private.crm_request_restricted(p_request);
  end if;
  return false;
end
$$;

revoke all on function private.crm_contact_restricted(uuid),private.crm_channel_restricted(text,text),
  private.crm_opportunity_restricted(uuid),private.crm_request_restricted(uuid),
  private.crm_visible(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.crm_visible(uuid,uuid,uuid) to authenticated;

create policy crm_processing_visible on public.crm_contacts as restrictive for select to authenticated
  using (private.crm_visible(id,null,null));
create policy crm_processing_visible on public.crm_contact_points as restrictive for select to authenticated
  using (private.crm_visible(contact_id,null,null));
create policy crm_processing_visible on public.crm_opportunities as restrictive for select to authenticated
  using (private.crm_visible(null,id,null));
create policy crm_processing_visible on public.crm_requests as restrictive for select to authenticated
  using (private.crm_visible(null,null,id));
create policy crm_processing_visible on public.crm_trade_ins as restrictive for select to authenticated
  using (private.crm_visible(null,null,request_id));
create policy crm_processing_visible on public.crm_test_drives as restrictive for select to authenticated
  using (private.crm_visible(null,null,request_id));
create policy crm_processing_visible on public.crm_interactions as restrictive for select to authenticated
  using (private.crm_visible(null,opportunity_id,request_id));
create policy crm_processing_visible on public.crm_tasks as restrictive for select to authenticated
  using (private.crm_visible(null,opportunity_id,null));
create policy crm_processing_visible on public.crm_events as restrictive for select to authenticated
  using (private.crm_visible(contact_id,opportunity_id,request_id));

-- Persist a review marker for new exact matches. The ordinary submission,
-- details and audit use the same transaction and public response.
create function private.crm_review_exact_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  lock table private.crm_contact_holds in share mode;
  if private.crm_channel_restricted(new.submitted_email,new.submitted_phone) then
    insert into private.crm_request_holds (request_id,case_ref,review_at)
      values (new.id,'intake_exact_match',clock_timestamp());
  end if;
  return null;
end
$$;
revoke all on function private.crm_review_exact_match() from public,anon,authenticated,service_role;
create trigger crm_review_exact_match after insert on public.crm_requests
  for each row when (new.status = 'pending') execute function private.crm_review_exact_match();

create function private.crm_require_request_available(p_request uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if private.crm_request_restricted(p_request) then
    raise object_not_in_prerequisite_state using message = 'CRM record unavailable';
  end if;
end
$$;
revoke all on function private.crm_require_request_available(uuid) from public,anon,authenticated,service_role;

create or replace function private.crm_require_contact_available(p_contact uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if private.crm_contact_restricted(p_contact) then
    raise object_not_in_prerequisite_state using message = 'CRM record unavailable';
  end if;
end
$$;

create or replace function private.crm_require_opportunity_available(p_opportunity uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if private.crm_opportunity_restricted(p_opportunity) then
    raise object_not_in_prerequisite_state using message = 'CRM record unavailable';
  end if;
end
$$;

-- The private view shares eligibility between paging and write-time checks.
create view private.crm_eligible_staff with (security_invoker = true) as
select p.id,case when p.name ~ '[^[:space:]@]+@[^[:space:]@]+' then 'Administrador' else p.name end as name
from public.staff_profiles p join auth.users u on u.id = p.id
where p.active and p.role = 'admin' and u.deleted_at is null and not u.is_anonymous
  and (u.banned_until is null or u.banned_until <= clock_timestamp())
  and not exists (select from private.photo_processors w where w.user_id = p.id);
revoke all on private.crm_eligible_staff from public,anon,authenticated,service_role;

create or replace function private.crm_require_assignee(p_assignee_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  -- Match the authority lock order. crm_begin_write locks photo membership.
  perform 1 from auth.users u where u.id = p_assignee_id for share;
  perform 1 from public.staff_profiles p where p.id = p_assignee_id for share;
  if not exists (select from private.crm_eligible_staff s where s.id = p_assignee_id) then
    raise check_violation using message = 'CRM assignee must be an active administrator';
  end if;
end
$$;

create function private.crm_eligible_assignees(p_after uuid,p_limit integer,p_ids uuid[])
returns table (id uuid,name text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.crm_lock_authority();
  if p_limit is null or p_limit not between 1 and 50
    or cardinality(p_ids) > 50 then
    raise check_violation using message = 'Invalid CRM assignee page';
  end if;
  return query select s.id,s.name from private.crm_eligible_staff s
    where (p_after is null or s.id > p_after) and (p_ids is null or s.id = any(p_ids))
    order by s.id limit p_limit;
end
$$;

create function public.crm_eligible_assignees(p_after uuid default null,p_limit integer default 50,p_ids uuid[] default null)
returns table (id uuid,name text)
language sql security invoker set search_path = '' as $$
  select * from private.crm_eligible_assignees(p_after,p_limit,p_ids)
$$;
revoke all on function private.crm_eligible_assignees(uuid,integer,uuid[]),
  public.crm_eligible_assignees(uuid,integer,uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.crm_eligible_assignees(uuid,integer,uuid[]),
  public.crm_eligible_assignees(uuid,integer,uuid[]) to authenticated;

create or replace function private.crm_check_shared(p_email text,p_phone text,p_contact uuid,p_allow_shared boolean) returns boolean
language plpgsql set search_path = '' as $$
declare shared boolean;
begin
  if private.crm_channel_restricted(p_email,p_phone) then
    raise object_not_in_prerequisite_state using message = 'CRM record unavailable';
  end if;
  select exists (select from private.crm_channel_matches(p_email,p_phone) m
    where m.contact_id is distinct from p_contact) into shared;
  if shared and p_allow_shared is not true then
    raise unique_violation using message = 'CRM contact candidate requires an explicit decision';
  end if;
  return shared;
end
$$;

create or replace function private.crm_find_contacts(p_email text,p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  input record;
  result jsonb;
begin
  perform private.crm_lock_authority();
  lock table private.crm_contact_holds in share mode;
  select * into input from private.crm_contact_input(null,p_email,p_phone,false);
  select coalesce(jsonb_agg(to_jsonb(candidate) order by candidate.contact_id), '[]'::jsonb) into result
  from (
    select m.contact_id,c.name,m.email_match,m.phone_match
    from private.crm_channel_matches(input.clean_email,input.clean_phone) m
    join public.crm_contacts c on c.id = m.contact_id
    where not private.crm_contact_restricted(m.contact_id)
    order by m.contact_id limit 25
  ) candidate;
  perform private.crm_lock_authority();
  return result;
end
$$;

create or replace function private.crm_create_manual(p_operation_id uuid,p_name text,p_email text,p_phone text,
  p_origin text,p_vehicle_id uuid,p_allow_shared boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  input record;
  label text;
  contact uuid;
  opportunity uuid;
  fingerprint bytea;
  receipt private.crm_manual_receipts;
begin
  if p_operation_id is null or p_origin is null then
    raise check_violation using message = 'CRM operation ID and origin are required';
  end if;
  select * into input from private.crm_contact_input(p_name,p_email,p_phone,true);
  select extensions.hmac(convert_to(jsonb_build_array(input.clean_name,input.clean_email,input.clean_phone,
    p_origin,p_vehicle_id,coalesce(p_allow_shared,false))::text,'UTF8'),k.key,'sha256')
    into strict fingerprint from private.crm_command_key k where k.singleton;
  select * into receipt from private.crm_manual_receipts r
    where r.actor_id = actor and r.operation_id = p_operation_id;
  if found then
    perform private.crm_require_opportunity_available(receipt.opportunity_id);
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM operation ID already used with different data';
    end if;

    perform private.crm_lock_authority();
    return private.crm_result(receipt.contact_id,receipt.opportunity_id);
  end if;

  label := private.crm_vehicle_label(p_vehicle_id);
  contact := private.crm_add_contact(input.clean_name,input.clean_email,input.clean_phone,p_allow_shared);
  insert into public.crm_opportunities (contact_id,origin,vehicle_id,vehicle_label)
    values (contact,p_origin,p_vehicle_id,label) returning id into opportunity;
  insert into private.crm_manual_receipts (actor_id,operation_id,fingerprint,contact_id,opportunity_id)
    values (actor,p_operation_id,fingerprint,contact,opportunity);
  perform private.crm_lock_authority();
  return private.crm_result(contact,opportunity);
end
$$;

create or replace function private.crm_accept_request(p_request_id uuid,p_contact_id uuid,p_opportunity_id uuid,p_allow_shared boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  request public.crm_requests;
  opportunity public.crm_opportunities;
  input record;
  intent private.crm_acceptance_intents;
  contact uuid := p_contact_id;
  target uuid := p_opportunity_id;
  accept_shared boolean := coalesce(p_allow_shared,false) and p_contact_id is null;
begin
  select * into request from public.crm_requests r where r.id = p_request_id for update;
  if not found then raise no_data_found using message = 'CRM request does not exist'; end if;
  perform private.crm_require_request_available(request.id);
  if target is not null and contact is null then
    raise check_violation using message = 'select the contact explicitly for an existing opportunity';
  end if;
  if request.status = 'accepted' then
    select * into strict opportunity from public.crm_opportunities o where o.id = request.opportunity_id;
    select * into intent from private.crm_acceptance_intents i where i.request_id = request.id;
    if not found or intent.contact_selected <> (p_contact_id is not null)
       or intent.opportunity_selected <> (p_opportunity_id is not null) or intent.allow_shared <> accept_shared
       or (target is not null and target <> opportunity.id) or (contact is not null and contact <> opportunity.contact_id) then
      raise check_violation using message = 'CRM request already resolved by a different operation';
    end if;
    perform private.crm_lock_authority();
    return private.crm_result(opportunity.contact_id,opportunity.id);
  end if;
  if request.status <> 'pending' then
    raise object_not_in_prerequisite_state using message = 'CRM request is not pending';
  end if;
  if request.vehicle_id is null and (request.kind in ('vehicle_info','test_drive') or request.vehicle_label is not null) then
    raise check_violation using message = 'CRM request vehicle is no longer linked';
  end if;
  select * into input from private.crm_contact_input(request.submitted_name,request.submitted_email,request.submitted_phone,true);
  if private.crm_channel_restricted(input.clean_email,input.clean_phone) then
    raise object_not_in_prerequisite_state using message = 'CRM record unavailable';
  end if;
  if contact is null then
    contact := private.crm_add_contact(input.clean_name,input.clean_email,input.clean_phone,accept_shared);
  else
    perform 1 from public.crm_contacts c where c.id = contact for update;
    if not found then raise no_data_found using message = 'CRM contact does not exist'; end if;
    perform private.crm_require_contact_available(contact);
    if not exists (select from private.crm_channel_matches(input.clean_email,input.clean_phone) m where m.contact_id = contact) then
      raise check_violation using message = 'CRM request and contact do not share a channel';
    end if;
  end if;
  perform private.crm_require_assignee(actor);
  if target is null then
    insert into public.crm_opportunities (contact_id,origin,vehicle_id,vehicle_label,owner_id)
      values (contact,request.origin,request.vehicle_id,request.vehicle_label,actor) returning id into target;
  else
    perform private.crm_require_opportunity_available(target);
    select * into opportunity from public.crm_opportunities o where o.id = target for update;
    if not found or opportunity.contact_id <> contact or opportunity.closed_at is not null
       or (request.vehicle_id is not null and opportunity.vehicle_id is distinct from request.vehicle_id) then
      raise check_violation using message = 'CRM request and opportunity are incompatible';
    end if;
  end if;
  insert into private.crm_acceptance_intents (request_id,contact_selected,opportunity_selected,allow_shared)
    values (request.id,p_contact_id is not null,p_opportunity_id is not null,accept_shared);
  update public.crm_requests set status = 'accepted', opportunity_id = target, reviewed_at = clock_timestamp(),
    reviewed_by = actor, submitted_name = null, submitted_email = null, submitted_phone = null, message = null
    where id = request.id;
  insert into public.crm_interactions (opportunity_id,request_id,actor_id,kind,direction,body,occurred_at)
    values (target,request.id,actor,'incoming_request','inbound',request.message,request.received_at);
  insert into public.crm_tasks (opportunity_id,assignee_id,kind,title,due_at)
    values (target,actor,'follow_up','Acompanhar pedido recebido',clock_timestamp()+interval '24 hours');
  perform private.crm_lock_authority();
  return private.crm_result(contact,target);
end
$$;

create or replace function private.crm_reject_request(p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  request public.crm_requests;
begin
  select * into request from public.crm_requests r where r.id = p_request_id for update;
  if not found then raise no_data_found using message = 'CRM request does not exist'; end if;
  perform private.crm_require_request_available(request.id);
  if request.status = 'accepted' then
    raise object_not_in_prerequisite_state using message = 'CRM request already accepted';
  end if;
  if request.status = 'pending' then
    delete from public.crm_trade_ins where request_id = request.id;
    delete from public.crm_test_drives where request_id = request.id;
    update public.crm_requests set status = 'rejected',reviewed_at = clock_timestamp(),reviewed_by = actor,
      submitted_name = null,submitted_email = null,submitted_phone = null,message = null
      where id = request.id;
  end if;
  perform private.crm_lock_authority();
  return request.id;
end
$$;

create or replace function private.crm_edit_opportunity(p_opportunity_id uuid,p_expected_revision bigint,p_owner_id uuid,p_vehicle_id uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  opportunity public.crm_opportunities;
  label text;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  select * into opportunity from public.crm_opportunities o where o.id = p_opportunity_id for update;
  if not found then raise no_data_found using message = 'CRM opportunity does not exist'; end if;
  perform private.crm_require_opportunity_available(opportunity.id);
  if opportunity.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM opportunity revision conflict';
  end if;
  if opportunity.closed_at is not null then
    raise object_not_in_prerequisite_state using message = 'CRM opportunity is closed';
  end if;
  if p_owner_id is not null then
    perform private.crm_require_assignee(p_owner_id);
  end if;
  label := opportunity.vehicle_label;
  if opportunity.vehicle_id is distinct from p_vehicle_id then
    if exists (select from public.crm_requests r where r.opportunity_id = opportunity.id
        and r.vehicle_label is not null and r.vehicle_id is distinct from p_vehicle_id) then
      raise check_violation using message = 'CRM opportunity vehicle conflicts with an accepted request';
    end if;
    label := private.crm_vehicle_label(p_vehicle_id);
  end if;
  update public.crm_opportunities set owner_id = p_owner_id, vehicle_id = p_vehicle_id, vehicle_label = label
    where id = opportunity.id returning revision into next_revision;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create or replace function private.crm_update_test_drive(p_request_id uuid,p_expected_revision bigint,p_status text,
  p_scheduled_at timestamptz) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  request public.crm_requests;
  opportunity public.crm_opportunities;
  drive public.crm_test_drives;
  slot_duration constant interval := interval '30 minutes';
  next_revision bigint;
begin
  perform private.crm_begin_write();
  select * into request from public.crm_requests r where r.id = p_request_id for update;
  if not found or request.kind <> 'test_drive' then raise no_data_found using message = 'CRM test-drive request does not exist'; end if;
  perform private.crm_require_request_available(request.id);
  if request.status <> 'accepted' then
    raise object_not_in_prerequisite_state using message = 'CRM test-drive requires an accepted request';
  end if;
  opportunity := private.crm_pipeline_opportunity(request.opportunity_id);
  select * into drive from public.crm_test_drives d where d.request_id = request.id for update;
  if not found then raise no_data_found using message = 'CRM test-drive details do not exist'; end if;
  if drive.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM test-drive revision conflict';
  end if;
  if drive.status in ('completed','cancelled') then
    raise object_not_in_prerequisite_state using message = 'CRM test-drive is closed';
  end if;
  if p_status = 'confirmed' then
    if opportunity.closed_at is not null or request.vehicle_id is null
       or request.vehicle_id is distinct from opportunity.vehicle_id then
      raise object_not_in_prerequisite_state using message = 'CRM test-drive requires an open opportunity and matching vehicle';
    end if;
    perform private.crm_scheduling_vehicle(request.vehicle_id,true);
    if p_scheduled_at is null or not isfinite(p_scheduled_at)
       or p_scheduled_at <= clock_timestamp() then
      raise check_violation using message = 'CRM test-drive requires a future time';
    end if;
    -- The common CRM write lock serializes all confirmations; the vehicle lock
    -- keeps catalogue availability valid until the booking transaction commits.
    if exists (
      select from public.crm_test_drives d join public.crm_requests r on r.id = d.request_id
      where r.vehicle_id = request.vehicle_id and d.request_id <> request.id and d.status in ('confirmed','completed')
        and d.scheduled_at > p_scheduled_at-slot_duration and d.scheduled_at < p_scheduled_at+slot_duration
    ) then raise exclusion_violation using message = 'CRM test-drive overlaps an occupied slot'; end if;
  elsif p_status = 'completed' then
    if drive.status <> 'confirmed' or drive.scheduled_at > clock_timestamp() then
      raise object_not_in_prerequisite_state using message = 'CRM test-drive is not yet realizable';
    end if;
  elsif p_status is distinct from 'cancelled' then
    raise check_violation using message = 'invalid CRM test-drive status';
  end if;
  if p_status <> 'confirmed' and p_scheduled_at is not null then
    raise check_violation using message = 'CRM test-drive time can only change on confirmation';
  end if;
  update public.crm_test_drives set status = p_status,
    scheduled_at = case when p_status = 'confirmed' then p_scheduled_at else drive.scheduled_at end
    where request_id = request.id returning revision into next_revision;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create or replace function private.crm_create_opportunity(p_operation_id uuid,p_contact_id uuid,p_vehicle_id uuid,p_origin text,
  p_owner_id uuid,p_allow_equivalent boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  receipt private.crm_scheduling_receipts;
  fingerprint bytea;
  label text;
  opportunity uuid;
begin
  if p_operation_id is null or p_origin is null or p_origin not in ('site','whatsapp','phone','email','walk_in','referral','other') then
    raise check_violation using message = 'invalid CRM opportunity command';
  end if;
  perform 1 from public.crm_contacts c where c.id = p_contact_id for update;
  if not found then raise no_data_found using message = 'CRM contact does not exist'; end if;
  perform private.crm_require_contact_available(p_contact_id);
  fingerprint := private.crm_scheduling_fingerprint(jsonb_build_array(p_contact_id,p_vehicle_id,p_origin,p_owner_id,
    coalesce(p_allow_equivalent,false)));
  select * into receipt from private.crm_scheduling_receipts r
    where r.actor_id = actor and r.operation_id = p_operation_id and r.command = 'opportunity';
  if found then
    perform private.crm_require_opportunity_available(receipt.opportunity_id);
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM operation ID already used with different data';
    end if;

    perform private.crm_lock_authority();
    return receipt.opportunity_id;
  end if;
  if p_vehicle_id is not null then label := private.crm_scheduling_vehicle(p_vehicle_id,false); end if;
  if p_owner_id is not null then perform private.crm_require_assignee(p_owner_id); end if;
  if p_allow_equivalent is not true and exists (
    select from public.crm_opportunities o where o.contact_id = p_contact_id and o.closed_at is null
      and not private.crm_opportunity_restricted(o.id)
      and o.vehicle_id is not distinct from p_vehicle_id and (p_vehicle_id is not null or o.vehicle_label is null)
  ) then raise unique_violation using message = 'CRM open equivalent opportunity requires explicit confirmation'; end if;
  insert into public.crm_opportunities (contact_id,vehicle_id,vehicle_label,origin,owner_id)
    values (p_contact_id,p_vehicle_id,label,p_origin,p_owner_id) returning id into opportunity;
  insert into private.crm_scheduling_receipts (actor_id,operation_id,command,fingerprint,opportunity_id)
    values (actor,p_operation_id,'opportunity',fingerprint,opportunity);
  perform private.crm_lock_authority();
  return opportunity;
end
$$;

-- The original migration grants SET ROLE without inheritance. Replace the
-- routine as its existing restricted owner and restore the schema ACL.
grant create on schema crm_intake to crm_intake_owner;
set local role crm_intake_owner;
create or replace function crm_intake.submit(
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

  -- Match the commercial transaction order before the vehicle row and request
  -- trigger. Privacy holds and commercial changes cannot race admission.
  perform pg_advisory_xact_lock(604522, 1);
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
reset role;
revoke create on schema crm_intake from crm_intake_owner;
