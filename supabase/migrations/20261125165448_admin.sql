create table public.vehicle_activity (
 id uuid primary key default gen_random_uuid(), vehicle_id uuid not null, actor uuid, occurred_at timestamptz not null default clock_timestamp(),
 operation text not null, previous jsonb, following jsonb
);
create index activity_time on public.vehicle_activity(occurred_at desc,id);
create index activity_vehicle on public.vehicle_activity(vehicle_id,occurred_at desc);
alter table public.vehicle_activity enable row level security;
revoke all on public.vehicle_activity from public,anon,authenticated;
grant select on public.vehicle_activity to authenticated;
create policy admin_activity on public.vehicle_activity for select to authenticated using ((select public.is_catalog_admin()));
create function private.record_vehicle() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and (to_jsonb(old)-'updated_at')=(to_jsonb(new)-'updated_at') then return null; end if;
 insert into public.vehicle_activity(vehicle_id,actor,operation,previous,following)
 values(coalesce(new.id,old.id),auth.uid(),tg_op,to_jsonb(old)-'updated_at',to_jsonb(new)-'updated_at');
 return null;
end $$;
revoke all on function private.record_vehicle() from public,anon,authenticated;
create trigger vehicle_audit after insert or update or delete on public.vehicles for each row execute function private.record_vehicle();

create function public.inventory_totals() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total',count(*),'Disponível',count(*) filter(where estado='Disponível'),'Reservado',count(*) filter(where estado='Reservado'),'Vendido',count(*) filter(where estado='Vendido'),
 'draft',count(*) filter(where publication='draft'),'published',count(*) filter(where publication='published'),'archived',count(*) filter(where publication='archived'),
 'valor',coalesce(sum(preco) filter(where publication='published' and estado='Disponível'),0))
 from public.vehicles having public.is_catalog_admin()
$$;

create function public.save_vehicle(target uuid, revision text, fields jsonb, equipment text[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare v public.vehicles; current_vehicle public.vehicles; item text; feature uuid;
begin
 if not public.is_catalog_admin() then raise insufficient_privilege; end if;
 if cardinality(equipment)>100 then raise exception 'invalid equipment'; end if;
 select * into v from jsonb_populate_record(null::public.vehicles,fields);
 if revision='' then
 insert into public.vehicles(id,slug,marca,modelo,versao,ano,mes,km,preco,preco_anterior,combustivel,caixa,potencia,cilindrada,emissoes,cor,segmento,portas,lugares,iva_dedutivel,livro_revisoes,historico_manutencao,garantia_meses,descricao,estado,destaque) values(target,v.slug,v.marca,v.modelo,v.versao,v.ano,v.mes,v.km,v.preco,v.preco_anterior,v.combustivel,v.caixa,v.potencia,v.cilindrada,v.emissoes,v.cor,v.segmento,v.portas,v.lugares,v.iva_dedutivel,v.livro_revisoes,v.historico_manutencao,v.garantia_meses,v.descricao,v.estado,v.destaque);
 else
 select * into current_vehicle from public.vehicles where id=target for update;
 if not found or current_vehicle.updated_at <> revision::timestamptz or revision is null then raise exception 'revision conflict' using errcode='40001'; end if;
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
revoke all on function public.inventory_totals(),public.save_vehicle(uuid,text,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.inventory_totals(),public.save_vehicle(uuid,text,jsonb,text[]) to authenticated;

-- Also enforce the workflow for authorized direct Data API writes.
create function private.validate_publication() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' and new.publication <> 'draft' then raise exception 'create draft first'; end if;
 if tg_op='UPDATE' and old.publication='archived' and new.publication='published' then raise exception 'restore first'; end if;
 return new;
end $$;
revoke all on function private.validate_publication() from public,anon,authenticated;
create trigger validate_publication before insert or update on public.vehicles for each row execute function private.validate_publication();

create function private.record_equipment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' then
   insert into public.vehicle_activity(vehicle_id,actor,operation,previous)
   values(old.vehicle_id,auth.uid(),'UPDATE',jsonb_build_object('equipamento',old.feature_id));
   update public.vehicles set updated_at=clock_timestamp() where id=old.vehicle_id;
 end if;
 if tg_op<>'DELETE' then
   insert into public.vehicle_activity(vehicle_id,actor,operation,following)
   values(new.vehicle_id,auth.uid(),'UPDATE',jsonb_build_object('equipamento',new.feature_id));
   update public.vehicles set updated_at=clock_timestamp() where id=new.vehicle_id;
 end if;
 return null;
end $$;
revoke all on function private.record_equipment() from public,anon,authenticated;
create trigger equipment_audit after insert or update or delete on public.vehicle_features
 for each row execute function private.record_equipment();
