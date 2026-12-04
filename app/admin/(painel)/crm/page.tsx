import { requireCrm } from '@/lib/supabase/crm-auth';

export const dynamic = 'force-dynamic';

export default async function CrmHome() {
  const client = await requireCrm();
  const result = await client.from('crm_contacts').select('id', { count: 'exact', head: true });
  return (
    <section className="space-y-4">
      <h1 className="font-display text-3xl font-bold">CRM Ponto Car</h1>
      <p>O acesso ao CRM foi confirmado com o seu autenticador.</p>
      {result.error
        ? <p role="alert">Não foi possível consultar os contactos.</p>
        : <p>Contactos registados: {result.count ?? 0}</p>}
    </section>
  );
}
