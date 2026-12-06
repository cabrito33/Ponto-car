import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmAgenda, parsePage } from '@/lib/crm/queries';
import { TEST_DRIVE_STATUSES, TEST_DRIVE_STATUS_LABELS } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPrivacy } from '../CrmOperation';
import { CrmPagination } from '../CrmPagination';
import { TestDriveCard, type TestDriveCardItem } from '../TestDriveCard';

export const dynamic = 'force-dynamic';

export default async function CrmAgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const upcoming = sp.upcoming === '1';
  const status = upcoming ? 'confirmed' : (allowValue(sp.status, TEST_DRIVE_STATUSES) ?? 'all');
  const data = await fetchCrmAgenda(client, { status, upcoming, page });

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Agenda</h1>
          <p className="admin-muted">
            Marcações e pedidos de test-drive em Europe/Lisbon. Cada marcação ocupa 30 minutos.
          </p>
        </div>
      </div>

      <CrmNav />

      <CrmPrivacy>
        <section className="admin-card crm-section">
          <form method="get" className="crm-filter-bar">
            <label>
              Estado
              <select name="status" defaultValue={status}>
                <option value="all">Todos</option>
                {Object.entries(TEST_DRIVE_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <label className="admin-checkbox-inline">
              <input type="checkbox" name="upcoming" value="1" defaultChecked={upcoming} />
              <span>Apenas confirmadas futuras</span>
            </label>
            <button type="submit">Filtrar</button>
            {status !== 'all' && (
              <Link href="/admin/crm/agenda" prefetch={false} className="crm-link">
                Limpar filtros
              </Link>
            )}
          </form>

          {data.error && (
            <p role="alert" className="message">
              Não foi possível consultar a agenda.
            </p>
          )}

          {!data.error && data.items.length === 0 ? (
            <p className="admin-muted">Nenhuma marcação de test-drive encontrada.</p>
          ) : (
            <ul className="crm-list">
              {data.items.map((td) => {
                const req = td.crm_requests;
                const opp = req?.crm_opportunities ?? null;
                const veh = req?.vehicles ?? null;
                const vehicleAvailable =
                  Boolean(veh) && veh?.publication === 'published' && veh?.estado === 'Disponível';
                const item: TestDriveCardItem = {
                  request_id: td.request_id,
                  status: td.status,
                  scheduled_at: td.scheduled_at,
                  preferred_from: td.preferred_from,
                  preferred_until: td.preferred_until,
                  revision: td.revision,
                  client_name:
                    opp?.crm_contacts?.name ?? req?.submitted_name ?? 'Cliente por identificar',
                  vehicle_label: req?.vehicle_label ?? opp?.vehicle_label ?? 'Sem viatura',
                  opportunity_id: req?.opportunity_id ?? null,
                  opportunity_open: opp ? opp.closed_at === null : false,
                  request_accepted: req?.status === 'accepted',
                  vehicle_available: vehicleAvailable,
                  vehicle_matches_opportunity:
                    Boolean(req?.vehicle_id) && Boolean(opp?.vehicle_id) && req?.vehicle_id === opp?.vehicle_id,
                };
                return (
                  <TestDriveCard
                    key={td.request_id}
                    item={item}
                    returnPath="/admin/crm/agenda"
                    showOpportunityLink={true}
                  />
                );
              })}
            </ul>
          )}

          <CrmPagination
            basePath="/admin/crm/agenda"
            page={page}
            total={data.total}
            params={{ status, upcoming: upcoming ? '1' : undefined }}
          />
        </section>
      </CrmPrivacy>
    </section>
  );
}
