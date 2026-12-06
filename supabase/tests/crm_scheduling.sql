begin;
set local search_path = public, extensions;
select no_plan();
select has_function('public','crm_create_task',array['uuid','uuid','bigint','text','text','timestamptz','uuid'],'RPC de tarefas instalada');

insert into auth.users(id,email)
select ('71000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,'crm-scheduling-' || n || '@example.test'
from generate_series(1,6) n;
insert into public.staff_profiles(id,name,role,active)
select id,'Fixture agenda',case when email like 'crm-scheduling-2@%' then 'staff' else 'admin' end,
 email not like 'crm-scheduling-6@%'
from auth.users where email like 'crm-scheduling-%@example.test';
insert into private.photo_processors(user_id,publication_only) values
 ('71000000-0000-4000-8000-000000000003',false),('71000000-0000-4000-8000-000000000004',true);
insert into auth.sessions(id,user_id,aal)
select ('72000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
 ('71000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
 (case when n = 5 then 'aal1' else 'aal2' end)::auth.aal_level from generate_series(1,6) n;
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select s.id,s.user_id,'totp','verified',now(),now() from auth.sessions s
where s.aal='aal2' and s.user_id::text like '71000000-0000-4000-8000-%';
update auth.sessions s set factor_id=s.id where s.aal='aal2' and s.user_id::text like '71000000-0000-4000-8000-%';
insert into private.crm_totp_bindings(user_id,factor_id)
select s.user_id,s.factor_id from auth.sessions s where s.aal='aal2' and s.user_id::text like '71000000-0000-4000-8000-%';

create function pg_temp.sched_id(prefix text,n integer) returns uuid language sql immutable as $$
 select (prefix || '000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.sched_claims(n integer,level text default 'aal2') returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','aal',level,
  'sub',pg_temp.sched_id('71',n),'session_id',pg_temp.sched_id('72',n))::text,true);
end;
$$;

insert into public.vehicles(id,slug,marca,modelo,ano,mes,km,preco,combustivel,caixa,cor,segmento,portas,lugares)
select pg_temp.sched_id('73',n),'crm-scheduling-' || n,'Marca','Modelo',2020,1,1,1,'Gasolina','Manual','QA','QA',4,4
from generate_series(1,5) n;
update public.vehicles set publication='published' where id in (pg_temp.sched_id('73',1),pg_temp.sched_id('73',2),pg_temp.sched_id('73',3));
update public.vehicles set estado='Reservado' where id=pg_temp.sched_id('73',2);
update public.vehicles set estado='Vendido' where id=pg_temp.sched_id('73',3);
update public.vehicles set publication='archived' where id=pg_temp.sched_id('73',4);
insert into public.crm_contacts(id,name) values (pg_temp.sched_id('74',1),'Contacto QA');
insert into public.crm_opportunities(id,contact_id,origin,vehicle_id,vehicle_label)
select pg_temp.sched_id('75',n),pg_temp.sched_id('74',1),'phone',pg_temp.sched_id('73',n),'Marca Modelo 2020'
from generate_series(1,5) n;
insert into public.crm_opportunities(id,contact_id,origin,stage,closed_at,loss_reason)
values (pg_temp.sched_id('75',6),pg_temp.sched_id('74',1),'phone','lost',now(),'other');
insert into public.crm_requests(id,kind,origin,entry_point,status,reviewed_at,opportunity_id,vehicle_id,vehicle_label)
select pg_temp.sched_id('76',n),'test_drive','site','vehicle','accepted',now(),pg_temp.sched_id('75',case when n between 2 and 5 then n else 1 end),
 pg_temp.sched_id('73',case when n between 2 and 5 then n else 1 end),'Marca Modelo 2020'
from generate_series(1,6) n;
insert into public.crm_requests(id,kind,origin,entry_point,vehicle_id,vehicle_label,submitted_name,submitted_email)
values (pg_temp.sched_id('76',7),'test_drive','site','vehicle',pg_temp.sched_id('73',1),'Marca Modelo 2020','Pessoa QA','agenda@example.test');
insert into public.crm_test_drives(request_id)
select pg_temp.sched_id('76',n) from generate_series(1,7) n;

create function pg_temp.new_sched_task(n integer,opp integer,assignee integer,title text default 'Seguimento QA') returns uuid language sql as $$
 select public.crm_create_task(pg_temp.sched_id('77',n),pg_temp.sched_id('75',opp),1,'follow_up',title,now()+interval '1 day',pg_temp.sched_id('71',assignee))
$$;
create function pg_temp.move_drive(n integer,rev bigint,state text,slot timestamptz default null) returns bigint language sql as $$
 select public.crm_update_test_drive(pg_temp.sched_id('76',n),rev,state,slot)
$$;
create function pg_temp.new_extra(n integer,vehicle integer,allow_equivalent boolean,owner integer default 1) returns uuid language sql as $$
 select public.crm_create_opportunity(pg_temp.sched_id('78',n),pg_temp.sched_id('74',1),pg_temp.sched_id('73',vehicle),
  'site',pg_temp.sched_id('71',owner),allow_equivalent)
$$;

set local role anon;
select throws_ok($$select pg_temp.new_sched_task(1,1,1)$$,'42501',null,'visitante não cria tarefa');
reset role;
set local role authenticated;
do $$ begin perform pg_temp.sched_claims(2); end $$;
select throws_ok($$select pg_temp.new_extra(1,1,true)$$,'42501',null,'funcionário AAL2 não cria oportunidade');
do $$ begin perform pg_temp.sched_claims(3); end $$;
select throws_ok($$select pg_temp.move_drive(1,1,'confirmed',now()+interval '1 day')$$,'42501',null,'processador não confirma marcação');
do $$ begin perform pg_temp.sched_claims(4); end $$;
select throws_ok($$select pg_temp.new_sched_task(1,1,1)$$,'42501',null,'publicador não cria tarefa');
do $$ begin perform pg_temp.sched_claims(5,'aal1'); end $$;
select throws_ok($$select pg_temp.move_drive(1,1,'confirmed',now()+interval '1 day')$$,'42501',null,'admin AAL1 não confirma');
do $$ begin perform pg_temp.sched_claims(6); end $$;
select throws_ok($$select pg_temp.new_extra(1,1,true)$$,'42501',null,'admin desativado não cria oportunidade');
do $$ begin perform pg_temp.sched_claims(1); end $$;
select throws_ok($$delete from public.crm_tasks$$,'42501',null,'DML direto bloqueado');

select set_config('crm_test.sched_task',pg_temp.new_sched_task(1,1,1)::text,true);
select is(pg_temp.new_sched_task(1,1,1),current_setting('crm_test.sched_task')::uuid,'criação de tarefa idempotente');
select throws_ok($$select pg_temp.new_sched_task(1,1,1,'Outro título')$$,'23505',null,'chave reutilizada com outro título recusada');
select throws_ok($$select pg_temp.new_sched_task(2,1,2)$$,'23514',null,'funcionário não pode receber tarefa');
select throws_ok($$select pg_temp.new_sched_task(2,1,3)$$,'23514',null,'processador não pode receber tarefa');
select throws_ok($$select pg_temp.new_sched_task(2,1,6)$$,'23514',null,'perfil inativo não recebe tarefa');
select throws_ok($$select pg_temp.new_sched_task(2,6,1)$$,'55000',null,'negócio fechado não recebe tarefa nova');
select throws_ok($$select public.crm_create_task(pg_temp.sched_id('77',2),pg_temp.sched_id('75',1),2,
 'follow_up','QA',now()+interval '1 day',pg_temp.sched_id('71',1))$$,'40001',null,'criação verifica revisão da oportunidade');
select is(public.crm_edit_task(current_setting('crm_test.sched_task')::uuid,1,'Título revisto',now()+interval '2 days',
 pg_temp.sched_id('71',5)),2::bigint,'edita título, prazo e responsável ativo');
select ok((select title='Título revisto' and due_at=now()+interval '2 days' and assignee_id=pg_temp.sched_id('71',5)
 from public.crm_tasks where id=current_setting('crm_test.sched_task')::uuid),'campos persistidos');
select throws_ok($$select public.crm_edit_task(current_setting('crm_test.sched_task')::uuid,1,'QA',now(),pg_temp.sched_id('71',1))$$,
 '40001',null,'revisão antiga da tarefa recusada');
select throws_ok($$select public.crm_resolve_task(current_setting('crm_test.sched_task')::uuid,2,'open')$$,'23514',null,'resolução só aceita conclusão ou cancelamento');
select is(public.crm_resolve_task(current_setting('crm_test.sched_task')::uuid,2,'done'),3::bigint,'conclui tarefa aberta');
select ok(exists (select from public.crm_events where entity_id=current_setting('crm_test.sched_task')::uuid
 and from_assignee_id=pg_temp.sched_id('71',1) and to_assignee_id=pg_temp.sched_id('71',5)
 and from_task_status='open' and to_task_status='open'), 'reatribuição auditada sem copiar o título');
select ok(exists (select from public.crm_events where entity_id=current_setting('crm_test.sched_task')::uuid
 and from_task_status='open' and to_task_status='done' and actor_id=pg_temp.sched_id('71',1)), 'resolução auditada');
select throws_ok($$select public.crm_resolve_task(current_setting('crm_test.sched_task')::uuid,3,'cancelled')$$,'55000',null,'tarefa concluída é terminal');
select is(public.crm_resolve_task(pg_temp.new_sched_task(3,1,1),1,'cancelled'),2::bigint,'cancela tarefa aberta');

select throws_ok($$select pg_temp.move_drive(1,1,'completed')$$,'55000',null,'pedido por confirmar não é realizável');
select throws_ok($$select pg_temp.move_drive(7,1,'confirmed',now()+interval '1 day')$$,'55000',null,'pedido não aceite não é confirmável');
select throws_ok($$select pg_temp.move_drive(2,1,'confirmed',now()+interval '1 day')$$,'55000',null,'viatura reservada');
select throws_ok($$select pg_temp.move_drive(3,1,'confirmed',now()+interval '1 day')$$,'55000',null,'viatura vendida');
select throws_ok($$select pg_temp.move_drive(4,1,'confirmed',now()+interval '1 day')$$,'55000',null,'viatura arquivada');
select throws_ok($$select pg_temp.move_drive(5,1,'confirmed',now()+interval '1 day')$$,'55000',null,'viatura não publicada');
select is(pg_temp.move_drive(1,1,'confirmed',now()+interval '1 day'),2::bigint,'confirma viatura publicada e disponível');
select throws_ok($$select pg_temp.move_drive(1,1,'confirmed',now()+interval '3 days')$$,'40001',null,'revisão antiga de test-drive recusada');
select throws_ok($$select pg_temp.move_drive(6,1,'confirmed',now()+interval '1 day 29 minutes')$$,'23P01',null,'mesma viatura com sobreposição');
select is(pg_temp.move_drive(6,1,'confirmed',now()+interval '1 day 30 minutes'),2::bigint,'slots contíguos são permitidos');
select is(pg_temp.move_drive(1,2,'confirmed',now()+interval '2 days'),3::bigint,'reagenda marcação confirmada');
select throws_ok($$select pg_temp.move_drive(1,3,'completed')$$,'55000',null,'não regista realização antes do horário');

reset role;
update public.vehicles set estado='Vendido' where id=pg_temp.sched_id('73',1);
set local role authenticated;
select is((select status from public.crm_test_drives where request_id=pg_temp.sched_id('76',1)),'confirmed','indisponibilidade não cancela marcação');
select throws_ok($$select pg_temp.move_drive(1,3,'confirmed',now()+interval '3 days')$$,'55000',null,'reagendamento revalida disponibilidade');
select is(pg_temp.move_drive(1,3,'cancelled'),4::bigint,'cancelamento explícito após indisponibilidade');
select ok((select scheduled_at=now()+interval '2 days' from public.crm_test_drives where request_id=pg_temp.sched_id('76',1)),
 'cancelamento preserva o horário anterior');
select ok(exists (select from public.crm_events where request_id=pg_temp.sched_id('76',1)
 and from_test_drive_status='confirmed' and to_test_drive_status='cancelled'
 and from_scheduled_at=now()+interval '2 days' and to_scheduled_at=from_scheduled_at
 and actor_id=pg_temp.sched_id('71',1)), 'cancelamento auditado com o horário e a autoria');
reset role;
update public.crm_test_drives set scheduled_at=now()-interval '10 minutes' where request_id=pg_temp.sched_id('76',6);
set local role authenticated;
select is(pg_temp.move_drive(6,3,'completed'),4::bigint,'realização pode ser registada após o horário');
select throws_ok($$select pg_temp.move_drive(6,4,'cancelled')$$,'55000',null,'test-drive realizado é terminal');
reset role;
update public.vehicles set estado='Disponível' where id=pg_temp.sched_id('73',1);
insert into public.crm_requests(id,kind,origin,entry_point,status,reviewed_at,opportunity_id,vehicle_id,vehicle_label)
values (pg_temp.sched_id('76',8),'test_drive','site','vehicle','accepted',now(),pg_temp.sched_id('75',1),pg_temp.sched_id('73',1),'Marca Modelo 2020');
insert into public.crm_test_drives(request_id) values (pg_temp.sched_id('76',8));
set local role authenticated;
select throws_ok($$select pg_temp.move_drive(8,1,'confirmed',clock_timestamp()+interval '1 minute')$$,
 '23P01',null,'realização antecipada não liberta o resto do intervalo');

select throws_ok($$select pg_temp.new_extra(1,2,false)$$,'23505',null,'oportunidade equivalente exige confirmação');
select throws_ok($$select pg_temp.new_extra(1,4,true)$$,'55000',null,'nova oportunidade não usa viatura arquivada');
select throws_ok($$select pg_temp.new_extra(1,2,true,6)$$,'23514',null,'responsável da oportunidade tem de estar ativo');
select set_config('crm_test.extra',pg_temp.new_extra(1,2,true)::text,true);
select is(pg_temp.new_extra(1,2,true),current_setting('crm_test.extra')::uuid,'repetição da oportunidade conserva ID');
select throws_ok($$select pg_temp.new_extra(1,3,true)$$,'23505',null,'chave de criação não aceita outra viatura');
select is((select count(*) from public.crm_contacts),1::bigint,'nova oportunidade não duplica o contacto');
select ok((select contact_id=pg_temp.sched_id('74',1) and origin='site' and owner_id=pg_temp.sched_id('71',1)
 from public.crm_opportunities where id=current_setting('crm_test.extra')::uuid),'oportunidade pertence ao contacto existente');
select set_config('crm_test.close_task',pg_temp.new_sched_task(4,5,1)::text,true);
select is(public.crm_transition_opportunity(pg_temp.sched_id('75',5),1,'lost','other',false),2::bigint,'fecha oportunidade com tarefa ativa');
select ok(exists (select from public.crm_events where entity_id=current_setting('crm_test.close_task')::uuid
 and from_task_status='open' and to_task_status='cancelled' and to_assignee_id=pg_temp.sched_id('71',1)),
 'cancelamento pelo pipeline tem a mesma auditoria estruturada');

reset role;
delete from auth.users where id=pg_temp.sched_id('71',5);
select ok((select assignee_id is null from public.crm_tasks where id=current_setting('crm_test.sched_task')::uuid),
 'eliminação da conta mantém a tarefa sem responsável');
select ok(not exists (select from public.crm_events
 where from_assignee_id=pg_temp.sched_id('71',5) or to_assignee_id=pg_temp.sched_id('71',5)),
 'eliminação da conta retira as referências de atribuição da auditoria');
insert into private.crm_contact_holds(contact_id,case_ref,review_at) values (pg_temp.sched_id('74',1),'QA',now());
set local role authenticated;
select throws_ok($$select pg_temp.new_extra(1,2,true)$$,'55000',null,'conservação bloqueia reenvio da oportunidade');
select throws_ok($$select pg_temp.new_sched_task(1,1,1)$$,'55000',null,'conservação bloqueia reenvio da tarefa');
reset role;
delete from private.crm_contact_holds;
insert into private.crm_request_holds(request_id,case_ref,review_at) values (pg_temp.sched_id('76',1),'QA',now());
set local role authenticated;
select throws_ok($$select pg_temp.move_drive(1,4,'cancelled')$$,'55000',null,'conservação do pedido protege test-drive');
select throws_ok($$select pg_temp.new_sched_task(2,1,1)$$,'55000',null,'conservação do pedido protege a oportunidade');
reset role;
delete from auth.sessions where id=pg_temp.sched_id('72',1);
set local role authenticated;
select throws_ok($$select pg_temp.new_sched_task(1,1,1)$$,'42501',null,'sessão revogada não pode repetir criação');
reset role;
select * from finish();
rollback;
