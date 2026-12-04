import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { fetchCrmRequests, parsePage } from '@/lib/crm/queries';
import {
  formatLisbonDate,
  ORIGIN_LABELS,
  REQUEST_KIND_LABELS,
  REQUEST_STATUS_LABELS,
} from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPagination } from '../CrmPagination';

export const dynamic = 'force-dynamic';

export default async function CrmRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const status = typeof sp.status === 'string' ? sp.status : 'all';
  const kind = typeof sp.kind === 'string' ? sp.kind : 'all';
  const data = await fetchCrmRequests(client, { status, kind, page });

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
        <form method="get" className="crm-filter-bar">
          <label>
            Estado
            <select name="status" defaultValue={status}>
              <option value="all">Todos</option>
              {Object.entries(REQUEST_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select name="kind" defaultValue={kind}>
              <option value="all">Todos</option>
              {Object.entries(REQUEST_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          <button type="submit">Filtrar</button>
          {(status !== 'all' || kind !== 'all') && (
            <Link href="/admin/crm/pedidos" prefetch={false} className="crm-link">
              Limpar filtros
            </Link>
          )}
        </form>

        {data.error && (
          <p role="alert" className="message">
            Não foi possível consultar os pedidos.
          </p>
        )}

        {!data.error && data.items.length === 0 ? (
          <p className="admin-muted">Nenhum pedido encontrado com os filtros selecionados.</p>
        ) : (
          <ul className="crm-list">
            {data.items.map((req) => (
              <li key={req.id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <strong>{req.submitted_name || 'Pedido triado'}</strong>
                  <span className="admin-muted">
                    {REQUEST_KIND_LABELS[req.kind] ?? req.kind} · {ORIGIN_LABELS[req.origin] ?? req.origin}
                    {req.vehicle_label ? ` · ${req.vehicle_label}` : ''}
                  </span>
                </div>
                <div className="crm-list-meta">
                  <span className="crm-badge">{REQUEST_STATUS_LABELS[req.status] ?? req.status}</span>
                  <span className="admin-muted">{formatLisbonDate(req.received_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <CrmPagination
          basePath="/admin/crm/pedidos"
          page={page}
          total={data.total}
          params={{ status, kind }}
        />
      </section>
    </section>
  );
}
