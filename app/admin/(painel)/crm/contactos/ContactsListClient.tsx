'use client';

import Link from 'next/link';
import { useCrmList } from '@/lib/crm/use-list';
import { formatLisbonDate } from '@/lib/crm/labels';

export type ContactRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  crm_contact_points: Array<{ id: string; kind: string; normalized_value: string }>;
};

export function ContactsListClient({
  initialItems,
  initialTotal,
  initialError,
}: {
  initialItems: ContactRow[];
  initialTotal: number;
  initialError: boolean;
}) {
  const { items, total, page, error, search, setSearch, busy, loadPage, totalPages } = useCrmList<ContactRow>(
    { items: initialItems, total: initialTotal, error: initialError },
    { scope: 'contacts' },
  );

  return (
    <div className="crm-stack">
      <form
        className="crm-filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          loadPage(1, search);
        }}
      >
        <label className="crm-search-field">
          <span className="sr-only">Pesquisar contactos por nome, email ou telefone</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome, email ou telefone…"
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
          Não foi possível consultar os contactos.
        </p>
      )}

      {busy ? <p role="status" className="admin-muted">A pesquisar…</p> : !error && items.length === 0 ? (
        <p className="admin-muted">Nenhum contacto encontrado.</p>
      ) : !error ? (
        <>
          <p className="admin-muted">Total: {total} contacto(s)</p>
          <ul className="crm-list">
            {items.map((c) => (
              <li key={c.id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <strong><Link prefetch={false} className="crm-link" href={'/admin/crm/contactos/' + c.id}>{c.name}</Link></strong>
                  <span className="admin-muted">
                    {c.crm_contact_points.length > 0
                      ? c.crm_contact_points.map((p) => `${p.kind === 'email' ? 'Email' : 'Telefone'}: ${p.normalized_value}`).join(' · ')
                      : 'Sem canais registados'}
                  </span>
                </div>
                <span className="admin-muted">Criado em {formatLisbonDate(c.created_at)}</span>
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
