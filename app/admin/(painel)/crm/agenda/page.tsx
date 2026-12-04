import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmAgenda, parsePage } from '@/lib/crm/queries';
import { formatLisbonDate, TEST_DRIVE_STATUSES, TEST_DRIVE_STATUS_LABELS } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPagination } from '../CrmPagination';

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
          <p className="admin-muted">Marcações e pedidos de test-drive.</p>
        </div>
      </div>

      <CrmNav />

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
            {data.items.map((td) => (
              <li key={td.request_id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <span className="crm-badge">{TEST_DRIVE_STATUS_LABELS[td.status] ?? td.status}</span>
                  {td.preferred_from && (
                    <span className="admin-muted">
                      Preferência: {formatLisbonDate(td.preferred_from)}
                      {td.preferred_until ? ` — ${formatLisbonDate(td.preferred_until)}` : ''}
                    </span>
                  )}
                </div>
                <span className="admin-muted">
                  Agendado: {formatLisbonDate(td.scheduled_at)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <CrmPagination
          basePath="/admin/crm/agenda"
          page={page}
          total={data.total}
          params={{ status, upcoming: upcoming ? '1' : undefined }}
        />
      </section>
    </section>
  );
}
