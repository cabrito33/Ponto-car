import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/database.types';
import { supabaseConfig } from '../supabase/config';
import { PhotoError } from './contracts';
import { storageReader } from './bytes';

type Credential = { token: string; until: number };
type SessionCache = { credential?: Credential; signingIn?: Promise<Credential>; retryAfter: number };
const processing: SessionCache = { retryAfter: 0 };
const publication: SessionCache = { retryAfter: 0 };

async function login(publish: boolean): Promise<Credential> {
  const email = publish ? process.env.PHOTO_PUBLISHER_EMAIL : process.env.PHOTO_PROCESSOR_EMAIL;
  const password = publish ? process.env.PHOTO_PUBLISHER_PASSWORD : process.env.PHOTO_PROCESSOR_PASSWORD;
  if (!email || !password) throw new PhotoError('unavailable');
  const { url, key } = supabaseConfig();
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(6000) }) },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session?.expires_at) throw new PhotoError('unavailable');
  return { token: data.session.access_token, until: Math.min(Date.now() + 15 * 60000, data.session.expires_at * 1000 - 90000) };
}

async function accessToken(cache: SessionCache, publish: boolean) {
  const { credential, retryAfter } = cache;
  if (credential && Date.now() < credential.until) return credential.token;
  if (Date.now() < retryAfter) throw new PhotoError('unavailable');
  cache.signingIn ??= login(publish).then(result => cache.credential = result).catch(() => {
    cache.retryAfter = Date.now() + 15000;
    throw new PhotoError('unavailable');
  }).finally(() => { cache.signingIn = undefined; });
  return (await cache.signingIn).token;
}

function transport(token: string, signal: AbortSignal, cache: SessionCache) {
  const { url, key } = supabaseConfig();
  const db = createClient<Database>(url, key, {
    accessToken: async () => token,
    global: { fetch: async (input, init) => {
      const response = await fetch(input, { ...init, cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000), ...(init?.signal ? [init.signal] : [])]) });
      if (response.status === 401 && cache.credential?.token === token) {
        cache.credential = undefined;
        cache.retryAfter = Date.now() + 15000;
      }
      return response;
    } },
  });
  return db;
}

export async function processorClient(signal: AbortSignal, publish = false) {
  const cache = publish ? publication : processing;
  const token = await accessToken(cache, publish);
  const db = transport(token, signal, cache);
  // Recovery shares the original identity but not the expired processing budget.
  // One short budget covers both failure recording and canonical status lookup.
  return { db, download: storageReader(token, signal), signal,
    recover: () => transport(token, AbortSignal.timeout(4000), cache) };
}
