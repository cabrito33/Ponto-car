'use server';

import { redirect } from 'next/navigation';
import { sessionClient, isActiveAdmin } from '@/lib/supabase/admin';

export async function login(form: FormData) {
  let authorized = false;
  if (process.env.CATALOG_MODE === 'supabase') {
    try {
      const client = await sessionClient(true);
      const email = String(form.get('email') ?? '').trim();
      const password = String(form.get('password') ?? '');
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) {
        authorized = await isActiveAdmin(client);
        if (!authorized) await client.auth.signOut({ scope: 'local' });
      }
    } catch { /* A generic response also covers an unavailable provider. */ }
  }
  redirect(authorized ? '/admin' : '/admin/login?erro=1');
}

export async function logout() {
  const client = await sessionClient(true);
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) throw new Error('Não foi possível terminar a sessão.');
  redirect('/admin/login');
}
