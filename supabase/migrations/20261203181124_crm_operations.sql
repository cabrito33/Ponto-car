-- CRM commands are private SECURITY DEFINER bodies behind narrow API wrappers.
create extension if not exists pgcrypto with schema extensions;

create table private.crm_command_key (
  singleton boolean primary key default true check (singleton),
  key bytea not null
);
insert into private.crm_command_key (key) values (extensions.gen_random_bytes(32));

create table private.crm_manual_receipts (
  actor_id uuid not null references public.staff_profiles(id) on delete cascade,
  operation_id uuid not null,
  fingerprint bytea not null,
  contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  opportunity_id uuid not null references public.crm_opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (actor_id, operation_id)
);
create index crm_manual_receipts_contact_idx on private.crm_manual_receipts (contact_id);
create index crm_manual_receipts_opportunity_idx on private.crm_manual_receipts (opportunity_id);
create table private.crm_acceptance_intents (
  request_id uuid primary key references public.crm_requests(id) on delete cascade,
  contact_selected boolean not null,
  opportunity_selected boolean not null,
  allow_shared boolean not null
);
alter table private.crm_command_key enable row level security;
alter table private.crm_manual_receipts enable row level security;
alter table private.crm_acceptance_intents enable row level security;
revoke all on private.crm_command_key, private.crm_manual_receipts, private.crm_acceptance_intents
  from public, anon, authenticated, service_role;

alter table public.crm_events add column shared_channel_confirmed boolean not null default false
  check (not shared_channel_confirmed or (entity = 'contact' and action in ('created','updated')));

create index crm_contact_points_candidate_idx on public.crm_contact_points
  (kind, (case when kind = 'email' then lower(normalized_value) else normalized_value end), contact_id);

create function private.crm_lock_authority() returns uuid
language plpgsql set search_path = '' as $$
declare
  actor uuid := auth.uid();
  session_claim text := auth.jwt()->>'session_id';
begin
  if actor is null or auth.jwt()->>'aal' is distinct from 'aal2'
     or session_claim is null or session_claim !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise insufficient_privilege using message = 'CRM AAL2 required';
  end if;
  -- After waiting for a writer, checks must use a fresh statement snapshot.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise feature_not_supported using message = 'CRM commands require READ COMMITTED';
  end if;
  perform 1 from auth.users u where u.id = actor and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= clock_timestamp()) for share;
  if not found then raise insufficient_privilege using message = 'CRM AAL2 required'; end if;
  perform 1 from auth.sessions s where s.id = session_claim::uuid and s.user_id = actor
    and s.aal = 'aal2' and (s.not_after is null or s.not_after > clock_timestamp()) for share;
  if not found then raise insufficient_privilege using message = 'CRM AAL2 required'; end if;
  perform 1 from public.staff_profiles p where p.id = actor and p.active and p.role = 'admin' for share;
  if not found then raise insufficient_privilege using message = 'CRM AAL2 required'; end if;
  -- Membership can be absent, so a row lock alone cannot prevent an insertion.
  lock table private.photo_processors in share mode;
  if not private.is_crm_admin() or not exists (
    select from auth.sessions s where s.id = session_claim::uuid
      and (s.not_after is null or s.not_after > clock_timestamp())
  ) then raise insufficient_privilege using message = 'CRM AAL2 required'; end if;
  return actor;
end
$$;

create function private.crm_begin_write() returns uuid
language plpgsql set search_path = '' as $$
begin
  perform private.crm_lock_authority();
  perform pg_advisory_xact_lock(604522, 1);
  lock table private.crm_contact_holds, private.crm_request_holds in share mode;
  return private.crm_lock_authority();
end
$$;

create function private.crm_contact_input(p_name text, p_email text, p_phone text, p_require_name boolean)
returns table (clean_name text, clean_email text, clean_phone text)
language plpgsql immutable set search_path = '' as $$
begin
  clean_name := nullif(btrim(p_name, E' \t\r\n'), '');
  clean_email := nullif(btrim(p_email, E' \t\r\n'), '');
  clean_phone := nullif(btrim(p_phone, E' \t\r\n'), '');
  if (p_require_name and clean_name is null) or char_length(clean_name) > 120
    or (clean_email is null and clean_phone is null)
    or char_length(clean_email) > 254 or char_length(clean_phone) > 32 then
    raise check_violation using message = 'invalid CRM name or contact channel';
  end if;
  if clean_email is not null then
    if clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
      raise check_violation using message = 'invalid CRM email';
    end if;
    clean_email := split_part(clean_email, '@', 1) || '@' || lower(split_part(clean_email, '@', 2));
  end if;
  if clean_phone is not null then
    clean_phone := regexp_replace(clean_phone, '[ ().-]', '', 'g');
    if clean_phone !~ '^\+[1-9][0-9]{1,14}$' then
      raise check_violation using message = 'CRM phone requires an international prefix';
    end if;
  end if;
  return next;
end
$$;

create function private.crm_channel_matches(p_email text,p_phone text)
returns table (contact_id uuid, email_match boolean, phone_match boolean)
language sql stable set search_path = '' as $$
  select cp.contact_id, bool_or(cp.kind = 'email'), bool_or(cp.kind = 'phone')
  from public.crm_contact_points cp
  where (cp.kind, case when cp.kind = 'email' then lower(cp.normalized_value) else cp.normalized_value end)
        in (('email', lower(p_email)), ('phone', p_phone))
  group by cp.contact_id
$$;

create function private.crm_require_contact_available(p_contact uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select from private.crm_contact_holds h where h.contact_id = p_contact) then
    raise object_not_in_prerequisite_state using message = 'CRM conservation hold';
  end if;
end
$$;

create function private.crm_check_shared(p_email text,p_phone text,p_contact uuid,p_allow_shared boolean) returns boolean
language plpgsql set search_path = '' as $$
declare shared boolean;
begin
  if exists (select from private.crm_channel_matches(p_email,p_phone) m
       join private.crm_contact_holds h using (contact_id) where m.contact_id is distinct from p_contact) then
    raise object_not_in_prerequisite_state using message = 'CRM conservation hold';
  end if;
  select exists (select from private.crm_channel_matches(p_email,p_phone) m
    where m.contact_id is distinct from p_contact) into shared;
  if shared and p_allow_shared is not true then
    raise unique_violation using message = 'CRM contact candidate requires an explicit decision';
  end if;
  return shared;
end
$$;

create function private.crm_require_opportunity_available(p_opportunity uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from public.crm_requests r join private.crm_request_holds h on h.request_id = r.id
    where r.opportunity_id = p_opportunity
  ) then raise object_not_in_prerequisite_state using message = 'CRM conservation hold'; end if;
end
$$;

create function private.crm_log_shared(p_contact uuid,p_action text) returns void
language sql set search_path = '' as $$
  insert into public.crm_events (contact_id, actor_id, entity, entity_id, action, shared_channel_confirmed)
  values (p_contact, auth.uid(), 'contact', p_contact, p_action, true)
$$;

create function private.crm_add_contact(p_name text,p_email text,p_phone text,p_allow_shared boolean) returns uuid
language plpgsql set search_path = '' as $$
declare
  contact uuid;
  shared boolean := private.crm_check_shared(p_email,p_phone,null,p_allow_shared);
begin
  insert into public.crm_contacts (name) values (p_name) returning id into contact;
  insert into public.crm_contact_points (contact_id,kind,normalized_value)
    select contact, v.kind, v.value from (values ('email',p_email), ('phone',p_phone)) v(kind,value)
    where v.value is not null;
  if shared then perform private.crm_log_shared(contact,'created'); end if;
  return contact;
end
$$;

create function private.crm_vehicle_label(p_vehicle uuid) returns text
language plpgsql set search_path = '' as $$
declare label text;
begin
  if p_vehicle is null then return null; end if;
  select left(concat_ws(' ',v.marca,v.modelo,v.ano), 300) into label
  from public.vehicles v where v.id = p_vehicle for share;
  if not found then raise foreign_key_violation using message = 'CRM vehicle does not exist'; end if;
  return label;
end
$$;

create function private.crm_result(p_contact uuid,p_opportunity uuid) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('contact_id',p_contact,'opportunity_id',p_opportunity)
$$;

create function private.crm_find_contacts(p_email text,p_phone text) returns jsonb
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
    where not exists (select from private.crm_contact_holds h where h.contact_id = m.contact_id)
    order by m.contact_id limit 25
  ) candidate;
  perform private.crm_lock_authority();
  return result;
end
$$;

create function private.crm_create_manual(p_operation_id uuid,p_name text,p_email text,p_phone text,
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
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM operation ID already used with different data';
    end if;
    perform private.crm_require_contact_available(receipt.contact_id);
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

create function private.crm_accept_request(p_request_id uuid,p_contact_id uuid,p_opportunity_id uuid,p_allow_shared boolean) returns jsonb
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
  if exists (select from private.crm_request_holds h where h.request_id = request.id) then
    raise object_not_in_prerequisite_state using message = 'CRM conservation hold';
  end if;
  if target is not null and contact is null then
    raise check_violation using message = 'select the contact explicitly for an existing opportunity';
  end if;
  if request.status = 'accepted' then
    select * into strict opportunity from public.crm_opportunities o where o.id = request.opportunity_id;
    perform private.crm_require_contact_available(opportunity.contact_id);
    perform private.crm_require_opportunity_available(opportunity.id);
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
  if exists (select from private.crm_channel_matches(input.clean_email,input.clean_phone) m
      join private.crm_contact_holds h using (contact_id)) then
    raise object_not_in_prerequisite_state using message = 'CRM conservation hold';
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
  if target is null then
    insert into public.crm_opportunities (contact_id,origin,vehicle_id,vehicle_label,owner_id)
      values (contact,request.origin,request.vehicle_id,request.vehicle_label,actor) returning id into target;
  else
    select * into opportunity from public.crm_opportunities o where o.id = target for update;
    if not found or opportunity.contact_id <> contact or opportunity.closed_at is not null
       or (request.vehicle_id is not null and opportunity.vehicle_id is distinct from request.vehicle_id) then
      raise check_violation using message = 'CRM request and opportunity are incompatible';
    end if;
    perform private.crm_require_opportunity_available(target);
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

create function private.crm_reject_request(p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  request public.crm_requests;
begin
  select * into request from public.crm_requests r where r.id = p_request_id for update;
  if not found then raise no_data_found using message = 'CRM request does not exist'; end if;
  if exists (select from private.crm_request_holds h where h.request_id = request.id) then
    raise object_not_in_prerequisite_state using message = 'CRM conservation hold';
  end if;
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

create function private.crm_edit_contact(p_contact_id uuid,p_expected_revision bigint,p_name text,p_email text,
  p_phone text,p_allow_shared boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  contact public.crm_contacts;
  input record;
  changed_email text;
  changed_phone text;
  shared boolean;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  select * into contact from public.crm_contacts c where c.id = p_contact_id for update;
  if not found then raise no_data_found using message = 'CRM contact does not exist'; end if;
  perform private.crm_require_contact_available(contact.id);
  if contact.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM contact revision conflict';
  end if;
  select * into input from private.crm_contact_input(p_name,p_email,p_phone,true);
  if not exists (select from private.crm_channel_matches(input.clean_email,null) m where m.contact_id = contact.id) then
    changed_email := input.clean_email;
  end if;
  if not exists (select from private.crm_channel_matches(null,input.clean_phone) m where m.contact_id = contact.id) then
    changed_phone := input.clean_phone;
  end if;
  shared := private.crm_check_shared(changed_email,changed_phone,contact.id,p_allow_shared);

  update public.crm_contacts set name = input.clean_name where id = contact.id returning revision into next_revision;
  delete from public.crm_contact_points cp where cp.contact_id = contact.id
    and cp.normalized_value is distinct from case cp.kind when 'email' then input.clean_email else input.clean_phone end;
  insert into public.crm_contact_points (contact_id,kind,normalized_value)
    select contact.id,v.kind,v.value from (values ('email',input.clean_email), ('phone',input.clean_phone)) v(kind,value)
    where v.value is not null on conflict (contact_id,kind,normalized_value) do nothing;
  if shared then perform private.crm_log_shared(contact.id,'updated'); end if;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create function private.crm_edit_opportunity(p_opportunity_id uuid,p_expected_revision bigint,p_owner_id uuid,p_vehicle_id uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  opportunity public.crm_opportunities;
  label text;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  select * into opportunity from public.crm_opportunities o where o.id = p_opportunity_id for update;
  if not found then raise no_data_found using message = 'CRM opportunity does not exist'; end if;
  perform private.crm_require_contact_available(opportunity.contact_id);
  if opportunity.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM opportunity revision conflict';
  end if;
  perform private.crm_require_opportunity_available(opportunity.id);
  if opportunity.closed_at is not null then
    raise object_not_in_prerequisite_state using message = 'CRM opportunity is closed';
  end if;
  if p_owner_id is not null then
    perform 1 from public.staff_profiles p where p.id = p_owner_id and p.active and p.role = 'admin'
      and not exists (select from private.photo_processors w where w.user_id = p.id) for share;
    if not found then raise check_violation using message = 'CRM owner must be an active administrator'; end if;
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

create function public.crm_find_contacts(p_email text,p_phone text) returns jsonb
language sql security invoker set search_path = '' as $$ select private.crm_find_contacts(p_email,p_phone) $$;
create function public.crm_create_manual(p_operation_id uuid,p_name text,p_email text,p_phone text,
  p_origin text,p_vehicle_id uuid,p_allow_shared boolean) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.crm_create_manual(p_operation_id,p_name,p_email,p_phone,p_origin,p_vehicle_id,p_allow_shared)
$$;
create function public.crm_accept_request(p_request_id uuid,p_contact_id uuid,p_opportunity_id uuid,p_allow_shared boolean) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.crm_accept_request(p_request_id,p_contact_id,p_opportunity_id,p_allow_shared)
$$;
create function public.crm_reject_request(p_request_id uuid) returns uuid
language sql security invoker set search_path = '' as $$ select private.crm_reject_request(p_request_id) $$;
create function public.crm_edit_contact(p_contact_id uuid,p_expected_revision bigint,p_name text,p_email text,
  p_phone text,p_allow_shared boolean) returns bigint
language sql security invoker set search_path = '' as $$
  select private.crm_edit_contact(p_contact_id,p_expected_revision,p_name,p_email,p_phone,p_allow_shared)
$$;
create function public.crm_edit_opportunity(p_opportunity_id uuid,p_expected_revision bigint,p_owner_id uuid,p_vehicle_id uuid)
returns bigint language sql security invoker set search_path = '' as $$
  select private.crm_edit_opportunity(p_opportunity_id,p_expected_revision,p_owner_id,p_vehicle_id)
$$;

do $$
declare
  f record;
begin
  for f in select p.oid::regprocedure as signature, p.proname
    from pg_proc p where p.pronamespace in ('public'::regnamespace,'private'::regnamespace)
      and p.proname in ('crm_lock_authority','crm_begin_write','crm_contact_input','crm_channel_matches',
        'crm_require_contact_available','crm_require_opportunity_available','crm_check_shared','crm_log_shared','crm_add_contact','crm_vehicle_label','crm_result',
        'crm_find_contacts','crm_create_manual','crm_accept_request','crm_reject_request','crm_edit_contact','crm_edit_opportunity')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role',f.signature);
    if f.proname in ('crm_find_contacts','crm_create_manual','crm_accept_request','crm_reject_request',
        'crm_edit_contact','crm_edit_opportunity') then
      execute format('grant execute on function %s to authenticated',f.signature);
    end if;
  end loop;
end
$$;
