'use client';

import { useCrmList } from '@/lib/crm/use-list';
import Link from 'next/link';
import {
  formatLisbonDate,
  ORIGIN_LABELS,
  STAGE_LABELS,
  STAGE_ORDER,
} from '@/lib/crm/labels';

export type OpportunityRow = {
  id: string;
  stage: string;
  origin: string;
  vehicle_label: string | null;
  created_at: string;
  updated_at: string;
  crm_contacts: { name: string } | Array<{ name: string }> | null;
};

export function OpportunitiesListClient({
  initialItems,
  initialTotal,
  initialError,
  stage,
  origin,
  scope,
}: {
  initialItems: OpportunityRow[];
  initialTotal: number;
  initialError: boolean;
  stage: string;
  origin: string;
  scope?: string;
}) {
  const { items, total, page, error, search, setSearch, busy, loadPage, totalPages } = useCrmList<OpportunityRow>(
    { items: initialItems, total: initialTotal, error: initialError },
    { scope: 'opportunities', stage, origin, openScope: scope },
  );

  return (
    <div className="crm-stack">
      <form method="get" className="crm-filter-bar">
        {scope === 'open' && <input type="hidden" name="scope" value="open" />}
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
        {(stage !== 'all' || origin !== 'all' || scope === 'open') && (
          <Link href="/admin/crm/oportunidades" prefetch={false} className="crm-link">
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
          <span className="sr-only">Pesquisar oportunidades por contacto ou viatura</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por contacto ou viatura…"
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
          Não foi possível consultar as oportunidades.
        </p>
      )}

      {busy ? <p role="status" className="admin-muted">A pesquisar…</p> : !error && items.length === 0 ? (
        <p className="admin-muted">Nenhuma oportunidade encontrada com os filtros selecionados.</p>
      ) : !error ? (
        <>
          <ul className="crm-list">
            {items.map((opp) => {
              const contactName =
                opp.crm_contacts && !Array.isArray(opp.crm_contacts)
                  ? opp.crm_contacts.name
                  : 'Contacto';
              return (
                <li key={opp.id} className="admin-row crm-row-between">
                  <div className="crm-list-main">
                    <strong><Link prefetch={false} className="crm-link" href={'/admin/crm/oportunidades/' + opp.id}>{contactName}</Link></strong>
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
