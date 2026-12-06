begin;
set local search_path = public, extensions;
select no_plan();

select ok(has_function_privilege('crm_public_intake', 'crm_intake.submit(jsonb,bytea,bytea,bytea,bytea,bytea)', 'EXECUTE'),
  'dedicated login can submit');
select ok(not has_schema_privilege('crm_public_intake', 'private', 'USAGE'), 'no internal schema access');
select ok(not has_schema_privilege('anon', 'crm_intake', 'USAGE')
  and not has_schema_privilege('authenticated', 'crm_intake', 'USAGE'), 'intake is unavailable through Data API roles');
select is((select count(*)::integer from pg_roles where rolname = 'crm_public_intake' and rolcanlogin
  and not rolsuper and not rolbypassrls and not rolinherit and not rolcreaterole and not rolcreatedb),
  1, 'dedicated login is unprivileged');
select is((select count(*)::integer from pg_auth_members where member = 'crm_public_intake'::regrole),
  0, 'dedicated login has no role membership');
select is((select count(*)::integer from pg_roles where rolname = 'crm_intake_owner'
  and not rolcanlogin and not rolsuper and not rolbypassrls), 1, 'definer owner is subject to RLS');
select is((select count(*)::integer from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private', 'crm_intake') and c.relkind in ('r','v','m','p')
  and (has_table_privilege('crm_public_intake', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    or has_any_column_privilege('crm_public_intake', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))),
  0, 'dedicated login has no direct table or view privileges');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public','private','crm_intake') and has_schema_privilege('crm_public_intake', n.oid, 'USAGE')
    and has_function_privilege('crm_public_intake', p.oid, 'EXECUTE')
    and p.oid <> 'crm_intake.submit(jsonb,bytea,bytea,bytea,bytea,bytea)'::regprocedure),
  0, 'submission is the only accessible application function');

grant crm_public_intake to current_user with set true, inherit false;
set local role crm_public_intake;
select outcome as intake_result from crm_intake.submit(
  '{"kind":"general","name":"Pessoa Fictícia","email":"teste@example.invalid"}',
  decode(repeat('11',32),'hex'), decode(repeat('22',32),'hex'), decode(repeat('33',32),'hex'),
  decode(repeat('44',32),'hex'), null
) \gset
reset role;
select is(:'intake_result'::text, 'received'::text, 'dedicated login can make a real pending submission');
select is((select count(*)::integer from public.crm_requests where submitted_email = 'teste@example.invalid'
  and status = 'pending' and entry_point = 'contact' and origin = 'site' and opportunity_id is null),
  1, 'request stored in the triage queue');
select is((select count(*)::integer from public.crm_events e join public.crm_requests r on r.id = e.request_id
  where r.submitted_email = 'teste@example.invalid' and e.actor_id is null and e.action = 'created'),
  1, 'existing audit records an intake without a staff actor');

insert into public.crm_contacts(id,name)
values ('30000000-0000-4000-8000-000000000033','Contacto fictício restrito');
insert into public.crm_contact_points(contact_id,kind,normalized_value)
values ('30000000-0000-4000-8000-000000000033','email','restrito@example.invalid');
insert into private.crm_contact_holds(contact_id,case_ref,review_at)
values ('30000000-0000-4000-8000-000000000033','QA',now());
set local role crm_public_intake;
select outcome as intake_restricted from crm_intake.submit(
  '{"kind":"general","name":"Pessoa Fictícia","email":"RESTRITO@example.invalid"}',
  decode(repeat('55',32),'hex'), decode(repeat('66',32),'hex'), decode(repeat('33',32),'hex'),
  decode(repeat('77',32),'hex'), null
) \gset
reset role;
select is(:'intake_restricted'::text, :'intake_result'::text, 'restricted match has the standard public response');
select is((select count(*) from private.crm_request_holds h join public.crm_requests r on r.id = h.request_id
  where r.submitted_email = 'RESTRITO@example.invalid' and h.restrict_processing),
  1::bigint, 'restricted intake is held atomically');

select * from finish();
rollback;
