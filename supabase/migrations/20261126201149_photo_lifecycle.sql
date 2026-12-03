-- The operator provisions this membership separately. No Auth account or staff
-- profile is created by this migration. Removing membership revokes leases.
create table private.photo_processors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  publication_only boolean not null default false
);
alter table private.photo_processors enable row level security;
revoke all on private.photo_processors from public, anon, authenticated;
create function private.photo_processor_identity() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from private.photo_processors where user_id = auth.uid())
$$;
create function private.photo_worker() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from private.photo_processors p join auth.users u on u.id = p.user_id
    join auth.sessions s on s.user_id = u.id
    where p.user_id = auth.uid() and s.id::text = auth.jwt()->>'session_id'
      and (u.banned_until is null or u.banned_until <= now())
      and u.deleted_at is null and (s.not_after is null or s.not_after > now())
  )
$$;
create function private.photo_admin(user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.staff_profiles p join auth.users u on u.id=p.id
    where p.id=$1 and p.active and p.role='admin' and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
      and not exists (select from private.photo_processors w where w.user_id=p.id))
$$;
create function private.photo_worker_scope(publication boolean) returns boolean
language sql stable set search_path='' as $$
  select exists (select from private.photo_processors p
    where p.user_id=auth.uid() and p.publication_only=publication)
$$;
create or replace function private.is_catalog_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.photo_admin(auth.uid()) and exists (
    select from auth.sessions s where s.user_id=auth.uid()
      and s.id::text=auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after>now())
  )
$$;

-- Even public catalogue queries through a signed-in processing session are
-- restricted. A worker receives source bytes solely through its active lease.
do $$
declare t text;
begin
  foreach t in array array['vehicles','features','vehicle_features','vehicle_images'] loop
    execute format('create policy exclude_photo_processor on public.%I as restrictive for all to authenticated using (not (select private.photo_processor_identity())) with check (not (select private.photo_processor_identity()))', t);
  end loop;
end $$;

alter table public.vehicle_images
  add column photo_state text not null default 'legacy' check (photo_state in ('legacy','ready','published')),
  add column thumbnail_path text,
  add column manifest jsonb;
-- Retain the old path convention for imported rows and bind every generated
-- path to both the vehicle and the image. The operation and generation follow.
alter table public.vehicle_images drop constraint vehicle_images_check;
alter table public.vehicle_images add constraint vehicle_image_variant_paths check (
  (photo_state='legacy' and thumbnail_path is null and manifest is null
    and object_path ~ ('^'||vehicle_id||'/'||id||'\.(jpg|jpeg|png|webp)$'))
  or (photo_state in ('ready','published') and thumbnail_path is not null and manifest is not null
    and object_path ~ ('^'||vehicle_id||'/'||id||'/[0-9a-f-]{36}/[1-9][0-9]*/gallery\.webp$')
    and thumbnail_path = regexp_replace(object_path,'gallery\.webp$','thumbnail.webp')
    and (bucket='vehicle-published') = (photo_state='published'))
);
drop policy admin_manage on public.vehicle_images;
drop policy image_read on public.vehicle_images;
revoke insert, update, delete on public.vehicle_images from authenticated;
create policy admin_image_read on public.vehicle_images for select to authenticated using ((select public.is_catalog_admin()));
create policy image_read on public.vehicle_images for select to anon,authenticated using (
  photo_state='published' and exists (select from public.vehicles v where v.id=vehicle_id and v.publication='published')
);

create table public.photo_operations (
  id uuid primary key,
  vehicle_id uuid not null references public.vehicles on delete cascade,
  image_id uuid not null,
  requester uuid not null,
  kind text not null check (kind in ('upload','reprocess','publish')),
  state text not null default 'reserved' check (state in ('reserved','uploaded','processing','ready','failed','cancelled')),
  revision bigint not null,
  generation integer not null default 0,
  executor uuid,
  lease_until timestamptz,
  expires_at timestamptz not null default (clock_timestamp()+interval '24 hours'),
  source_bucket text not null,
  source_path text not null,
  source_thumbnail_path text,
  target_bucket text not null,
  gallery_path text,
  thumbnail_path text,
  manifest jsonb,
  failure text,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.photo_operations enable row level security;
revoke all on public.photo_operations from public, anon, authenticated;
grant select on public.photo_operations to authenticated;
create policy own_photo_operations on public.photo_operations for select to authenticated using (
  requester=(select auth.uid()) and (select public.is_catalog_admin())
);
create index photo_ops_vehicle on public.photo_operations(vehicle_id,image_id,state);
create index photo_ops_lease on public.photo_operations(lease_until) where state='processing';
create index photo_ops_source on public.photo_operations(source_bucket,source_path);
create index photo_ops_outputs on public.photo_operations(target_bucket,gallery_path);
create index photo_ops_thumbs on public.photo_operations(target_bucket,thumbnail_path);

-- Keep the validated draft locator privately, including while a published copy
-- is active. Old generation paths are never re-used.
create table private.photo_drafts (
  image_id uuid primary key references public.vehicle_images on delete cascade,
  gallery_path text not null unique,
  thumbnail_path text not null unique
);
alter table private.photo_drafts enable row level security;
revoke all on private.photo_drafts from public, anon, authenticated;
create table private.photo_cleanup (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  path text not null,
  requester uuid not null,
  executor uuid,
  lease_until timestamptz,
  completed_at timestamptz,
  failure text,
  unique(bucket,path)
);
alter table private.photo_cleanup enable row level security;
revoke all on private.photo_cleanup from public, anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vehicle-staging','vehicle-staging',false,12582912,array['image/jpeg','image/png','image/webp']);
update storage.buckets set allowed_mime_types=array['image/webp'], file_size_limit=4194304
where id in ('vehicle-drafts','vehicle-published');

alter table public.vehicle_activity add column executor uuid;
create function private.audit_photo() returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid();
  executor_id uuid;
  op public.photo_operations;
  old_values jsonb;
  new_values jsonb;
begin
  if tg_op='UPDATE' and old is not distinct from new then return null; end if;
  if private.photo_processor_identity() then
    -- Only finalization may mutate image rows using a worker session.
    select * into strict op from public.photo_operations where executor=auth.uid()
      and state='processing' and image_id=new.id and gallery_path=new.object_path;
    actor_id := op.requester;
    executor_id := auth.uid();
  end if;
  if tg_op <> 'INSERT' then
    old_values := jsonb_build_object('imagem',old.id,'estado',old.photo_state,'alt',old.alt,'posicao',old.position,'principal',old.is_primary);
  end if;
  if tg_op <> 'DELETE' then
    new_values := jsonb_build_object('imagem',new.id,'estado',new.photo_state,'alt',new.alt,'posicao',new.position,'principal',new.is_primary);
  end if;
  insert into public.vehicle_activity(vehicle_id,actor,executor,operation,previous,following)
  values(coalesce(new.vehicle_id,old.vehicle_id),actor_id,executor_id,'PHOTO_'||tg_op,old_values,new_values);
  -- The existing vehicle trigger advances its monotonic revision. The audit of
  -- the image above carries the human actor and executor separately.
  update public.vehicles set updated_at=clock_timestamp() where id=coalesce(new.vehicle_id,old.vehicle_id);
  return null;
end $$;
create trigger image_audit after insert or update or delete on public.vehicle_images
for each row execute function private.audit_photo();

create function private.photo_lock_vehicle(v uuid) returns public.vehicles
language plpgsql set search_path='' as $$
declare vehicle public.vehicles;
begin
  select * into strict vehicle from public.vehicles where id=v for update;
  return vehicle;
end $$;
create function private.photo_revision(actual bigint, expected bigint) returns void
language plpgsql set search_path='' as $$
begin
  if expected is distinct from actual then raise exception 'revision conflict' using errcode='40001'; end if;
end $$;
-- All transitions acquire vehicle before operation. Revocation of either
-- identity serializes with the transaction that commits the final metadata.
create function private.photo_lock_authority(actor_id uuid, worker boolean) returns void
language plpgsql set search_path='' as $$
begin
  if auth.uid() is null or actor_id is null or (not worker and auth.uid()<>actor_id) then raise insufficient_privilege; end if;
  -- PostgreSQL FOR SHARE conflicts with Auth ban updates and user deletion.
  -- Lock both users in UUID order before locking their dependent records.
  perform 1 from auth.users u where u.id in (actor_id,auth.uid()) order by u.id for share;
  -- The acting session must remain valid for both human and technical calls.
  -- Do not require an old human session for work already accepted by the worker.
  perform 1 from auth.sessions s where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid() for share;
  if not found then raise insufficient_privilege; end if;
  if worker then
    perform 1 from private.photo_processors where user_id=auth.uid() for share;
    if not found or not private.photo_worker() then raise insufficient_privilege; end if;
  end if;
  perform 1 from public.staff_profiles where id=actor_id and active and role='admin' for share;
  if not found or not private.photo_admin(actor_id) then raise insufficient_privilege; end if;
  if not worker and not private.is_catalog_admin() then raise insufficient_privilege; end if;
end $$;
create function private.photo_lock_op(op_id uuid, worker boolean) returns public.photo_operations
language plpgsql set search_path='' as $$
declare op public.photo_operations;
begin
  if worker and not private.photo_worker() then raise insufficient_privilege; end if;
  if not worker and not private.is_catalog_admin() then raise insufficient_privilege; end if;
  select * into strict op from public.photo_operations where id=op_id and (worker or requester=auth.uid());
  perform private.photo_lock_vehicle(op.vehicle_id);
  select * into strict op from public.photo_operations where id=op_id for update;
  perform private.photo_lock_authority(op.requester,worker);
  if worker and not private.photo_worker_scope(op.kind='publish') then raise insufficient_privilege; end if;
  return op;
end $$;

create function private.photo_request(p_operation uuid,p_vehicle uuid,p_revision bigint,p_kind text,p_image uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  op public.photo_operations; v public.vehicles; img public.vehicle_images;
  photo uuid := coalesce(p_image,gen_random_uuid());
  source_bucket text; source_path text; source_thumb text;
begin
  perform private.photo_lock_authority(auth.uid(),false);
  if p_kind is null or p_kind not in ('upload','reprocess','publish') or
    (p_kind='upload')<>(p_image is null) then raise exception 'invalid photo request'; end if;
  v:=private.photo_lock_vehicle(p_vehicle);
  select * into op from public.photo_operations where id=p_operation;
  if found then
    if op.requester<>auth.uid() or op.vehicle_id<>p_vehicle or op.kind<>p_kind
      or (p_image is not null and p_image<>op.image_id) then raise exception 'operation conflict'; end if;
    return to_jsonb(op);
  end if;
  perform private.photo_revision(v.revision,p_revision);
  if v.publication='archived' then raise exception 'archived vehicle'; end if;
  if p_kind='upload' then
    if (select count(*) from public.vehicle_images where vehicle_id=p_vehicle)
       +(select count(*) from public.photo_operations o where o.vehicle_id=p_vehicle and kind='upload'
         and state not in ('cancelled','ready') and expires_at>clock_timestamp())>=30 then
      raise exception 'photo limit reached' using errcode='23514';
    end if;
    source_bucket:='vehicle-staging'; source_path:=p_vehicle||'/'||p_operation||'/original';
  else
    select * into strict img from public.vehicle_images where id=p_image and vehicle_id=p_vehicle;
    if (p_kind='reprocess' and img.photo_state<>'legacy')
       or (p_kind='publish' and img.photo_state<>'ready') then raise exception 'invalid photo state'; end if;
    source_bucket:=img.bucket; source_path:=img.object_path; source_thumb:=img.thumbnail_path;
  end if;
  insert into public.photo_operations(id,vehicle_id,image_id,requester,kind,revision,source_bucket,source_path,source_thumbnail_path,target_bucket,manifest)
  values (p_operation,p_vehicle,photo,auth.uid(),p_kind,p_revision,source_bucket,source_path,source_thumb,
    case when p_kind='publish' then 'vehicle-published' else 'vehicle-drafts' end,img.manifest)
  returning * into op;
  return to_jsonb(op);
end $$;

create function private.photo_start(p_operation uuid,p_revision bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op public.photo_operations; v public.vehicles;
begin
  op:=private.photo_lock_op(p_operation,false);
  if op.state='ready' then return to_jsonb(op); end if;
  if op.state='cancelled' or op.expires_at<=clock_timestamp() then raise exception 'operation expired or cancelled'; end if;
  if op.state='processing' and op.lease_until>clock_timestamp() then return to_jsonb(op); end if;
  select * into strict v from public.vehicles where id=op.vehicle_id;
  perform private.photo_revision(v.revision,p_revision);
  if v.publication='archived' then raise exception 'archived vehicle'; end if;
  if not exists (select from storage.objects where bucket_id=op.source_bucket and name=op.source_path) then raise exception 'source missing'; end if;
  if op.kind<>'upload' and not exists (select from public.vehicle_images where id=op.image_id
    and vehicle_id=op.vehicle_id and bucket=op.source_bucket and object_path=op.source_path
    and photo_state=case op.kind when 'publish' then 'ready' else 'legacy' end) then raise exception 'source changed'; end if;
  update public.photo_operations set state='uploaded', revision=p_revision, failure=null,lease_until=null
    where id=p_operation returning * into op;
  return to_jsonb(op);
end $$;

create function private.photo_claim(p_operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op public.photo_operations; prefix text;
begin
  op:=private.photo_lock_op(p_operation,true);
  if op.state='ready' and op.executor=auth.uid() then return to_jsonb(op); end if;
  if op.expires_at<=clock_timestamp() or not (op.state='uploaded' or
    (op.state='processing' and op.lease_until<=clock_timestamp())) then raise exception 'operation not available'; end if;
  perform private.photo_revision((select revision from public.vehicles where id=op.vehicle_id),op.revision);
  -- Serialize lease admission across vehicles; one per requester, two globally.
  perform pg_advisory_xact_lock(48200311);
  if exists (select from public.photo_operations where state='processing' and lease_until>clock_timestamp() and requester=op.requester)
    or (select count(*) from public.photo_operations where state='processing' and lease_until>clock_timestamp())>=2 then
    raise exception 'processor busy' using errcode='55P03';
  end if;
  prefix:=op.vehicle_id||'/'||op.image_id||'/'||op.id||'/'||(op.generation+1)||'/';
  update public.photo_operations set state='processing', generation=generation+1, executor=auth.uid(),
    lease_until=least(clock_timestamp()+interval '90 seconds',expires_at),
    gallery_path=prefix||'gallery.webp',thumbnail_path=prefix||'thumbnail.webp'
    where id=p_operation returning * into op;
  return to_jsonb(op);
end $$;
create function private.photo_lease(op public.photo_operations, expected integer) returns void
language plpgsql set search_path='' as $$
begin
  if op.state<>'processing' or op.executor is distinct from auth.uid() or op.generation is distinct from expected
    or op.lease_until<=clock_timestamp() or op.expires_at<=clock_timestamp() then
    raise exception 'lease expired or superseded' using errcode='55000';
  end if;
end $$;

create function private.photo_variant_valid(v jsonb, max_side integer, max_bytes integer) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(jsonb_typeof(v)='object' and (v - array['width','height','size','sha256'])='{}'
    and jsonb_typeof(v->'width')='number' and jsonb_typeof(v->'height')='number' and jsonb_typeof(v->'size')='number'
    and (v->>'width') ~ '^[1-9][0-9]{0,3}$' and (v->>'height') ~ '^[1-9][0-9]{0,3}$'
    and (v->>'size') ~ '^[1-9][0-9]{0,6}$'
    and (v->>'width')::numeric<=max_side and (v->>'height')::numeric<=max_side and (v->>'size')::numeric<=max_bytes
    and jsonb_typeof(v->'sha256')='string' and (v->>'sha256') ~ '^[0-9a-f]{64}$',false)
$$;
create function private.photo_finish(p_operation uuid,p_generation integer,p_manifest jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op public.photo_operations; v public.vehicles; img public.vehicle_images;
begin
  op:=private.photo_lock_op(p_operation,true);
  if op.state='ready' and op.generation=p_generation and op.executor=auth.uid() and op.manifest=p_manifest then
    return to_jsonb(op);
  end if;
  perform private.photo_lease(op,p_generation);
  select * into strict v from public.vehicles where id=op.vehicle_id;
  perform private.photo_revision(v.revision,op.revision);
  if v.publication='archived' then raise exception 'archived vehicle'; end if;
  if not coalesce(jsonb_typeof(p_manifest)='object' and (p_manifest-array['version','gallery','thumbnail'])='{}'
    and jsonb_typeof(p_manifest->'version')='string' and (p_manifest->>'version') ~ '^[A-Za-z0-9._-]{1,64}$'
    and private.photo_variant_valid(p_manifest->'gallery',1920,4194304)
    and private.photo_variant_valid(p_manifest->'thumbnail',640,1048576),false) then raise exception 'invalid manifest'; end if;
  if op.kind='publish' and op.manifest is distinct from p_manifest then raise exception 'manifest mismatch'; end if;
  if not exists (select from storage.objects where bucket_id=op.target_bucket and name=op.gallery_path
      and metadata->>'mimetype'='image/webp' and metadata->>'size'=p_manifest->'gallery'->>'size')
    or not exists (select from storage.objects where bucket_id=op.target_bucket and name=op.thumbnail_path
      and metadata->>'mimetype'='image/webp' and metadata->>'size'=p_manifest->'thumbnail'->>'size')
    or exists (select from private.photo_cleanup where bucket=op.target_bucket and path in (op.gallery_path,op.thumbnail_path))
    then raise exception 'outputs unavailable'; end if;
  if op.kind='upload' then
    if (select count(*) from public.vehicle_images where vehicle_id=v.id)>=30 then raise exception 'photo limit reached'; end if;
    insert into public.vehicle_images(id,vehicle_id,object_path,thumbnail_path,manifest,photo_state,bucket,alt,position,is_primary)
      select op.image_id,v.id,op.gallery_path,op.thumbnail_path,p_manifest,'ready',op.target_bucket,
        left(v.marca||' '||v.modelo,240),coalesce(max(position)+1,0),count(*)=0
      from public.vehicle_images where vehicle_id=v.id;
  else
    select * into strict img from public.vehicle_images where id=op.image_id and vehicle_id=v.id;
    if img.object_path<>op.source_path or img.bucket<>op.source_bucket or img.photo_state<>
      (case when op.kind='publish' then 'ready' else 'legacy' end) then raise exception 'source changed'; end if;
    update public.vehicle_images set object_path=op.gallery_path,thumbnail_path=op.thumbnail_path,
      manifest=p_manifest,photo_state=case when op.kind='publish' then 'published' else 'ready' end,
      bucket=op.target_bucket where id=img.id;
  end if;
  if op.kind in ('upload','reprocess') then
    insert into private.photo_drafts(image_id,gallery_path,thumbnail_path) values(op.image_id,op.gallery_path,op.thumbnail_path);
  end if;
  update public.photo_operations set state='ready',manifest=p_manifest,lease_until=null,
    revision=(select revision from public.vehicles where id=v.id) where id=op.id returning * into op;
  return to_jsonb(op);
end $$;
create function private.photo_status(p_operation uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare op public.photo_operations;
begin
  select * into strict op from public.photo_operations where id=p_operation and
    ((requester=auth.uid() and private.is_catalog_admin()) or
       (private.photo_worker() and private.photo_worker_scope(kind='publish')
         and executor=auth.uid() and private.photo_admin(requester)));
  return to_jsonb(op);
end $$;
create function private.photo_fail(p_operation uuid,p_generation integer,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op public.photo_operations;
begin
  op:=private.photo_lock_op(p_operation,true);
  perform private.photo_lease(op,p_generation);
  -- Accept operational codes only, never full exception messages, URLs or JWTs.
  if p_reason is null or p_reason not in ('invalid_image','source_missing','output_invalid','storage_error','timeout','revision_conflict','processing_error')
    then raise exception 'invalid failure code'; end if;
  update public.photo_operations set state='failed',failure=p_reason,lease_until=null where id=op.id returning * into op;
  return to_jsonb(op);
end $$;
create function private.photo_cancel(p_operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op public.photo_operations;
begin
  op:=private.photo_lock_op(p_operation,false);
  if op.state='ready' then raise exception 'photo already finalized'; end if;
  update public.photo_operations set state='cancelled',lease_until=null where id=op.id returning * into op;
  return to_jsonb(op);
end $$;

create function private.photo_edit_gallery(p_vehicle uuid,p_revision bigint,p_items jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare v public.vehicles; item jsonb; ids uuid[]:='{}'; principal uuid; n integer:=0; title text; image uuid;
begin
  perform private.photo_lock_authority(auth.uid(),false);
  v:=private.photo_lock_vehicle(p_vehicle);
  perform private.photo_revision(v.revision,p_revision);
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'invalid gallery'; end if;
  if jsonb_array_length(p_items)<>(select count(*) from public.vehicle_images where vehicle_id=p_vehicle)
    then raise exception 'incomplete gallery'; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    title:=btrim(item->>'alt'); image:=(item->>'id')::uuid;
    if image is null or title is null or length(title) not between 1 and 240 or jsonb_typeof(item->'alt')<>'string'
      or jsonb_typeof(item->'is_primary') is distinct from 'boolean' or image=any(ids)
      or not exists (select from public.vehicle_images where id=image and vehicle_id=p_vehicle) then raise exception 'invalid gallery item'; end if;
    ids:=array_append(ids,image);
    if (item->>'is_primary')::boolean then
      if principal is not null then raise exception 'multiple primary images'; end if;
      principal:=image;
    end if;
  end loop;
  if cardinality(ids)>0 and principal is null then raise exception 'primary image required'; end if;
  update public.vehicle_images set is_primary=false where vehicle_id=p_vehicle and is_primary and id<>principal;
  for item in select value from jsonb_array_elements(p_items) loop
    image:=(item->>'id')::uuid; title:=btrim(item->>'alt');
    update public.vehicle_images set alt=title,position=n,is_primary=(id=principal)
      where id=image and (alt,position,is_primary) is distinct from (title,n,image=principal);
    n:=n+1;
  end loop;
  return (select revision from public.vehicles where id=p_vehicle);
end $$;
create function private.photo_withdraw(image uuid) returns void language plpgsql set search_path='' as $$
declare d private.photo_drafts;
begin
  select * into strict d from private.photo_drafts where image_id=image;
  update public.vehicle_images set bucket='vehicle-drafts',photo_state='ready',
    object_path=d.gallery_path,thumbnail_path=d.thumbnail_path where id=image;
end $$;
create function private.photo_remove(p_vehicle uuid,p_image uuid,p_revision bigint,p_action text) returns bigint
language plpgsql security definer set search_path='' as $$
declare v public.vehicles; img public.vehicle_images;
begin
  perform private.photo_lock_authority(auth.uid(),false);
  v:=private.photo_lock_vehicle(p_vehicle);
  perform private.photo_revision(v.revision,p_revision);
  select * into strict img from public.vehicle_images where id=p_image and vehicle_id=p_vehicle;
  if p_action='unpublish' and img.photo_state='published' then perform private.photo_withdraw(p_image);
  elsif p_action='remove' then
    delete from public.vehicle_images where id=p_image;
    if img.is_primary then
      update public.vehicle_images set is_primary=true where id=(
        select id from public.vehicle_images where vehicle_id=p_vehicle order by position,id limit 1);
    end if;
  else raise exception 'invalid photo action'; end if;
  update public.photo_operations set state='cancelled',lease_until=null
    where vehicle_id=p_vehicle and image_id=p_image and state not in ('ready','cancelled');
  return (select revision from public.vehicles where id=p_vehicle);
end $$;
create function private.photo_unpublish_vehicle() returns trigger language plpgsql security definer set search_path='' as $$
declare image uuid;
begin
  update public.photo_operations set state='cancelled',lease_until=null
    where vehicle_id=new.id and kind='publish' and state not in ('ready','cancelled');
  for image in select id from public.vehicle_images where vehicle_id=new.id and photo_state='published' loop
    perform private.photo_withdraw(image);
  end loop;
  return null;
end $$;
create trigger withdraw_vehicle_images after update of publication on public.vehicles for each row
when (old.publication is distinct from new.publication and new.publication in ('draft','archived'))
execute function private.photo_unpublish_vehicle();

-- Updating only the revision after an image/equipment trigger already has a
-- dedicated audit entry. Do not manufacture a second mechanical vehicle edit.
create or replace function private.record_vehicle() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and (to_jsonb(old)-array['updated_at','revision'])=(to_jsonb(new)-array['updated_at','revision']) then return null; end if;
  insert into public.vehicle_activity(vehicle_id,actor,operation,previous,following)
  values(coalesce(new.id,old.id),auth.uid(),tg_op,to_jsonb(old)-'updated_at',to_jsonb(new)-'updated_at');
  return null;
end $$;
-- A detached object ages for 24 hours, even if its Storage creation timestamp
-- predates the withdrawal. Canonical private drafts can survive publication.
create table private.photo_retired (
  bucket text not null, path text not null, retired_at timestamptz not null,
  primary key(bucket,path)
);
alter table private.photo_retired enable row level security;
revoke all on private.photo_retired from public,anon,authenticated;
create function private.photo_retire(b text,p text) returns void language sql set search_path='' as $$
  insert into private.photo_retired(bucket,path,retired_at)
  select b,p,clock_timestamp() where p is not null
  on conflict(bucket,path) do update set retired_at=excluded.retired_at
$$;
create function private.photo_retire_image() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' or (new.bucket,new.object_path) is distinct from (old.bucket,old.object_path) then
    perform private.photo_retire(old.bucket,old.object_path);
    perform private.photo_retire(old.bucket,old.thumbnail_path);
  end if;
  return null;
end $$;
create trigger retire_image after delete or update of bucket,object_path on public.vehicle_images
for each row execute function private.photo_retire_image();
create function private.photo_retire_draft() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform private.photo_retire('vehicle-drafts',old.gallery_path);
  perform private.photo_retire('vehicle-drafts',old.thumbnail_path);
  return null;
end $$;
create trigger retire_draft after delete on private.photo_drafts for each row execute function private.photo_retire_draft();
create function private.photo_retire_attempt() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.state='processing' and (new.state<>'processing' or old.generation<>new.generation) then
    perform private.photo_retire(old.target_bucket,old.gallery_path);
    perform private.photo_retire(old.target_bucket,old.thumbnail_path);
  end if;
  if old.kind='upload' and new.state in ('cancelled','ready') and old.state<>new.state then
    perform private.photo_retire(old.source_bucket,old.source_path);
  end if;
  return null;
end $$;
create trigger retire_attempt after update of state,generation on public.photo_operations
for each row execute function private.photo_retire_attempt();

create function private.photo_referenced(b text,p text) returns boolean language sql stable set search_path='' as $$
  select exists (select from public.vehicle_images where bucket=b and p in (object_path,thumbnail_path))
    or (b='vehicle-drafts' and exists (select from private.photo_drafts where p in (gallery_path,thumbnail_path)))
    or exists (select from public.photo_operations o where o.expires_at>statement_timestamp() and state not in ('ready','cancelled')
      and ((source_bucket=b and p in (source_path,source_thumbnail_path)) or
        (target_bucket=b and state='processing' and p in (gallery_path,thumbnail_path))))
$$;
create function private.photo_eligible(b text,p text) returns boolean language sql stable set search_path='' as $$
  select b in ('vehicle-staging','vehicle-published','vehicle-drafts') and exists (
    select from storage.objects where bucket_id=b and name=p and created_at<=statement_timestamp()-interval '24 hours'
  ) and not private.photo_referenced(b,p)
    and not exists (select from private.photo_retired where bucket=b and path=p and retired_at>statement_timestamp()-interval '24 hours')
$$;
create function private.photo_reconcile(p_limit integer,p_after text default '',p_operations_after uuid default null,
  p_missing_after text default '',p_cleanup_after text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare candidates jsonb; pending jsonb; missing jsonb; cleanup jsonb;
begin
  if not private.is_catalog_admin() then raise insufficient_privilege; end if;
  if p_limit is null or p_limit not between 1 and 200 then raise exception 'invalid page size'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.cursor),'[]') into candidates from (
    select o.bucket_id as bucket,o.name as path,c.id as claim_id,c.failure,o.bucket_id||'/'||o.name as cursor
    from storage.objects o left join private.photo_cleanup c on c.bucket=o.bucket_id and c.path=o.name
    where o.bucket_id||'/'||o.name>p_after and private.photo_eligible(o.bucket_id,o.name)
      and c.completed_at is null order by cursor limit p_limit
  ) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.cursor),'[]') into pending from (
    select id,vehicle_id,image_id,kind,state,generation,expires_at,lease_until,failure,id as cursor
    from public.photo_operations where state not in ('ready','cancelled')
      and (p_operations_after is null or id>p_operations_after) order by id limit p_limit
  ) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.cursor),'[]') into missing from (
    select i.id as image_id,r.bucket,r.path,i.id||'/'||r.bucket||'/'||r.path as cursor
    from public.vehicle_images i left join private.photo_drafts d on d.image_id=i.id
    cross join lateral (select distinct * from (values(i.bucket,i.object_path),(i.bucket,i.thumbnail_path),
      ('vehicle-drafts',d.gallery_path),('vehicle-drafts',d.thumbnail_path)) loc(bucket,path)) r
    where r.path is not null and i.id||'/'||r.bucket||'/'||r.path>p_missing_after
      and not exists (select from storage.objects where bucket_id=r.bucket and name=r.path)
    order by cursor limit p_limit
  ) x;
  -- Retain discovery of an unfinished claim after Storage deleted its object
  -- but the worker lost the response or stopped before recording completion.
  select coalesce(jsonb_agg(to_jsonb(x) order by x.cursor),'[]') into cleanup from (
    select id,bucket,path,requester,lease_until,failure,bucket||'/'||path as cursor
    from private.photo_cleanup where completed_at is null and bucket||'/'||path>p_cleanup_after
    order by cursor limit p_limit
  ) x;
  return jsonb_build_object('candidates',candidates,'operations',pending,'missing',missing,'cleanup',cleanup);
end $$;
create function private.photo_cleanup_request(p_bucket text,p_path text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c private.photo_cleanup;
begin
  perform private.photo_lock_authority(auth.uid(),false);
  -- Serialize against gallery/finalization for every possible generated path.
  perform 1 from public.vehicles where id::text=split_part(p_path,'/',1) for update;
  if not private.photo_eligible(p_bucket,p_path) and not exists (
    select from private.photo_cleanup where bucket=p_bucket and path=p_path and completed_at is null
      and not private.photo_referenced(p_bucket,p_path)
      and not exists(select from storage.objects where bucket_id=p_bucket and name=p_path)
  ) then raise exception 'object retained'; end if;
  insert into private.photo_cleanup(bucket,path,requester) values(p_bucket,p_path,auth.uid())
  on conflict(bucket,path) do update set requester=excluded.requester,executor=null,lease_until=null,failure=null
    where private.photo_cleanup.completed_at is null and (private.photo_cleanup.lease_until is null
      or private.photo_cleanup.lease_until<=clock_timestamp()) returning * into c;
  if not found then raise exception 'cleanup busy'; end if;
  return to_jsonb(c);
end $$;
create function private.photo_cleanup_claim(p_claim uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c private.photo_cleanup;
begin
  if not private.photo_worker() then raise insufficient_privilege; end if;
  select * into strict c from private.photo_cleanup where id=p_claim for update;
  perform private.photo_lock_authority(c.requester,true);
  if not private.photo_worker_scope(false) then raise insufficient_privilege; end if;
  if c.completed_at is not null then return to_jsonb(c); end if;
  if c.lease_until>clock_timestamp() then raise exception 'cleanup busy'; end if;
  if private.photo_referenced(c.bucket,c.path) then raise exception 'object retained'; end if;
  -- Removal may have succeeded even when its response was lost.
  if not exists (select from storage.objects where bucket_id=c.bucket and name=c.path) then
    update private.photo_cleanup set completed_at=clock_timestamp(),lease_until=null where id=c.id returning * into c;
  else
    update private.photo_cleanup set executor=auth.uid(),lease_until=clock_timestamp()+interval '90 seconds',failure=null
      where id=c.id returning * into c;
  end if;
  return to_jsonb(c);
end $$;
create function private.photo_cleanup_finish(p_claim uuid,p_lease timestamptz,p_failed boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c private.photo_cleanup;
begin
  if not private.photo_worker() then raise insufficient_privilege; end if;
  select * into strict c from private.photo_cleanup where id=p_claim for update;
  perform private.photo_lock_authority(c.requester,true);
  if not private.photo_worker_scope(false) then raise insufficient_privilege; end if;
  if c.completed_at is not null then return to_jsonb(c); end if;
  if c.executor is distinct from auth.uid() or c.lease_until is null or c.lease_until is distinct from p_lease
    or c.lease_until<=clock_timestamp() then raise exception 'cleanup lease expired'; end if;
  if not exists(select from storage.objects where bucket_id=c.bucket and name=c.path) then
    update private.photo_cleanup set completed_at=clock_timestamp(),lease_until=null where id=c.id returning * into c;
  elsif p_failed then
    update private.photo_cleanup set lease_until=null,failure='storage_error' where id=c.id returning * into c;
  else raise exception 'object still exists'; end if;
  return to_jsonb(c);
end $$;

-- No general SELECT for Storage: it also authorizes signed URLs. Permit only
-- authenticated GET, exact leased inputs/outputs, and claimed delete_many.
drop policy catalog_object_manage on storage.objects;
drop policy catalog_object_read on storage.objects;
create policy photo_public_bytes on storage.objects for select to anon,authenticated using (
  bucket_id='vehicle-published' and storage.allow_only_operation('object.get_authenticated') and exists (
    select from public.vehicle_images i where i.photo_state='published' and i.bucket=bucket_id
      and storage.objects.name in (i.object_path,i.thumbnail_path) and exists
      (select from public.vehicles v where v.id=i.vehicle_id and v.publication='published')
  )
);
create function private.photo_storage_admin_read(b text,p text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.is_catalog_admin() and (exists (select from public.vehicle_images where bucket=b and p in (object_path,thumbnail_path))
    or (b='vehicle-drafts' and exists (select from private.photo_drafts where p in (gallery_path,thumbnail_path))))
$$;
create function private.photo_storage_stage(b text,p text) returns boolean
language sql stable security definer set search_path='' as $$
  select b='vehicle-staging' and private.is_catalog_admin() and exists (
    select from public.photo_operations where requester=auth.uid() and kind='upload' and state='reserved'
      and expires_at>statement_timestamp() and source_bucket=b and source_path=p
  ) and not exists (select from private.photo_cleanup where bucket=b and path=p)
$$;
create function private.photo_storage_worker(b text,p text,write_output boolean) returns boolean
language sql stable security definer set search_path='' as $$
  select private.photo_worker() and exists (
    select from public.photo_operations o where o.executor=auth.uid() and state='processing' and lease_until>statement_timestamp()
       and private.photo_worker_scope(o.kind='publish')
       and private.photo_admin(o.requester) and ((target_bucket=b and p in (gallery_path,thumbnail_path))
        or (not write_output and source_bucket=b and p in (source_path,source_thumbnail_path)))
  ) and not exists (select from private.photo_cleanup where bucket=b and path=p)
$$;
create function private.photo_storage_cleanup(b text,p text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.photo_worker() and private.photo_worker_scope(false) and exists (
    select from private.photo_cleanup c where c.bucket=b and c.path=p and c.executor=auth.uid()
      and c.lease_until>statement_timestamp() and c.completed_at is null and private.photo_admin(c.requester)
  ) and not private.photo_referenced(b,p)
$$;
create policy photo_private_bytes on storage.objects for select to authenticated using (
  storage.allow_only_operation('object.get_authenticated') and
    (private.photo_storage_admin_read(bucket_id,name) or private.photo_storage_worker(bucket_id,name,false))
);
create policy photo_staging_upload on storage.objects for insert to authenticated with check (
  storage.allow_only_operation('object.upload') and private.photo_storage_stage(bucket_id,name)
);
create policy photo_outputs_upload on storage.objects for insert to authenticated with check (
  storage.allow_only_operation('object.upload') and private.photo_storage_worker(bucket_id,name,true)
);
create policy photo_cleanup_select on storage.objects for select to authenticated using (
  storage.allow_only_operation('object.delete_many') and private.photo_storage_cleanup(bucket_id,name)
);
create policy photo_cleanup_delete on storage.objects for delete to authenticated using (
  storage.allow_only_operation('object.delete_many') and private.photo_storage_cleanup(bucket_id,name)
);

-- Only these private bodies and RLS predicates are callable by API roles.
-- Trigger functions and internal authorization/locking helpers remain private.
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace='private'::regnamespace and
    (left(proname,6)='photo_' or proname='audit_photo') loop
    execute format('revoke all on function %s from public, anon, authenticated',f);
  end loop;
end $$;
grant execute on function private.photo_processor_identity(),private.photo_storage_admin_read(text,text),
  private.photo_storage_stage(text,text),private.photo_storage_worker(text,text,boolean),private.photo_storage_cleanup(text,text) to authenticated;

create function public.photo_request(p_operation uuid,p_vehicle uuid,p_revision bigint,p_kind text,p_image uuid default null) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_request(p_operation,p_vehicle,p_revision,p_kind,p_image)
$$;
revoke all on function public.photo_request(uuid,uuid,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.photo_request(uuid,uuid,bigint,text,uuid), private.photo_request(uuid,uuid,bigint,text,uuid) to authenticated;

create function public.photo_start(p_operation uuid,p_revision bigint) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_start(p_operation,p_revision)
$$;
revoke all on function public.photo_start(uuid,bigint) from public,anon,authenticated;
grant execute on function public.photo_start(uuid,bigint), private.photo_start(uuid,bigint) to authenticated;

create function public.photo_claim(p_operation uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_claim(p_operation)
$$;
revoke all on function public.photo_claim(uuid) from public,anon,authenticated;
grant execute on function public.photo_claim(uuid), private.photo_claim(uuid) to authenticated;

create function public.photo_finish(p_operation uuid,p_generation integer,p_manifest jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_finish(p_operation,p_generation,p_manifest)
$$;
revoke all on function public.photo_finish(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.photo_finish(uuid,integer,jsonb), private.photo_finish(uuid,integer,jsonb) to authenticated;

create function public.photo_fail(p_operation uuid,p_generation integer,p_reason text) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_fail(p_operation,p_generation,p_reason)
$$;
revoke all on function public.photo_fail(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.photo_fail(uuid,integer,text), private.photo_fail(uuid,integer,text) to authenticated;

create function public.photo_status(p_operation uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.photo_status(p_operation)
$$;
revoke all on function public.photo_status(uuid) from public,anon,authenticated;
grant execute on function public.photo_status(uuid), private.photo_status(uuid) to authenticated;

create function public.photo_cancel(p_operation uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_cancel(p_operation)
$$;
revoke all on function public.photo_cancel(uuid) from public,anon,authenticated;
grant execute on function public.photo_cancel(uuid), private.photo_cancel(uuid) to authenticated;

create function public.photo_edit_gallery(p_vehicle uuid,p_revision bigint,p_items jsonb) returns bigint
language sql security invoker set search_path='' as $$
  select private.photo_edit_gallery(p_vehicle,p_revision,p_items)
$$;
revoke all on function public.photo_edit_gallery(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.photo_edit_gallery(uuid,bigint,jsonb), private.photo_edit_gallery(uuid,bigint,jsonb) to authenticated;

create function public.photo_remove(p_vehicle uuid,p_image uuid,p_revision bigint,p_action text) returns bigint
language sql security invoker set search_path='' as $$
  select private.photo_remove(p_vehicle,p_image,p_revision,p_action)
$$;
revoke all on function public.photo_remove(uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.photo_remove(uuid,uuid,bigint,text), private.photo_remove(uuid,uuid,bigint,text) to authenticated;

create function public.photo_reconcile(p_limit integer,p_after text default '',p_operations_after uuid default null,
  p_missing_after text default '',p_cleanup_after text default '') returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.photo_reconcile(p_limit,p_after,p_operations_after,p_missing_after,p_cleanup_after)
$$;
revoke all on function public.photo_reconcile(integer,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.photo_reconcile(integer,text,uuid,text,text), private.photo_reconcile(integer,text,uuid,text,text) to authenticated;

create function public.photo_cleanup_request(p_bucket text,p_path text) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_cleanup_request(p_bucket,p_path)
$$;
revoke all on function public.photo_cleanup_request(text,text) from public,anon,authenticated;
grant execute on function public.photo_cleanup_request(text,text), private.photo_cleanup_request(text,text) to authenticated;

create function public.photo_cleanup_claim(p_claim uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_cleanup_claim(p_claim)
$$;
revoke all on function public.photo_cleanup_claim(uuid) from public,anon,authenticated;
grant execute on function public.photo_cleanup_claim(uuid), private.photo_cleanup_claim(uuid) to authenticated;

create function public.photo_cleanup_finish(p_claim uuid,p_lease timestamptz,p_failed boolean) returns jsonb
language sql security invoker set search_path='' as $$
  select private.photo_cleanup_finish(p_claim,p_lease,p_failed)
$$;
revoke all on function public.photo_cleanup_finish(uuid,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.photo_cleanup_finish(uuid,timestamptz,boolean), private.photo_cleanup_finish(uuid,timestamptz,boolean) to authenticated;
