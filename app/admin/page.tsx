import { redirect } from 'next/navigation';
import { sessionClient, isActiveAdmin } from '@/lib/supabase/admin';
import { logout } from './actions';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  let authorized = false;
  if (process.env.CATALOG_MODE === 'supabase') {
    try { authorized = await isActiveAdmin(await sessionClient()); }
    catch { /* An unavailable configuration cannot grant access. */ }
  }
  if (!authorized) redirect('/admin/login');
  return <section className="container mx-auto max-w-xl px-6 py-24 space-y-6">
    <h1 className="text-3xl font-display font-bold">Administração Ponto Car</h1>
    <p>Sessão administrativa ativa.</p>
    <form action={logout}><button className="rounded border border-line px-4 py-3">Terminar sessão</button></form>
  </section>;
}
