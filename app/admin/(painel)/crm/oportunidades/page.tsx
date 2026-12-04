import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmOpportunities } from '@/lib/crm/queries';
import { ORIGINS, STAGE_ORDER } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { OpportunitiesListClient } from './OpportunitiesListClient';

export const dynamic = 'force-dynamic';

export default async function CrmOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const stage = allowValue(sp.stage, STAGE_ORDER) ?? 'all';
  const origin = allowValue(sp.origin, ORIGINS) ?? 'all';
  const scope = sp.scope === 'open' ? 'open' : undefined;
  const data = await fetchCrmOpportunities(client, { stage, origin, scope, page: 1 });

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Oportunidades</h1>
          <p className="admin-muted">Acompanhamento do pipeline comercial por etapa e origem.</p>
        </div>
      </div>

      <CrmNav />

      <section className="admin-card crm-section">
        <OpportunitiesListClient
          key={`${stage}:${origin}:${scope ?? ''}`}
          initialItems={data.items}
          initialTotal={data.total}
          initialError={data.error}
          stage={stage}
          origin={origin}
          scope={scope}
        />
      </section>
    </section>
  );
}
