-- Receipts keep a keyed fingerprint, never a copy of the interaction body.
create table private.crm_interaction_receipts (
  actor_id uuid not null references public.staff_profiles(id) on delete cascade,
  operation_id uuid not null,
  fingerprint bytea not null,
  interaction_id uuid not null unique references public.crm_interactions(id) on delete cascade,
  opportunity_revision bigint not null check (opportunity_revision between 1 and 9007199254740991),
  primary key (actor_id, operation_id)
);
alter table private.crm_interaction_receipts enable row level security;
revoke all on private.crm_interaction_receipts from public, anon, authenticated, service_role;

create index crm_interactions_effective_idx on public.crm_interactions (opportunity_id, occurred_at)
  where outcome = 'reached' and kind in ('call','email','whatsapp','visit')
    and direction in ('inbound','outbound');

-- Called after crm_begin_write has locked authority and the conservation tables.
create function private.crm_pipeline_opportunity(p_opportunity_id uuid) returns public.crm_opportunities
language plpgsql set search_path = '' as $$
declare
  opportunity public.crm_opportunities;
begin
  select * into opportunity from public.crm_opportunities o where o.id = p_opportunity_id for update;
  if not found then raise no_data_found using message = 'CRM opportunity does not exist'; end if;
  perform private.crm_require_contact_available(opportunity.contact_id);
  perform private.crm_require_opportunity_available(opportunity.id);
  return opportunity;
end
$$;

create function private.crm_transition_opportunity(p_opportunity_id uuid,p_expected_revision bigint,
  p_stage text,p_loss_reason text,p_confirm_won boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  opportunity public.crm_opportunities;
  contacted_at timestamptz;
  closed_time timestamptz;
  next_revision bigint;
begin
  perform private.crm_begin_write();
  opportunity := private.crm_pipeline_opportunity(p_opportunity_id);
  if opportunity.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM opportunity revision conflict';
  end if;
  if opportunity.stage in ('won','lost') then
    raise object_not_in_prerequisite_state using message = 'CRM opportunity is closed';
  end if;
  if not coalesce(p_stage = 'lost' or case opportunity.stage
    when 'new' then p_stage = 'contacted'
    when 'contacted' then p_stage in ('negotiating','proposal')
    when 'negotiating' then p_stage = 'proposal'
    when 'proposal' then p_stage in ('negotiating','won')
    else false
  end,false) then
    raise check_violation using message = 'invalid CRM stage transition';
  end if;
  if p_stage = 'lost' then
    if p_loss_reason is null or p_loss_reason not in ('no_response','no_interest','price','unavailable','other') then
      raise check_violation using message = 'CRM loss requires a valid reason';
    end if;
  elsif p_loss_reason is not null then
    raise check_violation using message = 'CRM loss reason is only valid for a lost opportunity';
  end if;
  if coalesce(p_confirm_won,false) is distinct from (p_stage = 'won') then
    raise check_violation using message = 'CRM explicit sale confirmation is required for won only';
  end if;

  contacted_at := opportunity.first_contacted_at;
  if p_stage = 'contacted' then
    select min(i.occurred_at) into contacted_at
    from public.crm_interactions i where i.opportunity_id = opportunity.id
      and i.outcome = 'reached' and i.kind in ('call','email','whatsapp','visit')
      and i.direction in ('inbound','outbound')
      and i.occurred_at >= opportunity.created_at and i.occurred_at <= clock_timestamp();
    if contacted_at is null then
      raise check_violation using message = 'CRM effective contact interaction required';
    end if;
  end if;
  if p_stage in ('won','lost') then closed_time := clock_timestamp(); end if;

  update public.crm_opportunities set stage = p_stage,first_contacted_at = contacted_at,
    closed_at = closed_time,loss_reason = p_loss_reason
    where id = opportunity.id returning revision into next_revision;
  if closed_time is not null then
    update public.crm_tasks set status = 'cancelled',resolved_at = closed_time
      where opportunity_id = opportunity.id and status = 'open';
  end if;
  perform private.crm_lock_authority();
  return next_revision;
end
$$;

create function private.crm_record_interaction(p_operation_id uuid,p_opportunity_id uuid,p_expected_revision bigint,
  p_kind text,p_direction text,p_outcome text,p_body text,p_occurred_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.crm_begin_write();
  opportunity public.crm_opportunities;
  body text;
  fingerprint bytea;
  receipt private.crm_interaction_receipts;
  interaction uuid;
  next_revision bigint;
begin
  opportunity := private.crm_pipeline_opportunity(p_opportunity_id);
  if p_operation_id is null or p_kind is null or p_direction is null
    or p_occurred_at is null or not isfinite(p_occurred_at)
    or p_occurred_at < opportunity.created_at or p_occurred_at > clock_timestamp()
    or char_length(p_body) > 2000 then
    raise check_violation using message = 'invalid CRM interaction input';
  end if;
  body := nullif(btrim(p_body, E' \t\r\n'), '');
  if p_kind = 'note' then
    if p_direction <> 'internal' or p_outcome is not null or body is null then
      raise check_violation using message = 'CRM note requires internal direction and content, without outcome';
    end if;
  elsif p_kind not in ('call','email','whatsapp','visit') or p_direction not in ('inbound','outbound')
    or p_outcome is null or p_outcome not in ('reached','attempted') then
    raise check_violation using message = 'invalid CRM commercial interaction kind, direction or outcome';
  end if;

  select extensions.hmac(convert_to(jsonb_build_array(opportunity.id,p_kind,p_direction,p_outcome,
    body,extract(epoch from p_occurred_at))::text,'UTF8'),k.key,'sha256')
    into strict fingerprint from private.crm_command_key k where k.singleton;
  select * into receipt from private.crm_interaction_receipts r
    where r.actor_id = actor and r.operation_id = p_operation_id;
  if found then
    if receipt.fingerprint <> fingerprint then
      raise unique_violation using message = 'CRM interaction operation ID already used with different data';
    end if;
    perform private.crm_lock_authority();
    return jsonb_build_object('interaction_id',receipt.interaction_id,'revision',receipt.opportunity_revision);
  end if;
  if opportunity.revision is distinct from p_expected_revision then
    raise serialization_failure using message = 'CRM opportunity revision conflict';
  end if;

  insert into public.crm_interactions (opportunity_id,actor_id,kind,direction,outcome,body,occurred_at)
    values (opportunity.id,actor,p_kind,p_direction,p_outcome,body,p_occurred_at) returning id into interaction;
  next_revision := opportunity.revision;
  if p_outcome = 'reached' and (opportunity.closed_at is null or p_occurred_at <= opportunity.closed_at)
    and (opportunity.first_contacted_at is null or p_occurred_at < opportunity.first_contacted_at) then
    update public.crm_opportunities set first_contacted_at = p_occurred_at
      where id = opportunity.id returning revision into next_revision;
  end if;
  insert into private.crm_interaction_receipts (actor_id,operation_id,fingerprint,interaction_id,opportunity_revision)
    values (actor,p_operation_id,fingerprint,interaction,next_revision);
  perform private.crm_lock_authority();
  return jsonb_build_object('interaction_id',interaction,'revision',next_revision);
end
$$;

create function public.crm_transition_opportunity(p_opportunity_id uuid,p_expected_revision bigint,
  p_stage text,p_loss_reason text,p_confirm_won boolean) returns bigint
language sql security invoker set search_path = '' as $$
  select private.crm_transition_opportunity(p_opportunity_id,p_expected_revision,p_stage,p_loss_reason,p_confirm_won)
$$;

create function public.crm_record_interaction(p_operation_id uuid,p_opportunity_id uuid,p_expected_revision bigint,
  p_kind text,p_direction text,p_outcome text,p_body text,p_occurred_at timestamptz) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.crm_record_interaction(p_operation_id,p_opportunity_id,p_expected_revision,
    p_kind,p_direction,p_outcome,p_body,p_occurred_at)
$$;

revoke all on function private.crm_pipeline_opportunity(uuid) from public, anon, authenticated, service_role;
revoke all on function public.crm_transition_opportunity(uuid,bigint,text,text,boolean),
  private.crm_transition_opportunity(uuid,bigint,text,text,boolean),
  public.crm_record_interaction(uuid,uuid,bigint,text,text,text,text,timestamptz),
  private.crm_record_interaction(uuid,uuid,bigint,text,text,text,text,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.crm_transition_opportunity(uuid,bigint,text,text,boolean),
  private.crm_transition_opportunity(uuid,bigint,text,text,boolean),
  public.crm_record_interaction(uuid,uuid,bigint,text,text,text,text,timestamptz),
  private.crm_record_interaction(uuid,uuid,bigint,text,text,text,text,timestamptz)
  to authenticated;
