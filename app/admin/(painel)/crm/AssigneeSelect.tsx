'use client';

import { useEffect, useState } from 'react';
import { useCrmDenial } from './CrmOperation';

type Assignee = { id: string; name: string };
type AssigneePage = { items: Assignee[]; next: string | null };

export function AssigneeSelect({ name, value, onChange }: {
  name: string;
  value?: string;
  onChange?: (id: string) => void;
}) {
  const deny = useCrmDenial();
  const [items, setItems] = useState<Assignee[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const request = new AbortController();
    void (async () => {
      try {
        const reply = await fetch('/admin/crm/api', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: 'assignees', after }),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(20000)]),
        });
        if (request.signal.aborted) return;
        if (reply.status === 401 || reply.status === 403) {
          deny();
          return;
        }
        if (!reply.ok) throw new Error();
        const { data }: { data: AssigneePage } = await reply.json();
        if (request.signal.aborted) return;
        setItems(previous => [...previous, ...data.items]);
        setNext(data.next);
        setStatus('ready');
      } catch {
        if (!request.signal.aborted) setStatus('error');
      }
    })();
    return () => request.abort();
  }, [after, attempt, deny]);

  return (
    <>
      <label>
        <span>Administrador elegível</span>
        <select name={name} value={value} defaultValue={value === undefined ? '' : undefined}
          onChange={event => onChange?.(event.target.value)} required>
          <option value="">Selecione um administrador</option>
          {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {status === 'loading' && <p role="status">A carregar administradores…</p>}
      {status === 'ready' && !items.length && <p>Nenhum administrador disponível.</p>}
      {status === 'ready' && next && (
        <button type="button" className="crm-form-button" onClick={() => {
          setStatus('loading');
          setAfter(next);
        }}>Carregar mais administradores</button>
      )}
      {status === 'error' && (
        <>
          <p role="alert">Não foi possível consultar os administradores.</p>
          <button type="button" className="crm-form-button" onClick={() => {
            setStatus('loading');
            setAttempt(attempt + 1);
          }}>Repetir consulta de administradores</button>
        </>
      )}
    </>
  );
}
