import { redirect } from 'next/navigation';
import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { Database } from './database.types';
import { supabaseConfig } from './config';

export async function sessionClient(writable = false) {
  const store = await cookies();
  const { url, key } = supabaseConfig();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        // Server Components read the cookies already refreshed by middleware.
        if (writable) for (const { name, value, options } of values) store.set(name, value, options);
      },
    },
  });
}

export async function isActiveAdmin(client: Awaited<ReturnType<typeof sessionClient>>) {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return false;
  const permission = await client.rpc('is_catalog_admin');
  return !permission.error && permission.data === true;
}

export async function requireAdmin() {
  if (process.env.CATALOG_MODE === 'supabase') {
    try {
      const client = await sessionClient();
      if (await isActiveAdmin(client)) return client;
    } catch { /* Invalid configuration fails closed. */ }
  }
  redirect('/admin/login');
}
