begin;
set local search_path = public, extensions;
select no_plan();
select has_function('public', 'crm_find_contacts', array['text','text'], 'RPC de pesquisa instalada');

insert into auth.users (id, email)
select ('51000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'crm-ops-' || n || '@example.test'
from generate_series(1, 5) n;
insert into public.staff_profiles (id, name, role, active)
select id, 'Fixture CRM', case when email like 'crm-ops-2@%' then 'staff' else 'admin' end, true
from auth.users where email like 'crm-ops-%@example.test';
insert into private.photo_processors (user_id, publication_only) values
  ('51000000-0000-4000-8000-000000000003', false),
  ('51000000-0000-4000-8000-000000000004', true);
insert into auth.sessions (id, user_id, aal)
select ('52000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       ('51000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (case when n = 5 then 'aal1' else 'aal2' end)::auth.aal_level
from generate_series(1, 5) n;
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select s.id,s.user_id,'totp','verified',now(),now() from auth.sessions s
where s.aal='aal2' and s.user_id::text like '51000000-0000-4000-8000-%';
update auth.sessions s set factor_id=s.id where s.aal='aal2' and s.user_id::text like '51000000-0000-4000-8000-%';
insert into private.crm_totp_bindings(user_id,factor_id)
select s.user_id,s.factor_id from auth.sessions s where s.aal='aal2' and s.user_id::text like '51000000-0000-4000-8000-%';

create function pg_temp.crm_ops_claims(n integer, level text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '51000000-0000-4000-8000-' || lpad(n::text, 12, '0'),
    'session_id', '52000000-0000-4000-8000-' || lpad(n::text, 12, '0'),
    'aal', level)::text, true);
end;
$$;

set local role anon;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'visitante recusado');
reset role;
set local role authenticated;
do $$ begin perform pg_temp.crm_ops_claims(2); end $$;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'funcionário AAL2 recusado');
do $$ begin perform pg_temp.crm_ops_claims(3); end $$;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'processador recusado');
do $$ begin perform pg_temp.crm_ops_claims(4); end $$;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'publicador recusado');
do $$ begin perform pg_temp.crm_ops_claims(5,'aal1'); end $$;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'admin AAL1 recusado');
do $$ begin perform pg_temp.crm_ops_claims(5); end $$;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$, '42501', null, 'JWT AAL2 com sessão AAL1 recusado');
do $$ begin perform pg_temp.crm_ops_claims(1); end $$;
select throws_ok($$insert into public.crm_contacts(name) values ('Direto')$$, '42501', null, 'DML direto bloqueado');

select set_config('crm_test.created', public.crm_create_manual(
  '53000000-0000-4000-8000-000000000001', 'Ana QA', ' Ana@EXAMPLE.TEST ', null, 'phone', null, false)::text, true);
select is((select count(*) from public.crm_contacts), 1::bigint, 'criação manual cria contacto');
select is((select normalized_value from public.crm_contact_points), 'Ana@example.test', 'normaliza o domínio e mantém a caixa local');
select is((select count(*) from public.crm_opportunities), 1::bigint, 'criação manual cria oportunidade');
select is(public.crm_create_manual('53000000-0000-4000-8000-000000000001','Ana QA','Ana@example.test',null,'phone',null,false),
          current_setting('crm_test.created')::jsonb, 'repetição da criação devolve os mesmos IDs');
select is(jsonb_array_length(public.crm_find_contacts('ana@example.test',null)), 1, 'procura candidato sem distinguir caixa');
select throws_ok($$select public.crm_create_manual('53000000-0000-4000-8000-000000000001','Outra pessoa',
  'outra@example.test',null,'phone',null,false)$$, '23505', null, 'reutilização da chave com outro conteúdo falha');
select throws_ok($$select public.crm_create_manual('53000000-0000-4000-8000-000000000002','Outra pessoa',
  'ana@example.test',null,'phone',null,false)$$, '23505', null, 'canal partilhado exige decisão explícita');
select throws_ok($$select public.crm_create_manual('53000000-0000-4000-8000-000000000003','Outro QA',
  'outro@example.test',null,'invalid',null,false)$$, '23514', null, 'falha ao criar oportunidade é propagada');
select is((select count(*) from public.crm_contacts), 1::bigint, 'falha parcial reverte o contacto');
select is((select count(*) from public.crm_events where entity = 'contact'), 1::bigint, 'falha parcial reverte a auditoria');
select set_config('crm_test.other', public.crm_create_manual(
  '53000000-0000-4000-8000-000000000004','Outra pessoa','ana@example.test',null,'phone',null,true)::text, true);
select is(jsonb_array_length(public.crm_find_contacts('ana@example.test',null)), 2, 'canais partilhados ficam em contactos distintos');

select is(public.crm_edit_contact((current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          1,'Ana revista','Ana@example.test',null,false), 2::bigint, 'edição de contacto avança a revisão');
select throws_ok($$select public.crm_edit_contact((current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          1,'Ana desatualizada','Ana@example.test',null,false)$$, '40001', null, 'revisão antiga do contacto recusada');
select is(public.crm_edit_opportunity((current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,
          1,'51000000-0000-4000-8000-000000000001',null), 2::bigint, 'edição de oportunidade avança a revisão');
select throws_ok($$select public.crm_edit_opportunity((current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,
          1,null,null)$$, '40001', null, 'revisão antiga da oportunidade recusada');

reset role;
insert into public.crm_requests (id,kind,origin,entry_point,submitted_name,submitted_email,message) values
 ('54000000-0000-4000-8000-000000000001','general','site','contact','Ana QA','Ana@example.test','Mensagem QA'),
 ('54000000-0000-4000-8000-000000000002','trade_in','site','trade_in','Nome a remover','retoma@example.test','Texto a remover'),
 ('54000000-0000-4000-8000-000000000003','general','site','contact','Novo QA','novo@example.test','Novo pedido');
insert into public.crm_trade_ins (request_id,make,model,year,mileage_km)
values ('54000000-0000-4000-8000-000000000002','Marca QA','Modelo QA',2020,5000);
insert into public.vehicles (id,slug,marca,modelo,ano,mes,km,preco,combustivel,caixa,cor,segmento,portas,lugares)
values ('55000000-0000-4000-8000-000000000001','crm-ops-fixture','Marca','Modelo',2020,1,1,1,'Gasolina','Manual','QA','QA',4,4);
insert into public.crm_requests (id,kind,origin,entry_point,submitted_name,submitted_email,vehicle_id,vehicle_label)
values ('54000000-0000-4000-8000-000000000004','test_drive','site','vehicle','Pessoa QA','ana@example.test',
  '55000000-0000-4000-8000-000000000001','Marca Modelo 2020');
insert into public.crm_test_drives (request_id,preferred_from,preferred_until)
values ('54000000-0000-4000-8000-000000000004',now()+interval '1 day',now()+interval '2 days');
insert into private.crm_request_holds (request_id,case_ref,review_at)
values ('54000000-0000-4000-8000-000000000002','QA',now());
insert into private.crm_contact_holds (contact_id,case_ref,review_at)
values ((current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,'QA',now());

set local role authenticated;
select is(jsonb_array_length(public.crm_find_contacts('ana@example.test',null)), 1, 'contacto sob conservação omitido na pesquisa');
select throws_ok($$select public.crm_edit_contact((current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          2,'Nome','Ana@example.test',null,false)$$, '55000', null, 'contacto sob conservação protegido');
select throws_ok($$select public.crm_reject_request('54000000-0000-4000-8000-000000000002')$$,
                 '55000', null, 'pedido sob conservação protegido');
reset role;
delete from private.crm_request_holds;
delete from private.crm_contact_holds;

create function pg_temp.crm_fail_task() returns trigger language plpgsql as $$
begin
  raise check_violation using message = 'fixture: falha depois da interação inicial';
end;
$$;
create trigger crm_fail_task before insert on public.crm_tasks for each row execute function pg_temp.crm_fail_task();
set local role authenticated;
select throws_ok($$select public.crm_accept_request('54000000-0000-4000-8000-000000000003',null,null,false)$$,
  '23514', 'fixture: falha depois da interação inicial', 'falha tardia reverte toda a triagem');
select is((select count(*) from public.crm_contacts), 2::bigint, 'falha tardia não deixa contacto');
select is((select count(*) from public.crm_opportunities), 2::bigint, 'falha tardia não deixa oportunidade');
select is((select count(*) from public.crm_interactions), 0::bigint, 'falha tardia não deixa interação');
select ok((select status = 'pending' and message = 'Novo pedido'
           from public.crm_requests where id = '54000000-0000-4000-8000-000000000003'), 'falha tardia conserva pedido por triar');
reset role;
drop trigger crm_fail_task on public.crm_tasks;
set local role authenticated;

select throws_ok($$select public.crm_accept_request('54000000-0000-4000-8000-000000000001',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          (current_setting('crm_test.other')::jsonb->>'opportunity_id')::uuid,false)$$,
          '23514', null, 'não associa oportunidade de outro contacto');
select throws_ok($$select public.crm_accept_request('54000000-0000-4000-8000-000000000004',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          (current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,false)$$,
          '23514', null, 'não associa pedido a oportunidade com viatura incompatível');
select is(public.crm_accept_request('54000000-0000-4000-8000-000000000001',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          (current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,false),
          current_setting('crm_test.created')::jsonb, 'aceita para contacto e oportunidade escolhidos');
select is(public.crm_accept_request('54000000-0000-4000-8000-000000000001',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          (current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,false),
          current_setting('crm_test.created')::jsonb, 'repetição devolve o resultado original');
select throws_ok($$select public.crm_accept_request('54000000-0000-4000-8000-000000000001',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,null,false)$$,
          '23514', null, 'pedido para criar oportunidade não repete associação anterior');
select is((select count(*) from public.crm_interactions), 1::bigint, 'apenas uma interação inicial');
select is((select count(*) from public.crm_tasks), 1::bigint, 'apenas uma tarefa de seguimento');
select is((select body from public.crm_interactions), 'Mensagem QA', 'mensagem mantém-se apenas na interação');
select is((select actor_id from public.crm_interactions), '51000000-0000-4000-8000-000000000001'::uuid, 'ator provém da sessão');
select ok((select status = 'accepted' and num_nonnulls(submitted_name, submitted_email, submitted_phone, message) = 0
           from public.crm_requests where id = '54000000-0000-4000-8000-000000000001'), 'pedido aceite fica sem cópia pessoal');

reset role;
insert into public.crm_requests (id,kind,origin,entry_point,submitted_name,submitted_email)
values ('54000000-0000-4000-8000-000000000005','general','site','contact','Ana QA','Ana@example.test');
insert into private.crm_request_holds (request_id,case_ref,review_at)
values ('54000000-0000-4000-8000-000000000001','QA',now());
set local role authenticated;
select throws_ok($$select public.crm_accept_request('54000000-0000-4000-8000-000000000005',
          (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid,
          (current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid,false)$$,
          '55000', null, 'pedido sob conservação protege a sua oportunidade de nova associação');
reset role;
delete from private.crm_request_holds;
set local role authenticated;

select is(public.crm_reject_request('54000000-0000-4000-8000-000000000002'),
          '54000000-0000-4000-8000-000000000002'::uuid, 'rejeição resolve o pedido');
select is(public.crm_reject_request('54000000-0000-4000-8000-000000000002'),
          '54000000-0000-4000-8000-000000000002'::uuid, 'rejeição idempotente');
select ok((select status = 'rejected' and num_nonnulls(submitted_name, submitted_email, submitted_phone, message) = 0
           from public.crm_requests where id = '54000000-0000-4000-8000-000000000002'), 'rejeição limpa os dados submetidos');
select is((select count(*) from public.crm_trade_ins), 0::bigint, 'rejeição elimina detalhe de retoma');
select is(public.crm_reject_request('54000000-0000-4000-8000-000000000004'),
          '54000000-0000-4000-8000-000000000004'::uuid, 'rejeita pedido de test-drive');
select is((select count(*) from public.crm_test_drives), 0::bigint, 'rejeição elimina janela e detalhes de test-drive');
select is((select count(*) from public.crm_events where shared_channel_confirmed), 1::bigint,
          'canal partilhado auditado sem copiar o canal');
select ok(public.crm_accept_request('54000000-0000-4000-8000-000000000003',null,null,false) ? 'contact_id',
          'aceitação pode criar contacto e oportunidade');
select is((select count(*) from public.crm_contacts), 3::bigint, 'aceitação criou apenas um contacto novo');
reset role;
delete from auth.sessions where id = '52000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$select public.crm_find_contacts('qa@example.test',null)$$,'42501',null,'sessão revogada recusada');
reset role;
delete from public.crm_contacts where id = (current_setting('crm_test.created')::jsonb->>'contact_id')::uuid;
select is((select count(*) from public.crm_requests where id = '54000000-0000-4000-8000-000000000001'),
          0::bigint, 'cascata remove o pedido aceite');
select is((select count(*) from public.crm_interactions where opportunity_id =
           (current_setting('crm_test.created')::jsonb->>'opportunity_id')::uuid),
          0::bigint, 'cascata remove a interação sem gerar novos eventos órfãos');
select * from finish();
rollback;
