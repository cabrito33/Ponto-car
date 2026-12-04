'use client';

import { useState } from 'react';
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
  const [items, setItems] = useState<ContactRow[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [error, setError] = useState(initialError);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  async function runSearch(term: string) {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch('/admin/crm/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'contacts', page: 1, search: term }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(typeof data.total === 'number' ? data.total : 0);
      setError(Boolean(data.error));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="crm-stack">
      <form
        className="crm-filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(search);
        }}
      >
        <label className="crm-search-field">
          <span className="sr-only">Pesquisar contactos por nome</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome…"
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
              runSearch('');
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

      {!error && items.length === 0 ? (
        <p className="admin-muted">Nenhum contacto encontrado.</p>
      ) : (
        <>
          <p className="admin-muted">Total: {total} contacto(s)</p>
          <ul className="crm-list">
            {items.map((c) => (
              <li key={c.id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <strong>{c.name}</strong>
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
        </>
      )}
    </div>
  );
}
