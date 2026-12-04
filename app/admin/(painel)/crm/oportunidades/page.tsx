import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { fetchCrmOpportunities, parsePage } from '@/lib/crm/queries';
import {
  formatLisbonDate,
  ORIGIN_LABELS,
  STAGE_LABELS,
  STAGE_ORDER,
} from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPagination } from '../CrmPagination';

export const dynamic = 'force-dynamic';

export default async function CrmOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const stage = typeof sp.stage === 'string' ? sp.stage : 'all';
  const origin = typeof sp.origin === 'string' ? sp.origin : 'all';
  const data = await fetchCrmOpportunities(client, { stage, origin, page });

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
        <form method="get" className="crm-filter-bar">
          <label>
            Etapa
            <select name="stage" defaultValue={stage}>
              <option value="all">Todas</option>
              {STAGE_ORDER.map((s) => (
                <option key={s} value={s}>{STAGE_LABELS[s]}</option>
              ))}
            </select>
          </label>
          <label>
            Origem
            <select name="origin" defaultValue={origin}>
              <option value="all">Todas</option>
              {Object.entries(ORIGIN_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          <button type="submit">Filtrar</button>
          {(stage !== 'all' || origin !== 'all') && (
            <Link href="/admin/crm/oportunidades" prefetch={false} className="crm-link">
              Limpar filtros
            </Link>
          )}
        </form>

        {data.error && (
          <p role="alert" className="message">
            Não foi possível consultar as oportunidades.
          </p>
        )}

        {!data.error && data.items.length === 0 ? (
          <p className="admin-muted">Nenhuma oportunidade encontrada com os filtros selecionados.</p>
        ) : (
          <ul className="crm-list">
            {data.items.map((opp) => {
              const contactName =
                opp.crm_contacts && !Array.isArray(opp.crm_contacts)
                  ? opp.crm_contacts.name
                  : 'Contacto';
              return (
                <li key={opp.id} className="admin-row crm-row-between">
                  <div className="crm-list-main">
                    <strong>{contactName}</strong>
                    <span className="admin-muted">
                      {opp.vehicle_label || 'Sem viatura associada'} · {ORIGIN_LABELS[opp.origin] ?? opp.origin}
                    </span>
                  </div>
                  <div className="crm-list-meta">
                    <span className="crm-badge">{STAGE_LABELS[opp.stage] ?? opp.stage}</span>
                    <span className="admin-muted">{formatLisbonDate(opp.updated_at)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <CrmPagination
          basePath="/admin/crm/oportunidades"
          page={page}
          total={data.total}
          params={{ stage, origin }}
        />
      </section>
    </section>
  );
}
