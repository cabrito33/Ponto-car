begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
select has_table('public', 'crm_contacts', 'o esquema CRM foi instalado');

-- ID de perfil, papel e sessão são fictícios. Os claims são injetados
-- pelo operador do teste para exercer o mesmo papel PostgreSQL da Data API.
insert into auth.users (id, email)
select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       'crm-test-' || n || '@example.test'
from generate_series(1, 6) n;
insert into public.staff_profiles (id, name, role, active)
select id, 'Fixture CRM', case when email like 'crm-test-1@%' then 'staff' else 'admin' end,
       email not like 'crm-test-4@%'
from auth.users where email like 'crm-test-%@example.test';
insert into private.photo_processors (user_id, publication_only) values
  ('10000000-0000-4000-8000-000000000005', false),
  ('10000000-0000-4000-8000-000000000006', true);
insert into auth.sessions (id, user_id, aal)
select ('20000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (case when n = 2 then 'aal1' else 'aal2' end)::auth.aal_level
from generate_series(1, 6) n;
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select s.id,s.user_id,'totp','verified',now(),now() from auth.sessions s
where s.aal='aal2' and s.user_id::text like '10000000-0000-4000-8000-%';
update auth.sessions s set factor_id=s.id where s.aal='aal2' and s.user_id::text like '10000000-0000-4000-8000-%';
insert into private.crm_totp_bindings(user_id,factor_id)
select s.user_id,s.factor_id from auth.sessions s where s.aal='aal2' and s.user_id::text like '10000000-0000-4000-8000-%';


insert into public.crm_contacts (id, name) values ('30000000-0000-4000-8000-000000000001', 'Contacto fictício');
insert into public.crm_contact_points (contact_id, kind, normalized_value)
values ('30000000-0000-4000-8000-000000000001', 'email', 'contacto@example.test');
insert into public.crm_opportunities (id, contact_id, origin)
values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'phone');
insert into public.crm_requests (kind, origin, entry_point, submitted_name, submitted_email)
values ('general', 'site', 'contact', 'Pedido fictício', 'pedido@example.test');
insert into public.crm_interactions (opportunity_id, kind, direction, body)
values ('40000000-0000-4000-8000-000000000001', 'note', 'internal', 'Nota fictícia');
insert into public.crm_tasks (opportunity_id, kind, title, due_at)
values ('40000000-0000-4000-8000-000000000001', 'follow_up', 'Tarefa fictícia', now());

create function pg_temp.crm_claims(n integer, level text, sid integer default null)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '10000000-0000-4000-8000-' || lpad(n::text, 12, '0'),
    'session_id', '20000000-0000-4000-8000-' || lpad(coalesce(sid,n)::text,12,'0'),
    'aal', level)::text, true);
end;
$$;

set local role anon;
select throws_ok('select * from public.crm_contacts', '42501', null, 'visitante não pode ler contactos');
select throws_ok($$insert into public.crm_requests (kind, origin, entry_point) values ('general','site','contact')$$,
                 '42501', null, 'visitante não pode contornar a futura entrada pública');
reset role;

set local role authenticated;
do $$ begin perform pg_temp.crm_claims(1, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'funcionário AAL2 sem acesso');
select is((select count(*) from public.crm_requests), 0::bigint, 'funcionário não vê a triagem');
do $$ begin perform pg_temp.crm_claims(2, 'aal1'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'administrador AAL1 sem acesso');
do $$ begin perform pg_temp.crm_claims(3, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 1::bigint, 'administrador AAL2 lê contactos');
select is((select count(*) from public.crm_contact_points), 1::bigint, 'administrador AAL2 lê canais');
select is((select count(*) from public.crm_requests), 1::bigint, 'administrador AAL2 lê triagem');
select is((select count(*) from public.crm_opportunities), 1::bigint, 'administrador AAL2 lê oportunidades');
select is((select count(*) from public.crm_interactions), 1::bigint, 'administrador AAL2 lê interações');
select is((select count(*) from public.crm_tasks), 1::bigint, 'administrador AAL2 lê tarefas');
select ok((select count(*) >= 3 from public.crm_events), 'administrador AAL2 lê auditoria');
select ok(not exists (select from public.crm_events e where to_jsonb(e)::text like '%fictíci%'),
          'auditoria não replica conteúdos pessoais');
select throws_ok($$insert into public.crm_contacts (name) values ('Fixture')$$,
                 '42501', null, 'escrita direta bloqueada mesmo em AAL2');
select throws_ok($$update public.crm_opportunities set stage = 'won'$$,
                 '42501', null, 'alteração direta de pipeline bloqueada');
select throws_ok('delete from public.crm_events', '42501', null, 'auditoria não é eliminável pela API');
select throws_ok('select * from private.crm_retention_rules', '42501', null, 'configuração de retenção privada');
do $$ begin perform pg_temp.crm_claims(2, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'claim AAL2 não basta com sessão AAL1');
do $$ begin perform pg_temp.crm_claims(3, 'aal2', 4); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'sessão de outro utilizador é recusada');
do $$ begin perform pg_temp.crm_claims(4, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'perfil administrativo desativado é recusado');
do $$ begin perform pg_temp.crm_claims(5, 'aal2'); end $$;
select is((select count(*) from public.crm_requests), 0::bigint, 'processador de fotografias sem acesso mesmo com perfil admin');
do $$ begin perform pg_temp.crm_claims(6, 'aal2'); end $$;
select is((select count(*) from public.crm_contact_points), 0::bigint, 'processador só de publicação sem acesso');
reset role;

select throws_ok($$insert into public.crm_requests (kind, origin, entry_point) values ('general','site','contact')$$,
                 '23514', null, 'pedido pendente precisa de nome e de um canal');
select throws_ok($$update public.crm_opportunities set stage = 'lost'$$,
                 '23514', null, 'perda exige motivo e data');
select throws_ok($$insert into public.crm_interactions (opportunity_id, kind, direction)
                 values ('40000000-0000-4000-8000-000000000001', 'note', 'internal')$$,
                 '23514', null, 'nota interna exige conteúdo');
select throws_ok($$insert into public.crm_trade_ins (request_id, make, model, year, mileage_km)
                 select id, 'Marca', 'Modelo', 2020, 100 from public.crm_requests$$,
                 '23503', null, 'detalhe de retoma exige pedido do tipo correspondente');
select is((select count(*) from private.crm_retention_rules), 0::bigint, 'sem prazos definidos pela migration');

update public.crm_opportunities
set stage = 'lost', closed_at = now(), loss_reason = 'other'
where id = '40000000-0000-4000-8000-000000000001';
select is((select revision from public.crm_opportunities), 2::bigint, 'alteração avança revisão');
select is((select to_stage from public.crm_events where from_stage = 'new'), 'lost', 'auditoria regista a transição');

insert into private.crm_contact_holds (contact_id, case_ref, review_at)
values ('30000000-0000-4000-8000-000000000001', 'case-fixture', now());
select throws_ok('delete from public.crm_contacts', '23503', null, 'retenção excecional bloqueia eliminação do contacto');
set local role authenticated;
do $$ begin perform pg_temp.crm_claims(3, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'contacto restrito excluído pela Data API');
select is((select count(*) from public.crm_contact_points), 0::bigint, 'canais restritos excluídos');
select is((select count(*) from public.crm_opportunities), 0::bigint, 'oportunidade de contacto restrito excluída');
select is((select count(*) from public.crm_tasks), 0::bigint, 'tarefas de contacto restrito excluídas');
select is((select count(*) from public.crm_interactions), 0::bigint, 'interações de contacto restrito excluídas');
select is((select count(*) from public.crm_events where entity <> 'request'), 0::bigint, 'eventos restritos excluídos');
select is((select count(*) from public.crm_requests), 1::bigint, 'pedido independente permanece visível');
select is((select count(*) from public.crm_eligible_assignees()), 2::bigint, 'seletor exclui inativos e identidades técnicas');
select is((select count(*) from public.crm_eligible_assignees(p_limit => 1)), 1::bigint, 'seletor pagina');
do $$ begin perform pg_temp.crm_claims(2, 'aal1'); end $$;
select throws_ok('select * from public.crm_eligible_assignees()', '42501', null, 'seletor exige AAL2');
do $$ begin perform pg_temp.crm_claims(5, 'aal2'); end $$;
select throws_ok('select * from public.crm_eligible_assignees()', '42501', null, 'seletor recusa identidade técnica');
reset role;

insert into public.crm_requests (id,kind,origin,entry_point,submitted_name,submitted_email)
values ('30000000-0000-4000-8000-000000000002','trade_in','site','Retoma fictícia','CONTACTO@example.test');
insert into public.crm_trade_ins (request_id,make,model,year,mileage_km)
values ('30000000-0000-4000-8000-000000000002','Marca QA','Modelo QA',2020,10);
select ok(exists (select from private.crm_request_holds where request_id = '30000000-0000-4000-8000-000000000002'),
  'pedido novo com canal exato fica sinalizado para revisão');
update private.crm_contact_holds set restrict_processing = false;
set local role authenticated;
do $$ begin perform pg_temp.crm_claims(3, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 1::bigint, 'conservação simples permite consulta comercial');
select is((select count(*) from public.crm_trade_ins), 0::bigint, 'quarentena mantém retoma fora da operação');
select throws_ok($$select public.crm_reject_request('30000000-0000-4000-8000-000000000002')$$,
  '55000', null, 'quarentena bloqueia resolução');
reset role;
delete from private.crm_request_holds where request_id = '30000000-0000-4000-8000-000000000002';
delete from public.crm_requests where id = '30000000-0000-4000-8000-000000000002';
delete from public.crm_events where request_id = '30000000-0000-4000-8000-000000000002';
delete from private.crm_contact_holds;

update auth.sessions set not_after = now() - interval '1 minute'
where id = '20000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin perform pg_temp.crm_claims(3, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'sessão expirada é recusada');
reset role;

delete from auth.sessions where id = '20000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin perform pg_temp.crm_claims(3, 'aal2'); end $$;
select is((select count(*) from public.crm_contacts), 0::bigint, 'sessão revogada invalida o token anterior para o CRM');
select throws_ok('select * from public.crm_eligible_assignees()', '42501', null, 'seletor recusa sessão revogada');
reset role;

delete from public.crm_contacts where id = '30000000-0000-4000-8000-000000000001';
select is((select count(*) from public.crm_contact_points), 0::bigint, 'eliminação remove canais');
select is((select count(*) from public.crm_opportunities), 0::bigint, 'eliminação remove oportunidades');
select is((select count(*) from public.crm_interactions), 0::bigint, 'eliminação remove interações');
select is((select count(*) from public.crm_tasks), 0::bigint, 'eliminação remove tarefas');
select is((select count(*) from public.crm_events where entity <> 'request'), 0::bigint, 'eliminação remove eventos associados');
select is((select count(*) from public.crm_requests), 1::bigint, 'triagem ainda independente permanece');

select * from finish();
rollback;
