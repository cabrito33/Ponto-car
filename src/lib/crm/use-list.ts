'use client';

import { useEffect, useRef, useState } from 'react';
import { CRM_MAX_PAGE, CRM_PAGE_SIZE } from './list-settings';

export function useCrmList<Row>(initial: { items: Row[]; total: number; error: boolean },
  filters: Record<string, string | undefined>) {
  const [result, setResult] = useState(initial);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => { active.current?.abort(); }, []);

  async function loadPage(target: number, term = appliedSearch) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setResult({ items: [], total: 0, error: false });
    const current = () => active.current === controller && !controller.signal.aborted;
    try {
      const request = async (targetPage: number) => {
        const response = await fetch('/admin/crm/api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...filters, page: targetPage, search: term }),
          cache: 'no-store',
          signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) {
          if (current()) {
            setSearch('');
            setAppliedSearch('');
          }
          throw new Error();
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (data.error || !Array.isArray(data.items) ||
            typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.total < 0) throw new Error();
        return { items: data.items as Row[], total: data.total, error: false };
      };
      let data = await request(target);
      if (!current()) return;
      const last = Math.max(1, Math.ceil(data.total / CRM_PAGE_SIZE));
      if (target > last) {
        target = last;
        if (data.total > 0) data = await request(target);
      }
      if (!current()) return;
      setResult(data);
      setPage(target);
      setAppliedSearch(term);
    } catch {
      if (current()) setResult({ items: [], total: 0, error: true });
    } finally {
      if (current()) setBusy(false);
    }
  }

  return {
    ...result, page, search, setSearch, busy, loadPage,
    totalPages: Math.min(CRM_MAX_PAGE, Math.max(1, Math.ceil(result.total / CRM_PAGE_SIZE))),
  };
}
