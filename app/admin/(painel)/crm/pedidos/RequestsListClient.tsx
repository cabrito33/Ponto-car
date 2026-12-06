'use client';

import { useCrmList } from '@/lib/crm/use-list';
import Link from 'next/link';
import {
  formatLisbonDate,
  ORIGIN_LABELS,
  REQUEST_KIND_LABELS,
  REQUEST_STATUS_LABELS,
} from '@/lib/crm/labels';

export type RequestRow = {
  id: string;
  kind: string;
  origin: string;
  entry_point: string;
  received_at: string;
  status: string;
  vehicle_label: string | null;
  submitted_name: string | null;
};

export function RequestsListClient({
  initialItems,
  initialTotal,
  initialError,
  status,
  kind,
}: {
  initialItems: RequestRow[];
  initialTotal: number;
  initialError: boolean;
  status: string;
  kind: string;
}) {
  const { items, total, page, error, search, setSearch, busy, loadPage, totalPages } = useCrmList<RequestRow>(
    { items: initialItems, total: initialTotal, error: initialError },
    { scope: 'requests', status, kind },
  );

  return (
    <div className="crm-stack">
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

      <form
        className="crm-filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          loadPage(1, search);
        }}
      >
        <label className="crm-search-field">
          <span className="sr-only">Pesquisar pedidos por nome ou viatura</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome ou viatura…"
            maxLength={120}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'A pesquisar…' : 'Pesquisar'}
        </button>
        {search && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSearch('');
              loadPage(1, '');
            }}
          >
            Limpar
          </button>
        )}
      </form>

      {error && (
        <p role="alert" className="message">
          Não foi possível consultar os pedidos.
        </p>
      )}

      {busy ? <p role="status" className="admin-muted">A pesquisar…</p> : !error && items.length === 0 ? (
        <p className="admin-muted">Nenhum pedido encontrado com os filtros selecionados.</p>
      ) : !error ? (
        <>
          <ul className="crm-list">
            {items.map((req) => (
              <li key={req.id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <strong><Link prefetch={false} className="crm-link" href={'/admin/crm/pedidos/' + req.id}>{req.submitted_name || 'Pedido triado'}</Link></strong>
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

          {totalPages > 1 && (
            <nav aria-label="Paginação" className="crm-pagination">
              <button
                type="button"
                disabled={busy || page <= 1}
                onClick={() => loadPage(page - 1)}
              >
                Anterior
              </button>
              <span className="admin-muted">
                Página {page} de {totalPages} ({total} registos)
              </span>
              <button
                type="button"
                disabled={busy || page >= totalPages}
                onClick={() => loadPage(page + 1)}
              >
                Seguinte
              </button>
            </nav>
          )}
        </>
      ) : null}
    </div>
  );
}
