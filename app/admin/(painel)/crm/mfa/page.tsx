import { redirect } from 'next/navigation';
import { crmAccess } from '@/lib/supabase/crm-auth';
import { TotpForm } from './TotpForm';

export const dynamic = 'force-dynamic';

export default async function CrmMfa() {
  const access = await crmAccess();
  if (!access) redirect('/admin/login');
  if (access.state === 'ready') redirect('/admin/crm');
  return (
    <section className="max-w-md space-y-5">
      <h1 className="font-display text-3xl font-bold">Autenticação do CRM</h1>
      {access.state === 'recovery' ? (
        <div role="status" className="space-y-2" >
          <p>Recuperação assistida necessária.</p>
          <p>Contacte o responsável pelo acesso administrativo. Nunca partilhe códigos ou a chave do autenticador.</p>
        </div>
      ) : <TotpForm mode={access.state} />}
    </section>
  );
}
