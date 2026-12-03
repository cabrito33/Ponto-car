-- The caller wraps this fixture in a rolled-back transaction on its disposable
-- stack and sets an active administrator's request.jwt.claims. Each vehicle
-- has fewer than 30 images plus upload reservations.
create temporary table pagination_vehicles(n integer primary key,id uuid not null);
insert into pagination_vehicles select n, gen_random_uuid() from generate_series(0,14) n;
insert into public.vehicles(id,slug,marca,modelo,ano,mes,km,preco,cor,segmento,portas,lugares,combustivel,caixa)
select id,'pagination-'||id,'QA','Pagination',2000,1,0,0,'QA','QA',4,4,'Diesel','Manual' from pagination_vehicles;
create temporary table pagination_photos as
select gen_random_uuid() as image_id,gen_random_uuid() as op_id,v.id as vehicle_id
from generate_series(0,202) idx(n) join pagination_vehicles v on v.n=idx.n%15;
insert into public.vehicle_images(id,vehicle_id,object_path,alt)
select image_id,vehicle_id,vehicle_id||'/'||image_id||'.webp','Legacy fixture' from pagination_photos;
insert into public.photo_operations(id,vehicle_id,image_id,requester,kind,revision,source_bucket,source_path,target_bucket)
select op_id,vehicle_id,gen_random_uuid(),auth.uid(),'upload',1,'vehicle-staging',vehicle_id||'/'||op_id||'/original','vehicle-drafts'
from pagination_photos;
grant select on pagination_photos to authenticated;
set local role authenticated;
do $$
declare first_page jsonb; next_page jsonb; operation_cursor uuid; missing_cursor text; operations integer; missing integer;
begin
  first_page:=public.photo_reconcile(200);
  if jsonb_array_length(first_page->'operations')<>200 or jsonb_array_length(first_page->'missing')<>200 then
    raise exception 'expected full diagnostic pages';
  end if;
  operation_cursor:=(first_page->'operations'->-1->>'cursor')::uuid;
  missing_cursor:=first_page->'missing'->-1->>'cursor';
  next_page:=public.photo_reconcile(200,p_operations_after=>operation_cursor);
  if next_page->'missing' is distinct from first_page->'missing' then raise exception 'operation cursor changed missing page'; end if;
  next_page:=public.photo_reconcile(200,p_missing_after=>missing_cursor);
  if next_page->'operations' is distinct from first_page->'operations' then raise exception 'missing cursor changed operation page'; end if;
  next_page:=public.photo_reconcile(200,p_operations_after=>operation_cursor,p_missing_after=>missing_cursor);
  select count(distinct (x->>'id')::uuid) into operations
    from jsonb_array_elements((first_page->'operations')||(next_page->'operations')) x
    join pagination_photos p on p.op_id=(x->>'id')::uuid;
  select count(distinct (x->>'image_id')::uuid) into missing
    from jsonb_array_elements((first_page->'missing')||(next_page->'missing')) x
    join pagination_photos p on p.image_id=(x->>'image_id')::uuid;
  if operations<>203 or missing<>203 then raise exception 'incomplete diagnostic pagination'; end if;
end $$;
