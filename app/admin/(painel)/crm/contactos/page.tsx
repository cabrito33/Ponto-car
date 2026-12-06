import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { fetchCrmContacts } from '@/lib/crm/queries';
import { CrmNav } from '../CrmNav';
import { ContactsListClient } from './ContactsListClient';

export const dynamic = 'force-dynamic';

export default async function CrmContactsPage() {
  const client = await requireCrm();
  const data = await fetchCrmContacts(client, { page: 1 });

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Contactos</h1>
          <p className="admin-muted">Diretório de clientes e canais de contacto registados.</p>
        </div>
        <Link prefetch={false} href="/admin/crm/contactos/novo" className="crm-link">Novo cliente</Link>
      </div>

      <CrmNav />

      <section className="admin-card crm-section">
        <ContactsListClient
          initialItems={data.items}
          initialTotal={data.total}
          initialError={data.error}
        />
      </section>
    </section>
  );
}
