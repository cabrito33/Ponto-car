
-- A bounded numeric counter remains exactly representable in JavaScript.
alter table public.vehicles add column revision bigint not null default 1 check(revision between 1 and 9007199254740991);
create function private.advance_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.revision:=1; else new.revision:=old.revision+1; end if;
 return new;
end $$;
revoke all on function private.advance_revision() from public,anon,authenticated;
create trigger revision_increment before insert or update on public.vehicles for each row execute function private.advance_revision();
revoke delete on public.vehicles from anon,authenticated;

-- Equipment vocabulary is immutable. Add a corrected name and reassociate explicitly.
create function private.immutable_feature() returns trigger language plpgsql set search_path='' as $$
begin
 if new.id is distinct from old.id or new.name is distinct from old.name then raise exception 'equipment identity is immutable' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function private.immutable_feature() from public,anon,authenticated;
create trigger immutable_feature before update on public.features for each row execute function private.immutable_feature();

-- Names are resolved only for administrators. Historical IDs survive account deletion.
create function private.activity_actor(actor_id uuid) returns text language sql stable security definer set search_path='' as $$
 select case when public.is_catalog_admin() then
 case when actor_id is null then 'Sistema / operador da base'
 else coalesce((select name from public.staff_profiles where id=actor_id),'Administrador indisponível') end end
$$;
revoke all on function private.activity_actor(uuid) from public,anon,authenticated;
grant execute on function private.activity_actor(uuid) to authenticated;
create function public.activity_actor_name(activity public.vehicle_activity) returns text language sql stable security invoker set search_path='' as $$
 select private.activity_actor(activity.actor)
$$;
revoke all on function public.activity_actor_name(public.vehicle_activity) from public,anon,authenticated;
grant execute on function public.activity_actor_name(public.vehicle_activity) to authenticated;
create or replace function public.save_vehicle(target uuid, revision text, fields jsonb, equipment text[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare v public.vehicles; current_vehicle public.vehicles; item text; feature uuid;
begin
 if not public.is_catalog_admin() then raise insufficient_privilege; end if;
 if cardinality(equipment)>100 then raise exception 'invalid equipment'; end if;
 select * into v from jsonb_populate_record(null::public.vehicles,fields);
 if revision='' then
 insert into public.vehicles(id,slug,marca,modelo,versao,ano,mes,km,preco,preco_anterior,combustivel,caixa,potencia,cilindrada,emissoes,cor,segmento,portas,lugares,iva_dedutivel,livro_revisoes,historico_manutencao,garantia_meses,descricao,estado,destaque) values(target,v.slug,v.marca,v.modelo,v.versao,v.ano,v.mes,v.km,v.preco,v.preco_anterior,v.combustivel,v.caixa,v.potencia,v.cilindrada,v.emissoes,v.cor,v.segmento,v.portas,v.lugares,v.iva_dedutivel,v.livro_revisoes,v.historico_manutencao,v.garantia_meses,v.descricao,v.estado,v.destaque);
 else
 select * into current_vehicle from public.vehicles where id=target for update;
 if not found or current_vehicle.revision::text <> revision or revision is null then raise exception 'revision conflict' using errcode='40001'; end if;
 if current_vehicle.publication='archived' and v.publication='published' then raise exception 'restore first'; end if;
 update public.vehicles set marca=v.marca, modelo=v.modelo, versao=v.versao, ano=v.ano, mes=v.mes, km=v.km, preco=v.preco, preco_anterior=v.preco_anterior, combustivel=v.combustivel, caixa=v.caixa, potencia=v.potencia, cilindrada=v.cilindrada, emissoes=v.emissoes, cor=v.cor, segmento=v.segmento, portas=v.portas, lugares=v.lugares, iva_dedutivel=v.iva_dedutivel, livro_revisoes=v.livro_revisoes, historico_manutencao=v.historico_manutencao, garantia_meses=v.garantia_meses, descricao=v.descricao, estado=v.estado, destaque=v.destaque, publication=v.publication where id=target;
 end if;
 delete from public.vehicle_features vf using public.features f
 where vf.vehicle_id=target and vf.feature_id=f.id
 and not exists (select 1 from unnest(equipment) n where lower(btrim(n))=lower(f.name));
 for item in select distinct btrim(n) from unnest(equipment) n order by 1 loop
 if length(item) not between 1 and 100 then raise exception 'invalid equipment'; end if;
 insert into public.features(name) values(item) on conflict (lower(name)) do update set name=public.features.name returning id into feature;
 insert into public.vehicle_features values(target,feature) on conflict do nothing;
 end loop;
 return target;
end $$;
