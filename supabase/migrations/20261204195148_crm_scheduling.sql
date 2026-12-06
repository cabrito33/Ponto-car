-- Idempotency receipts share the existing private HMAC key. They carry no free text.
create table private.crm_scheduling_receipts (
  actor_id uuid not null references public.staff_profiles(id) on delete cascade,
  operation_id uuid not null,
  command text not null check (command in ('task','opportunity')),
  fingerprint bytea not null,
  opportunity_id uuid not null references public.crm_opportunities(id) on delete cascade,
  task_id uuid references public.crm_tasks(id) on delete cascade,
  primary key (actor_id,operation_id,command),
  check ((task_id is not null) = (command = 'task'))
);
create index crm_scheduling_receipts_opportunity_idx on private.crm_scheduling_receipts (opportunity_id);
create index crm_scheduling_receipts_task_idx on private.crm_scheduling_receipts (task_id) where task_id is not null;
alter table private.crm_scheduling_receipts enable row level security;
revoke all on private.crm_scheduling_receipts from public, anon, authenticated, service_role;

create index crm_test_drives_occupied_slot_idx on public.crm_test_drives (scheduled_at,request_id)
  where status in ('confirmed','completed');
create index crm_opportunities_open_equivalent_idx on public.crm_opportunities (contact_id,vehicle_id)
  where closed_at is null;

alter table public.crm_events
  add column from_test_drive_status text check (from_test_drive_status in ('requested','confirmed','completed','cancelled')),
  add column to_test_drive_status text check (to_test_drive_status in ('requested','confirmed','completed','cancelled')),
  add column from_scheduled_at timestamptz,
  add column to_scheduled_at timestamptz,
  add column from_task_status text check (from_task_status in ('open','done','cancelled')),
  add column to_task_status text check (to_task_status in ('open','done','cancelled')),
  add column from_assignee_id uuid references public.staff_profiles(id) on delete set null,
  add column to_assignee_id uuid references public.staff_profiles(id) on delete set null,
  add constraint crm_events_test_drive_schedule_check check (
    num_nonnulls(from_test_drive_status,to_test_drive_status,from_scheduled_at,to_scheduled_at) = 0
    or (entity = 'test_drive' and action = 'updated' and from_test_drive_status is not null and to_test_drive_status is not null)
  ),
  add constraint crm_events_task_change_check check (
    num_nonnulls(from_task_status,to_task_status,from_assignee_id,to_assignee_id) = 0
    or (entity = 'task' and to_task_status is not null and
      ((action = 'created' and from_task_status is null and from_assignee_id is null)
       or (action = 'updated' and from_task_status is not null)))
  );
create index crm_events_from_assignee_idx on public.crm_events (from_assignee_id) where from_assignee_id is not null;
create index crm_events_to_assignee_idx on public.crm_events (to_assignee_id) where to_assignee_id is not null;

create function private.crm_audit_test_drive_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.crm_events (request_id,actor_id,entity,entity_id,action,occurred_at,
    from_test_drive_status,to_test_drive_status,from_scheduled_at,to_scheduled_at)
  values (new.request_id,(select id from public.staff_profiles where id = auth.uid()),
    'test_drive',new.request_id,'updated',clock_timestamp(),old.status,new.status,old.scheduled_at,new.scheduled_at);
  return null;
end
$$;
drop trigger crm_audit on public.crm_test_drives;
create trigger crm_audit after insert or delete on public.crm_test_drives
for each row execute function private.record_crm_event('test_drive');
create trigger crm_audit_update after update on public.crm_test_drives
for each row execute function private.crm_audit_test_drive_change();

create function private.crm_audit_task_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous_status text;
  previous_assignee uuid;
begin
  if tg_op = 'UPDATE' then
    previous_status := old.status;
    -- FK nullification can run after the old profile has already been deleted.
    select id into previous_assignee from public.staff_profiles where id = old.assignee_id;
  end if;
  insert into public.crm_events (opportunity_id,actor_id,entity,entity_id,action,occurred_at,
    from_task_status,to_task_status,from_assignee_id,to_assignee_id)
  values (new.opportunity_id,(select id from public.staff_profiles where id = auth.uid()),
    'task',new.id,case when tg_op = 'INSERT' then 'created' else 'updated' end,clock_timestamp(),
    previous_status,new.status,previous_assignee,new.assignee_id);
  return null;
end
$$;
drop trigger crm_audit on public.crm_tasks;
create trigger crm_audit after delete on public.crm_tasks
for each row execute function private.record_crm_event('task');
create trigger crm_audit_write after insert or update on public.crm_tasks
for each row execute function private.crm_audit_task_change();

create function private.crm_scheduling_fingerprint(p_payload jsonb) returns bytea
language sql stable set search_path = '' as $$
  select extensions.hmac(convert_to(p_payload::text,'UTF8'),k.key,'sha256')
  from private.crm_command_key k where k.singleton
$$;

create function private.crm_require_assignee(p_assignee_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  -- The enclosing command holds the photo membership lock from crm_begin_write.
  perform 1 from public.staff_profiles p join auth.users u on u.id = p.id
    where p.id = p_assignee_id and p.active and p.role = 'admin' and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= clock_timestamp())
      and not exists (select from private.photo_processors w where w.user_id = p.id)
    for share of u,p;
  if not found then raise check_violation using message = 'CRM assignee must be an active administrator'; end if;
end
$$;

create function private.crm_task_title(p_title text,p_due_at timestamptz) returns text
language plpgsql immutable set search_path = '' as $$
declare title text := nullif(btrim(p_title,E' \r\n\t'),'');
begin
  if title is null or char_length(title) > 120 or p_due_at is null or not isfinite(p_due_at) then
    raise check_violation using message = 'CRM task requires a valid title and due date';
  end if;
  return title;
end
$$;

create function private.crm_open_task(p_task_id uuid,p_expected_revision bigint) returns public.crm_tasks
language plpgsql set search_path = '' as $$
declare
  target uuid;
  opportunity public.crm_opportunities;
  task public.crm_tasks;
begin
  select t.opportunity_id into target from public.crm_tasks t where t.id = p_task_id;
  if not found then raise no_data_found using message = 'CRM task does not exist'; end if;
  opportunity := private.crm_pipeline_opportunity(target);
  select * into task from public.crm_tasks t where t.id = p_task_id and t.opportunity_id = target for update;
  if not found then raise no_data_found using message = 'CRM task does not exist'; end if;
  if task.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM task revision conflict';
  end if;
  if task.status <> 'open' or opportunity.closed_at is not null then
    raise object_not_in_prerequisite_state using message = 'CRM task or opportunity is closed';
  end if;
  return task;
end
$$;

create function private.crm_scheduling_vehicle(p_vehicle_id uuid,p_require_available boolean) returns text
language plpgsql set search_path = '' as $$
declare vehicle public.vehicles;
begin
  -- FOR SHARE conflicts with catalogue changes to estado and publication.
  select * into vehicle from public.vehicles v where v.id = p_vehicle_id for share;
  if not found then raise foreign_key_violation using message = 'CRM vehicle does not exist'; end if;
  if vehicle.publication = 'archived' or
     (p_require_available and (vehicle.publication <> 'published' or vehicle.estado <> 'Disponível')) then
    raise object_not_in_prerequisite_state using message = 'CRM vehicle is unavailable';
  end if;
  return left(concat_ws(' ',vehicle.marca,vehicle.modelo,vehicle.ano),300);
end
$$;

create function private.crm_create_task(p_operation_id uuid,p_opportunity_id uuid,p_expected_revision bigint,
  p_kind text,p_title text,p_due_at timestamptz,p_assignee_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  opportunity public.crm_opportunities;
  receipt private.crm_scheduling_receipts;
  title text;
  fingerprint bytea;
  task uuid;
begin
  opportunity := private.crm_pipeline_opportunity(p_opportunity_id);
  title := private.crm_task_title(p_title,p_due_at);
  if p_operation_id is null or p_kind is null or p_kind not in ('follow_up','review_trade_in','schedule_test_drive','other') then
    raise check_violation using message = 'invalid CRM task command';
  end if;
  fingerprint := private.crm_scheduling_fingerprint(jsonb_build_array(opportunity.id,p_kind,title,
    extract(epoch from p_due_at),p_assignee_id));
  select * into receipt from private.crm_scheduling_receipts r
    where r.actor_id = actor and r.operation_id = p_operation_id and r.command = 'task';
  if found then
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM operation ID already used with different data';
    end if;
    perform private.crm_lock_authority();
    return receipt.task_id;
  end if;
  if opportunity.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM opportunity revision conflict';
  end if;
  if opportunity.closed_at is not null then
    raise object_not_in_prerequisite_state using message = 'CRM opportunity is closed';
  end if;
  perform private.crm_require_assignee(p_assignee_id);
  insert into public.crm_tasks (opportunity_id,kind,title,due_at,assignee_id)
    values (opportunity.id,p_kind,title,p_due_at,p_assignee_id) returning id into task;
  insert into private.crm_scheduling_receipts (actor_id,operation_id,command,fingerprint,opportunity_id,task_id)
    values (actor,p_operation_id,'task',fingerprint,opportunity.id,task);
  perform private.crm_lock_authority();
  return task;
end
$$;

create function private.crm_edit_task(p_task_id uuid,p_expected_revision bigint,p_title text,p_due_at timestamptz,
  p_assignee_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  task public.crm_tasks;
  clean_title text;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  task := private.crm_open_task(p_task_id,p_expected_revision);
  clean_title := private.crm_task_title(p_title,p_due_at);
  perform private.crm_require_assignee(p_assignee_id);
  update public.crm_tasks set title = clean_title,due_at = p_due_at,assignee_id = p_assignee_id
    where id = task.id returning revision into next_revision;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create function private.crm_resolve_task(p_task_id uuid,p_expected_revision bigint,p_status text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  task public.crm_tasks;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  task := private.crm_open_task(p_task_id,p_expected_revision);
  if p_status is null or p_status not in ('done','cancelled') then
    raise check_violation using message = 'invalid CRM task resolution';
  end if;
  update public.crm_tasks set status = p_status,resolved_at = clock_timestamp()
    where id = task.id returning revision into next_revision;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create function private.crm_update_test_drive(p_request_id uuid,p_expected_revision bigint,p_status text,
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

create function private.crm_create_opportunity(p_operation_id uuid,p_contact_id uuid,p_vehicle_id uuid,p_origin text,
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
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM operation ID already used with different data';
    end if;
    perform private.crm_require_opportunity_available(receipt.opportunity_id);
    perform private.crm_lock_authority();
    return receipt.opportunity_id;
  end if;
  if p_vehicle_id is not null then label := private.crm_scheduling_vehicle(p_vehicle_id,false); end if;
  if p_owner_id is not null then perform private.crm_require_assignee(p_owner_id); end if;
  if p_allow_equivalent is not true and exists (
    select from public.crm_opportunities o where o.contact_id = p_contact_id and o.closed_at is null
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

create function public.crm_create_task(p_operation_id uuid,p_opportunity_id uuid,p_expected_revision bigint,p_kind text,p_title text,p_due_at timestamptz,p_assignee_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
  select private.crm_create_task(p_operation_id,p_opportunity_id,p_expected_revision,p_kind,p_title,p_due_at,p_assignee_id)
$$;

create function public.crm_edit_task(p_task_id uuid,p_expected_revision bigint,p_title text,p_due_at timestamptz,p_assignee_id uuid) returns bigint
language sql security invoker set search_path = '' as $$
  select private.crm_edit_task(p_task_id,p_expected_revision,p_title,p_due_at,p_assignee_id)
$$;

create function public.crm_resolve_task(p_task_id uuid,p_expected_revision bigint,p_status text) returns bigint
language sql security invoker set search_path = '' as $$
  select private.crm_resolve_task(p_task_id,p_expected_revision,p_status)
$$;

create function public.crm_update_test_drive(p_request_id uuid,p_expected_revision bigint,p_status text,p_scheduled_at timestamptz) returns bigint
language sql security invoker set search_path = '' as $$
  select private.crm_update_test_drive(p_request_id,p_expected_revision,p_status,p_scheduled_at)
$$;

create function public.crm_create_opportunity(p_operation_id uuid,p_contact_id uuid,p_vehicle_id uuid,p_origin text,p_owner_id uuid,p_allow_equivalent boolean) returns uuid
language sql security invoker set search_path = '' as $$
  select private.crm_create_opportunity(p_operation_id,p_contact_id,p_vehicle_id,p_origin,p_owner_id,p_allow_equivalent)
$$;

revoke all on function private.crm_audit_test_drive_change(),private.crm_audit_task_change(),private.crm_scheduling_fingerprint(jsonb),
  private.crm_require_assignee(uuid),private.crm_task_title(text,timestamptz),private.crm_open_task(uuid,bigint),
  private.crm_scheduling_vehicle(uuid,boolean) from public, anon, authenticated, service_role;
revoke all on function
  public.crm_create_task(uuid,uuid,bigint,text,text,timestamptz,uuid),
  private.crm_create_task(uuid,uuid,bigint,text,text,timestamptz,uuid),
  public.crm_edit_task(uuid,bigint,text,timestamptz,uuid),
  private.crm_edit_task(uuid,bigint,text,timestamptz,uuid),
  public.crm_resolve_task(uuid,bigint,text),
  private.crm_resolve_task(uuid,bigint,text),
  public.crm_update_test_drive(uuid,bigint,text,timestamptz),
  private.crm_update_test_drive(uuid,bigint,text,timestamptz),
  public.crm_create_opportunity(uuid,uuid,uuid,text,uuid,boolean),
  private.crm_create_opportunity(uuid,uuid,uuid,text,uuid,boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.crm_create_task(uuid,uuid,bigint,text,text,timestamptz,uuid),
  private.crm_create_task(uuid,uuid,bigint,text,text,timestamptz,uuid),
  public.crm_edit_task(uuid,bigint,text,timestamptz,uuid),
  private.crm_edit_task(uuid,bigint,text,timestamptz,uuid),
  public.crm_resolve_task(uuid,bigint,text),
  private.crm_resolve_task(uuid,bigint,text),
  public.crm_update_test_drive(uuid,bigint,text,timestamptz),
  private.crm_update_test_drive(uuid,bigint,text,timestamptz),
  public.crm_create_opportunity(uuid,uuid,uuid,text,uuid,boolean),
  private.crm_create_opportunity(uuid,uuid,uuid,text,uuid,boolean)
  to authenticated;
