import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmRequests } from '@/lib/crm/queries';
import { REQUEST_KINDS, REQUEST_STATUSES } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { RequestsListClient } from './RequestsListClient';

export const dynamic = 'force-dynamic';

export default async function CrmRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const status = allowValue(sp.status, REQUEST_STATUSES) ?? 'all';
  const kind = allowValue(sp.kind, REQUEST_KINDS) ?? 'all';
  const data = await fetchCrmRequests(client, { status, kind, page: 1 });

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Pedidos</h1>
          <p className="admin-muted">Pedidos recebidos do site e fila de triagem comercial.</p>
        </div>
      </div>

      <CrmNav />

      <section className="admin-card crm-section">
        <RequestsListClient
          key={`${status}:${kind}`}
          initialItems={data.items}
          initialTotal={data.total}
          initialError={data.error}
          status={status}
          kind={kind}
        />
      </section>
    </section>
  );
}
