import { requireCrm } from '@/lib/supabase/crm-auth';
import { fetchCrmContacts, parsePage } from '@/lib/crm/queries';
import { CrmNav } from '../CrmNav';
import { CrmPagination } from '../CrmPagination';
import { ContactsListClient } from './ContactsListClient';

export const dynamic = 'force-dynamic';

export default async function CrmContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const data = await fetchCrmContacts(client, { page });

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Contactos</h1>
          <p className="admin-muted">Diretório de clientes e canais de contacto registados.</p>
        </div>
      </div>

      <CrmNav />

      <section className="admin-card crm-section">
        <ContactsListClient
          initialItems={data.items}
          initialTotal={data.total}
          initialError={data.error}
        />
        <CrmPagination basePath="/admin/crm/contactos" page={page} total={data.total} />
      </section>
    </section>
  );
}
