import 'server-only';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { isActiveAdmin, sessionClient } from '../supabase/admin';
import { readBounded } from './bytes';
import { mediaHeaders, PhotoError } from './contracts';

const DEFAULT_JSON_LIMIT = 32 * 1024;

export function verifySameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host || origin !== request.nextUrl.protocol + '//' + host) {
    throw new PhotoError('forbidden');
  }
}

export async function requireAdminApi() {
  if (process.env.CATALOG_MODE !== 'supabase') throw new PhotoError('unavailable');
  try {
    const client = await sessionClient();
    if (await isActiveAdmin(client)) return client;
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError('unavailable');
  }
  throw new PhotoError('forbidden');
}

export async function readJsonBody(request: NextRequest, limit = DEFAULT_JSON_LIMIT): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') throw new PhotoError('unsupported');
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) throw new PhotoError('too_large');
  if (!request.body) throw new PhotoError('invalid_request');
  const bytes = await readBounded(request.body, limit);
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new PhotoError('invalid_request');
  }
}

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: mediaHeaders });
}

export function jsonError(error: unknown) {
  if (error instanceof PhotoError) {
    return NextResponse.json({ code: error.code, error: error.message }, { status: error.status, headers: mediaHeaders });
  }
  const fallback = new PhotoError('unavailable');
  return NextResponse.json({ code: fallback.code, error: fallback.message }, { status: fallback.status, headers: mediaHeaders });
}

export function revalidateCatalog() {
  revalidatePath('/stock', 'layout');
  revalidatePath('/');
  revalidatePath('/selecionadas');
}
