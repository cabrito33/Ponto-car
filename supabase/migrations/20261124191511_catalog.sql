-- All client-facing privileges are explicit, including on projects with legacy default grants.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.staff_profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (btrim(name) <> ''),
  role text not null default 'staff' check (role in ('staff','admin')),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.staff_profiles enable row level security;
revoke all on public.staff_profiles from public, anon, authenticated;
-- The RPC only evaluates the caller. No client needs to see or write profiles.
create function private.is_catalog_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_profiles where id = (select auth.uid()) and active and role = 'admin')
$$;
create function public.is_catalog_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select private.is_catalog_admin()
$$;
revoke all on function public.is_catalog_admin() from public, anon, authenticated;
grant execute on function public.is_catalog_admin() to authenticated;

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  marca text not null check (btrim(marca) <> ''), modelo text not null check (btrim(modelo) <> ''),
  versao text not null default '', ano smallint not null check (ano between 1886 and 2200),
  mes smallint not null check (mes between 1 and 12), km integer not null check (km >= 0),
  preco numeric(12,2) not null check (preco >= 0 and preco <> 'NaN'),
  preco_anterior numeric(12,2) check (preco_anterior >= 0 and preco_anterior <> 'NaN'),
  combustivel text not null check (combustivel in ('Gasolina','Diesel','Híbrido','Elétrico','GPL')),
  caixa text not null check (caixa in ('Manual','Automática')),
  potencia integer check (potencia > 0), cilindrada integer check (cilindrada >= 0),
  emissoes integer check (emissoes >= 0), cor text not null, segmento text not null,
  portas smallint not null check (portas > 0), lugares smallint not null check (lugares > 0),
  iva_dedutivel boolean not null default false, livro_revisoes boolean not null default false,
  historico_manutencao text check (btrim(historico_manutencao) <> ''),
  garantia_meses smallint check (garantia_meses >= 0), descricao text not null default '',
  estado text not null default 'Disponível' check (estado in ('Disponível','Reservado','Vendido')),
  publication text not null default 'draft' check (publication in ('draft','published','archived')),
  destaque boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index vehicles_catalog_idx on public.vehicles (publication, estado, created_at desc, id);
create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles on delete cascade,
  bucket text not null default 'vehicle-drafts' check (bucket in ('vehicle-drafts','vehicle-published')),
  object_path text not null,
  alt text not null check (btrim(alt) <> ''), position integer not null default 0 check (position >= 0),
  is_primary boolean not null default false, created_at timestamptz not null default now(),
  check (object_path ~ ('^' || vehicle_id::text || '/' || id::text || '\.(jpg|jpeg|png|webp)$')),
  unique (bucket,object_path)
);
create unique index vehicle_image_cover_idx on public.vehicle_images (vehicle_id) where is_primary;
create index vehicle_images_order_idx on public.vehicle_images (vehicle_id, position, id);
create table public.features (
  id uuid primary key default gen_random_uuid(), name text not null check (name = btrim(name) and name <> '')
);
create unique index features_name_idx on public.features (lower(name));
create table public.vehicle_features (
  vehicle_id uuid not null references public.vehicles on delete cascade,
  feature_id uuid not null references public.features on delete cascade,
  primary key (vehicle_id,feature_id)
);
create index vehicle_features_feature_idx on public.vehicle_features(feature_id);

create function private.touch_updated() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger staff_updated before update on public.staff_profiles for each row execute function private.touch_updated();
create trigger vehicles_updated before update on public.vehicles for each row execute function private.touch_updated();
create function private.stamp_publication() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.publication = 'published' then
    if tg_op = 'INSERT' or old.publication <> 'published' then new.published_at := now();
    else new.published_at := old.published_at; end if;
  else new.published_at := null; end if;
  return new;
end $$;
create trigger vehicle_publication before insert or update on public.vehicles for each row execute function private.stamp_publication();
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_catalog_admin() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['vehicles','vehicle_images','vehicle_features','features'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to anon, authenticated',t);
    execute format('grant insert, update, delete on public.%I to authenticated',t);
    execute format('create policy admin_manage on public.%I for all to authenticated using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()))',t);
  end loop;
end $$;
create policy catalog_read on public.vehicles for select to anon, authenticated using (publication = 'published');
create policy image_read on public.vehicle_images for select to anon, authenticated using (
  bucket = 'vehicle-published' and exists (select 1 from public.vehicles v where v.id = vehicle_id and publication = 'published')
);
create policy association_read on public.vehicle_features for select to anon, authenticated using (
  exists (select 1 from public.vehicles v where v.id = vehicle_id and publication = 'published')
);
create policy equipment_read on public.features for select to anon, authenticated using (
  exists (select 1 from public.vehicle_features vf where vf.feature_id = features.id)
);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
select b,b,false,8388608,array['image/jpeg','image/png','image/webp']
from unnest(array['vehicle-drafts','vehicle-published']) b;
create policy catalog_object_read on storage.objects for select to anon,authenticated using (
  bucket_id = 'vehicle-published' and storage.allow_only_operation('object.get_authenticated') and exists (
    select 1 from public.vehicle_images i join public.vehicles v on v.id = i.vehicle_id
    where i.bucket = bucket_id and i.object_path = storage.objects.name and v.publication = 'published'
  )
);
create policy catalog_object_manage on storage.objects for all to authenticated using (
  bucket_id in ('vehicle-drafts','vehicle-published') and (select public.is_catalog_admin())
) with check (
  bucket_id in ('vehicle-drafts','vehicle-published') and (select public.is_catalog_admin())
  and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
  and exists (select 1 from public.vehicles v where v.id::text = split_part(name,'/',1))
);
