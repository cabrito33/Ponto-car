import 'server-only';
import type { QueryData } from '@supabase/supabase-js';
import { cache } from 'react';
import { connection } from 'next/server';
import { getSimilarCars } from '../data';
import type { Car } from '../types';
import { publicClient } from '../supabase/public';
import { fromRow } from './row';

export const demoMode = (process.env.CATALOG_MODE ?? 'demo') === 'demo';
type Scope = 'available' | 'all' | 'slug';
type CatalogResult = { ok: true; cars: Car[] } | { ok: false };
const fields = 'id,slug,marca,modelo,versao,ano,mes,km,preco,preco_anterior,potencia,cilindrada,emissoes,combustivel,caixa,estado,cor,portas,lugares,segmento,descricao,iva_dedutivel,livro_revisoes,historico_manutencao,garantia_meses,destaque,created_at,vehicle_images(id,alt,position,is_primary,photo_state,manifest),vehicle_features(features(name))';

function publishedQuery(client: ReturnType<typeof publicClient>) {
  return client.from('vehicles').select(fields).eq('publication', 'published');
}

export type CatalogRow = QueryData<ReturnType<typeof publishedQuery>>[number];

export const loadCatalog = cache(async (scope: Scope, slug?: string): Promise<CatalogResult> => {
  if (demoMode) {
    const { demoCars } = await import('./demo');
    const cars = demoCars.filter(car => scope === 'slug' ? car.slug === slug : scope === 'all' || car.estado === 'Disponível');
    return { ok: true, cars };
  }
  await connection();
  if (process.env.CATALOG_MODE !== 'supabase') return { ok: false };
  try {
    const client = publicClient();
    const cars: Car[] = [];
    const size = 100;
    for (let start = 0; ; start += size) {
      let query = publishedQuery(client);
      if (scope === 'available') query = query.eq('estado', 'Disponível');
      if (scope === 'slug') query = query.eq('slug', slug ?? '');
      const { data, error } = await query.order('created_at', { ascending: false }).order('id')
        .range(start, start + size - 1).retry(false);
      if (error || !data) return { ok: false };
      cars.push(...data.map(fromRow));
      if (data.length < size) return { ok: true, cars };
    }
  } catch { return { ok: false }; }
});

export async function similarCars(car: Car): Promise<Car[]> {
  if (demoMode) return getSimilarCars((await import('./demo')).demoCars, car, 3);
  const quote = (value: string) => '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"';
  const result = await publishedQuery(publicClient())
    .eq('estado', 'Disponível').neq('id', car.id)
    .or('marca.eq.' + quote(car.marca) + ',segmento.eq.' + quote(car.segmento))
    .order('created_at', { ascending: false }).order('id').limit(3).retry(false);
  return result.data?.map(fromRow) ?? [];
}
