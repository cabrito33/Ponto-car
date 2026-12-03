import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../supabase/database.types';
import { uuid } from '../admin-ui';

export type PhotoDB = SupabaseClient<Database>;
export type Operation = Database['public']['Tables']['photo_operations']['Row'];
export type Variant = { width: number; height: number; size: number; sha256: string };
export type Manifest = { version: string; gallery: Variant; thumbnail: Variant };
export const variantLimits = { gallery: 4 * 1024 * 1024, thumbnail: 1024 * 1024 };
export const mediaHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

const errors = {
  invalid_request: [400, 'O pedido contém dados inválidos.'],
  forbidden: [403, 'A sessão não tem autorização para este pedido.'],
  not_found: [404, 'O registo não está disponível.'],
  conflict: [409, 'O estado da operação mudou. Consulte o estado atual.'],
  revision_conflict: [409, 'A viatura foi alterada. Atualize a ficha antes de repetir.'],
  capacity: [409, 'A viatura atingiu o limite de fotografias ou reservas.'],
  busy: [429, 'O processador está ocupado. Tente novamente dentro de instantes.'],
  too_large: [413, 'O pedido excede o tamanho permitido.'],
  unsupported: [415, 'Este pedido exige dados JSON.'],
  invalid_image: [422, 'A fotografia é inválida ou excede os limites.'],
  source_missing: [404, 'O objeto de origem não está disponível.'],
  output_invalid: [422, 'Não foi possível verificar a integridade da fotografia.'],
  storage_error: [503, 'O armazenamento está temporariamente indisponível.'],
  timeout: [503, 'O processamento excedeu o tempo disponível.'],
  processing_error: [503, 'Não foi possível concluir o processamento da fotografia.'],
  unavailable: [503, 'O serviço de fotografias está temporariamente indisponível.'],
} as const;

export type PhotoErrorCode = keyof typeof errors;

export function photoErrorMessage(code: string | null | undefined, fallback = 'Não foi possível concluir a operação.'): string {
  if (code && code in errors) return errors[code as PhotoErrorCode][1];
  return fallback;
}

export class PhotoError extends Error {
  readonly status: number;
  constructor(readonly code: PhotoErrorCode) {
    super(errors[code][1]);
    this.status = errors[code][0];
  }
}

export function unwrap<T>({ data, error }: { data: T | null; error: { code?: string; message?: string } | null }): T {
  if (!error && data !== null) return data;
  switch (error?.code) {
    case '40001': throw new PhotoError('revision_conflict');
    case '55P03': throw new PhotoError('busy');
    case '42501': throw new PhotoError('forbidden');
    case 'P0002': throw new PhotoError('not_found');
    case '23514': throw new PhotoError('capacity');
    case '55000': throw new PhotoError('conflict');
    case 'P0001':
      if (error.message === 'source missing') throw new PhotoError('source_missing');
      throw new PhotoError('conflict');
    default: throw new PhotoError('unavailable');
  }
}

export type PublicOperation = {
  id: string;
  vehicle: string;
  image: string;
  kind: 'upload' | 'reprocess' | 'publish';
  state: 'reserved' | 'uploaded' | 'processing' | 'ready' | 'failed' | 'cancelled';
  revision: number;
  generation: number;
  leaseUntil: string | null;
  expiresAt: string;
  failure: string | null;
  upload?: { bucket: string; path: string };
};

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function operation(value: Json, id: string, vehicle: string): Operation {
  if (!record(value) || value.id !== id || value.vehicle_id !== vehicle ||
    typeof value.image_id !== 'string' || !uuid.test(value.image_id) ||
    !['upload','reprocess','publish'].includes(String(value.kind)) ||
    !['reserved','uploaded','processing','ready','failed','cancelled'].includes(String(value.state)) ||
    !Number.isSafeInteger(value.generation) || !Number.isSafeInteger(value.revision)) throw new PhotoError('not_found');
  return value as Operation;
}

export function manifest(value: unknown): Manifest {
  if (!record(value) || typeof value.version !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(value.version)) throw new PhotoError('output_invalid');
  for (const name of ['gallery','thumbnail'] as const) {
    const part = value[name], side = name === 'gallery' ? 1920 : 640;
    if (!record(part) || typeof part.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(part.sha256) ||
      ![part.width,part.height].every(n => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= side) ||
      typeof part.size !== 'number' || !Number.isInteger(part.size) || part.size < 1 || part.size > variantLimits[name]) throw new PhotoError('output_invalid');
  }
  return value as Manifest;
}

export function publicOperation(op: Operation): PublicOperation {
  return { id: op.id, vehicle: op.vehicle_id, image: op.image_id, kind: op.kind as PublicOperation['kind'],
    state: op.state as PublicOperation['state'],
    revision: op.revision, generation: op.generation, leaseUntil: op.lease_until, expiresAt: op.expires_at, failure: op.failure,
    ...(op.state === 'reserved' && op.kind === 'upload' && op.source_bucket === 'vehicle-staging'
      ? { upload: { bucket: op.source_bucket, path: op.source_path } } : {}) };
}
