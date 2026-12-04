begin;
set local search_path = public, extensions;
select no_plan();
select has_function('public','crm_transition_opportunity',array['uuid','bigint','text','text','boolean'],
  'RPC de pipeline instalada');

insert into auth.users (id,email)
select ('61000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid, 'crm-pipeline-' || n || '@example.test'
from generate_series(1,5) n;
insert into public.staff_profiles (id,name,role,active)
select id,'Fixture pipeline',case when email like 'crm-pipeline-2@%' then 'staff' else 'admin' end,true
from auth.users where email like 'crm-pipeline-%@example.test';
insert into private.photo_processors (user_id,publication_only) values
  ('61000000-0000-4000-8000-000000000003',false),('61000000-0000-4000-8000-000000000004',true);
insert into auth.sessions (id,user_id,aal)
select ('62000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
       ('61000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
       (case when n = 5 then 'aal1' else 'aal2' end)::auth.aal_level
from generate_series(1,5) n;
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select s.id,s.user_id,'totp','verified',now(),now() from auth.sessions s
where s.aal='aal2' and s.user_id::text like '61000000-0000-4000-8000-%';
update auth.sessions s set factor_id=s.id where s.aal='aal2' and s.user_id::text like '61000000-0000-4000-8000-%';
insert into private.crm_totp_bindings(user_id,factor_id)
select s.user_id,s.factor_id from auth.sessions s where s.aal='aal2' and s.user_id::text like '61000000-0000-4000-8000-%';


create function pg_temp.pipeline_claims(n integer,level text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','aal',level,
    'sub','61000000-0000-4000-8000-' || lpad(n::text,12,'0'),
    'session_id','62000000-0000-4000-8000-' || lpad(n::text,12,'0'))::text,true);
end;
$$;
insert into public.vehicles (id,slug,marca,modelo,ano,mes,km,preco,combustivel,caixa,cor,segmento,portas,lugares,publication)
values ('63000000-0000-4000-8000-000000000001','crm-pipeline-fixture','Marca','Modelo',2020,1,1,1,
 'Gasolina','Manual','QA','QA',4,4,'draft');
update public.vehicles set publication='published' where id='63000000-0000-4000-8000-000000000001';
insert into public.crm_contacts (id,name) values ('64000000-0000-4000-8000-000000000001','Contacto QA');
insert into public.crm_opportunities (id,contact_id,origin,vehicle_id,vehicle_label,created_at)
values ('65000000-0000-4000-8000-000000000001','64000000-0000-4000-8000-000000000001','phone',
  '63000000-0000-4000-8000-000000000001','Marca Modelo 2020',now()-interval '2 days');
insert into public.crm_opportunities (id,contact_id,origin,stage,created_at,first_contacted_at)
select ('65000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
 '64000000-0000-4000-8000-000000000001','phone',stage,now()-interval '2 days',
 case when stage <> 'new' then now()-interval '1 day' end
from (values (2,'new'),(3,'contacted'),(4,'negotiating'),(5,'proposal'),(6,'contacted')) v(n,stage);
insert into public.crm_tasks (opportunity_id,kind,title,due_at,status,resolved_at) values
 ('65000000-0000-4000-8000-000000000001','follow_up','Aberta QA',now(),'open',null),
 ('65000000-0000-4000-8000-000000000001','follow_up','Concluída QA',now(),'done',now()),
 ('65000000-0000-4000-8000-000000000002','follow_up','Perda QA',now(),'open',null);

create function pg_temp.move_pipeline(n integer, rev bigint, stage text, reason text default null, confirm boolean default false)
returns bigint language sql as $$
  select public.crm_transition_opportunity(
    ('65000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,rev,stage,reason,confirm)
$$;
create function pg_temp.log_pipeline(n integer, rev bigint, kind text, direction text, outcome text,
  body text, occurred timestamptz, opportunity integer default 1) returns jsonb language sql as $$
  select public.crm_record_interaction(
    ('66000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
    ('65000000-0000-4000-8000-' || lpad(opportunity::text,12,'0'))::uuid,
    rev,kind,direction,outcome,body,occurred)
$$;

set local role anon;
select throws_ok($$select pg_temp.move_pipeline(1,1,'contacted')$$,'42501',null,'visitante não altera pipeline');
reset role;
set local role authenticated;
do $$ begin perform pg_temp.pipeline_claims(2); end $$;
select throws_ok($$select pg_temp.log_pipeline(1,1,'note','internal',null,'QA',now())$$,'42501',null,'funcionário AAL2 não regista');
do $$ begin perform pg_temp.pipeline_claims(3); end $$;
select throws_ok($$select pg_temp.move_pipeline(1,1,'contacted')$$,'42501',null,'processador não altera pipeline');
do $$ begin perform pg_temp.pipeline_claims(4); end $$;
select throws_ok($$select pg_temp.log_pipeline(1,1,'note','internal',null,'QA',now())$$,'42501',null,'publicador não regista');
do $$ begin perform pg_temp.pipeline_claims(5,'aal1'); end $$;
select throws_ok($$select pg_temp.move_pipeline(1,1,'contacted')$$,'42501',null,'admin AAL1 não altera pipeline');
do $$ begin perform pg_temp.pipeline_claims(5); end $$;
select throws_ok($$select pg_temp.log_pipeline(1,1,'note','internal',null,'QA',now())$$,'42501',null,'JWT AAL2 com sessão AAL1 não regista');
do $$ begin perform pg_temp.pipeline_claims(1); end $$;
select throws_ok($$update public.crm_opportunities set stage = 'lost'$$,'42501',null,'DML direto mantém-se bloqueado');

select throws_ok($$select pg_temp.move_pipeline(1,1,'proposal')$$,'23514',null,'novo não salta para proposta');
select throws_ok($$select pg_temp.move_pipeline(1,1,'contacted')$$,'23514',null,'sem interação não há contacto efetivo');
select ok(pg_temp.log_pipeline(1,1,'call','outbound','attempted','Sem resposta',now()-interval '1 hour') ? 'interaction_id',
  'regista tentativa sem resposta');
select throws_ok($$select pg_temp.move_pipeline(1,1,'contacted')$$,'23514',null,'tentativa sem resposta não conta');
select ok((select first_contacted_at is null from public.crm_opportunities where id='65000000-0000-4000-8000-000000000001'),
  'tentativa não atualiza o primeiro contacto');
select throws_ok($$select pg_temp.log_pipeline(2,1,'note','inbound',null,'Nota',now())$$,'23514',null,'nota exige direção interna');
select throws_ok($$select pg_temp.log_pipeline(2,1,'note','internal',null,' ',now())$$,'23514',null,'nota exige conteúdo útil');
select throws_ok($$select pg_temp.log_pipeline(2,1,'email','outbound',null,null,now())$$,'23514',null,'canal exige resultado explícito');
select throws_ok($$select pg_temp.log_pipeline(2,1,'fax','outbound','reached',null,now())$$,'23514',null,'tipo inválido');
select throws_ok($$select pg_temp.log_pipeline(2,1,'call','outbound','unknown',null,now())$$,'23514',null,'resultado inválido');
select throws_ok($$select pg_temp.log_pipeline(2,1,'visit','internal','reached',null,now())$$,'23514',null,'canal exige direção comercial');
select throws_ok($$select pg_temp.log_pipeline(2,1,'note','internal',null,repeat('a',2001),now())$$,'23514',null,'conteúdo com limite');
select throws_ok($$select pg_temp.log_pipeline(2,1,'visit','inbound','reached',null,now()+interval '1 hour')$$,'23514',null,'data futura recusada');
select throws_ok($$select pg_temp.log_pipeline(2,1,'visit','inbound','reached',null,now()-interval '3 days')$$,'23514',null,'data anterior à oportunidade recusada');

select set_config('crm_test.interaction',pg_temp.log_pipeline(2,1,'email','inbound','reached','Resposta QA',now()-interval '15 minutes')::text,true);
select is((current_setting('crm_test.interaction')::jsonb->>'revision')::bigint,2::bigint,'contacto efetivo avança revisão da oportunidade');
select is(pg_temp.log_pipeline(2,1,'email','inbound','reached','Resposta QA',now()-interval '15 minutes'),
  current_setting('crm_test.interaction')::jsonb,'repetição com revisão inicial devolve a mesma interação');
select throws_ok($$select pg_temp.log_pipeline(2,1,'email','inbound','reached','Alterado',now()-interval '15 minutes')$$,
  '23505',null,'chave repetida com outro conteúdo recusada');
select throws_ok($$select pg_temp.log_pipeline(3,1,'note','internal',null,'Desatualizada',now())$$,'40001',null,'interação nova exige revisão atual');
select is((select count(*) from public.crm_interactions),2::bigint,'repetição não duplica interações');
select is((select actor_id from public.crm_interactions where kind='email'),'61000000-0000-4000-8000-000000000001'::uuid,'ator vem da sessão');
select is((select first_contacted_at from public.crm_opportunities where id='65000000-0000-4000-8000-000000000001'),
  now()-interval '15 minutes','primeiro contacto vem da data da interação');
select ok(pg_temp.log_pipeline(3,2,'whatsapp','outbound','reached',null,now()-interval '30 minutes') ? 'interaction_id',
  'contacto efetivo anterior pode ser registado mais tarde');
select is((select first_contacted_at from public.crm_opportunities where id='65000000-0000-4000-8000-000000000001'),
  now()-interval '30 minutes','primeiro contacto conserva o instante mais antigo');
select ok(pg_temp.log_pipeline(4,3,'visit','inbound','reached',null,now()) ? 'interaction_id','visita pode ser registada');
select is(pg_temp.move_pipeline(1,3,'contacted'),4::bigint,'novo para contactado');
select is(pg_temp.move_pipeline(1,4,'negotiating'),5::bigint,'contactado para negociação');
select is(pg_temp.move_pipeline(1,5,'proposal'),6::bigint,'negociação para proposta');
select is(pg_temp.move_pipeline(1,6,'negotiating'),7::bigint,'proposta pode voltar à negociação');
select is(pg_temp.move_pipeline(1,7,'proposal'),8::bigint,'negociação pode voltar à proposta');
select is(pg_temp.move_pipeline(6,1,'proposal'),2::bigint,'contactado pode ir diretamente a proposta');
select throws_ok($$select pg_temp.move_pipeline(1,7,'won',null,true)$$,'40001',null,'revisão antiga do pipeline recusada');
select throws_ok($$select pg_temp.move_pipeline(1,8,'won')$$,'23514',null,'ganho exige confirmação explícita');
select throws_ok($$select pg_temp.move_pipeline(2,1,'lost')$$,'23514',null,'perdido exige motivo');
select throws_ok($$select pg_temp.move_pipeline(2,1,'lost','invalid')$$,'23514',null,'motivo de perda inválido');
select is((select status from public.crm_tasks where title='Aberta QA'),'open','fecho inválido não cancela tarefa');

reset role;
create function pg_temp.fail_task_cancel() returns trigger language plpgsql as $$
begin raise check_violation using message = 'fixture: falha no cancelamento'; end;
$$;
create trigger pipeline_fail_task before update on public.crm_tasks
for each row when (new.status = 'cancelled') execute function pg_temp.fail_task_cancel();
set local role authenticated;
select throws_ok($$select pg_temp.move_pipeline(1,8,'won',null,true)$$,'23514','fixture: falha no cancelamento','falha ao cancelar reverte fecho');
select is((select stage from public.crm_opportunities where id='65000000-0000-4000-8000-000000000001'),'proposal','rollback preserva etapa');
select is((select count(*) from public.crm_events where to_stage='won'),0::bigint,'rollback preserva auditoria');
reset role;
drop trigger pipeline_fail_task on public.crm_tasks;
set local role authenticated;

select is(pg_temp.move_pipeline(1,8,'won',null,true),9::bigint,'proposta para ganho confirmado');
select ok((select t.status='cancelled' and t.resolved_at=o.closed_at and t.revision=2 from public.crm_tasks t
  join public.crm_opportunities o on o.id=t.opportunity_id where t.title='Aberta QA'),'fecho cancela tarefa no mesmo instante');
select is((select status from public.crm_tasks where title='Concluída QA'),'done','fecho mantém tarefa já concluída');
select throws_ok($$select pg_temp.move_pipeline(1,9,'negotiating')$$,'55000',null,'ganho não reabre');
select ok(pg_temp.log_pipeline(5,9,'note','internal',null,'Nota após fecho',clock_timestamp()) ? 'interaction_id',
  'nota após fecho preserva histórico sem reabrir');
select is((select stage from public.crm_opportunities where id='65000000-0000-4000-8000-000000000001'),'won','nota mantém o terminal');
select is((select to_stage from public.crm_events where from_stage='proposal' and to_stage='won'),'won','auditoria regista a transição');
select is(pg_temp.move_pipeline(2,1,'lost','no_response'),2::bigint,'novo pode ser perdido');
select is(pg_temp.move_pipeline(3,1,'lost','no_interest'),2::bigint,'contactado pode ser perdido');
select is(pg_temp.move_pipeline(4,1,'lost','price'),2::bigint,'negociação pode ser perdida');
select is(pg_temp.move_pipeline(5,1,'lost','unavailable'),2::bigint,'proposta pode ser perdida');
select is((select status from public.crm_tasks where title='Perda QA'),'cancelled','perda cancela tarefa aberta');
select throws_ok($$select pg_temp.move_pipeline(2,2,'contacted')$$,'55000',null,'perdido não reabre');
select ok(pg_temp.log_pipeline(7,2,'call','inbound','reached',null,clock_timestamp(),2) ? 'interaction_id',
  'contacto posterior à perda fica no histórico');
select ok((select stage='lost' and first_contacted_at is null and revision=2
  from public.crm_opportunities where id='65000000-0000-4000-8000-000000000002'),
  'contacto posterior ao fecho não altera a data de primeiro contacto');

reset role;
select ok((select estado='Disponível' and publication='published' and revision=2 from public.vehicles
  where id='63000000-0000-4000-8000-000000000001'),'fecho não altera estado, publicação ou revisão de inventário');
insert into private.crm_contact_holds (contact_id,case_ref,review_at)
values ('64000000-0000-4000-8000-000000000001','QA',now());
set local role authenticated;
select throws_ok($$select pg_temp.move_pipeline(6,2,'won',null,true)$$,'55000',null,'conservação do contacto bloqueia pipeline');
select throws_ok($$select pg_temp.log_pipeline(6,2,'note','internal',null,'QA',now(),6)$$,'55000',null,'conservação bloqueia nova interação');
reset role;
delete from private.crm_contact_holds;
insert into public.crm_requests (id,kind,origin,entry_point,status,reviewed_at,opportunity_id)
values ('67000000-0000-4000-8000-000000000001','general','phone','manual','accepted',now(),
 '65000000-0000-4000-8000-000000000006');
insert into private.crm_request_holds (request_id,case_ref,review_at)
values ('67000000-0000-4000-8000-000000000001','QA',now());
set local role authenticated;
select throws_ok($$select pg_temp.log_pipeline(6,2,'note','internal',null,'QA',now(),6)$$,'55000',null,'conservação de pedido ligado bloqueia interação');
select throws_ok($$select pg_temp.move_pipeline(6,2,'lost','other')$$,'55000',null,'conservação de pedido ligado bloqueia fecho');
reset role;
delete from auth.sessions where id='62000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$select pg_temp.log_pipeline(6,2,'note','internal',null,'QA',now(),6)$$,'42501',null,'sessão revogada não regista interação');
select throws_ok($$select pg_temp.move_pipeline(6,2,'lost','other')$$,'42501',null,'sessão revogada não fecha oportunidade');
reset role;
select * from finish();
rollback;
