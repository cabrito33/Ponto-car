'use client';

import { useState } from 'react';
import type { CleanupOutcome, ReconcileReport } from '@/lib/photos/reconcile';

const MAX_CLEANUP = 50;
function isReport(value: ReconcileReport): boolean {
  return !!value && [value.candidates, value.cleanup, value.operations, value.missing].every(Array.isArray);
}
function appendPage<T extends { cursor: string }>(current: T[], next: T[]) {
  return [...new Map([...current, ...next].map(row => [row.cursor, row])).values()];
}

export function ReconciliacaoClient({ initialReport }: { initialReport: ReconcileReport }) {
  const [report, setReport] = useState<ReconcileReport>(initialReport);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState<"selected" | "pending" | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcomes, setOutcomes] = useState<CleanupOutcome[]>([]);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const keyOf = (bucket: string, path: string) => `${bucket}\0${path}`;

  function toggleSelection(bucket: string, path: string) {
    const k = keyOf(bucket, path);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else if (next.size < MAX_CLEANUP) next.add(k);
      return next;
    });
  }

  function selectAllCandidates() {
    setSelected(new Set(report.candidates.slice(0, MAX_CLEANUP).map((c) => keyOf(c.bucket, c.path))));
  }

  async function refreshDryRun(continueReport = false) {
    setError('');
    setStatus('');
    setBusy(true);
    try {
      const query = continueReport && report.next ? '?cursor=' + encodeURIComponent(JSON.stringify(report.next)) : '';
      const res = await fetch('/admin/reconciliacao/api' + query, { cache: 'no-store' });
      const data = (await res.json()) as ReconcileReport & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Não foi possível executar o diagnóstico.');
        return;
      }
      if (!isReport(data)) throw Error();
      if (continueReport) {
        setReport(prev => ({ ...data,
          candidates: appendPage(prev.candidates, data.candidates), cleanup: appendPage(prev.cleanup, data.cleanup),
          operations: appendPage(prev.operations, data.operations), missing: appendPage(prev.missing, data.missing),
        }));
      } else {
        setReport(data);
        setSelected(new Set());
      }
      setConfirmOpen(null);
      setStatus('Simulação (dry-run) atualizada. Nenhum ficheiro foi eliminado.');
    } catch {
      setError('Não foi possível obter uma resposta válida. Verifique a ligação e atualize a simulação.');
    } finally {
      setBusy(false);
    }
  }

  async function runCleanup(items: { bucket: string; path: string }[]) {
    if (!items.length || items.length > MAX_CLEANUP) return;
    setError('');
    setStatus('');
    setBusy(true);
    try {
      const res = await fetch('/admin/reconciliacao/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, items }),
      });
      const data = (await res.json()) as {
        outcomes?: CleanupOutcome[];
        report?: ReconcileReport | null;
        reportError?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Não foi possível concluir a limpeza.');
        return;
      }
      if (!Array.isArray(data.outcomes)) throw Error();
      setOutcomes(data.outcomes);
      const completed = new Set(data.outcomes.filter(item => item.status === 'completed').map(item => keyOf(item.bucket, item.path)));
      if (data.report && isReport(data.report)) {
        const available = new Set(data.report.candidates.map(item => keyOf(item.bucket, item.path)));
        setReport(data.report);
        setSelected(prev => new Set([...prev].filter(key => available.has(key))));
      } else {
        setError(data.reportError || 'Atualize a simulação para obter o diagnóstico após a limpeza.');
        setSelected(prev => new Set([...prev].filter(key => !completed.has(key))));
        setReport(prev => ({ ...prev,
          candidates: prev.candidates.filter(item => !completed.has(keyOf(item.bucket, item.path))),
          cleanup: prev.cleanup.filter(item => !completed.has(keyOf(item.bucket, item.path))),
        }));
      }
      setConfirmOpen(null);
      setStatus('Procedimento de limpeza executado através da Storage API.');
    } catch {
      setError('Não foi possível obter uma resposta válida. Verifique a ligação e atualize a simulação.');
    } finally {
      setBusy(false);
    }
  }

  const selectedItems = report.candidates
    .filter((c) => selected.has(keyOf(c.bucket, c.path)))
    .map((c) => ({ bucket: c.bucket, path: c.path }));

  return (
    <div className="admin-reconcile">
      <div className="admin-photo-header">
        <div>
          <p className="admin-muted">
            O diagnóstico executa apenas em modo simulação (dry-run). Apenas objetos sem referências ativas após o período de segurança de 24 horas são elegíveis para limpeza manual.
          </p>
        </div>
        <button type="button" disabled={busy} onClick={() => refreshDryRun()}>
          {busy ? 'A atualizar…' : 'Atualizar simulação (dry-run)'}
        </button>
      </div>

      {report.next && (
        <p className="admin-note" role="status">
          Existem mais resultados. <button type="button" disabled={busy || !!confirmOpen} onClick={() => refreshDryRun(true)}>Carregar página seguinte</button>
        </p>
      )}
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="message">
          {status}
        </p>
      )}

      {outcomes.length > 0 && (
        <section className="admin-card">
          <h2>Resultado da última limpeza</h2>
          <ul>
            {outcomes.map((o) => (
              <li key={keyOf(o.bucket, o.path)} className="admin-row">
                <div className="flex-1 min-w-0">
                  <strong>{o.bucket}/{o.path}</strong>
                  <p className="admin-muted">
                    {o.status === 'completed'
                      ? 'Eliminado pela Storage API'
                      : o.status === 'rejected'
                        ? `Preservado · ${o.error}`
                        : `Falhou · ${o.error}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="admin-card">
        <div className="admin-photo-header">
          <h2>Objetos órfãos elegíveis ({report.candidates.length})</h2>
          {report.candidates.length > 0 && (
            <div className="admin-actions-row">
              <button type="button" disabled={busy || !!confirmOpen} onClick={selectAllCandidates}>
                Selecionar elegíveis (máx. 50)
              </button>
              <button
                type="button"
                disabled={busy || selectedItems.length === 0}
                className="admin-cta"
                onClick={() => setConfirmOpen("selected")}
              >
                Limpar selecionados ({selectedItems.length})
              </button>
            </div>
          )}
        </div>

        {confirmOpen === "selected" && selectedItems.length > 0 && (
          <div role="group" aria-label="Confirmar limpeza controlada" className="admin-confirm-box">
            <p>
              Confirmar eliminação definitiva de {selectedItems.length} objeto(s) elegível(eis) através da Storage API? Objetos com referências ativas serão preservados automaticamente.
            </p>
            <div className="admin-actions-row">
              <button type="button" disabled={busy} className="admin-cta" onClick={() => runCleanup(selectedItems)}>
                Confirmar eliminação controlada
              </button>
              <button type="button" onClick={() => setConfirmOpen(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {selected.size === MAX_CLEANUP && <p role="status">Atingiu o limite de 50 objetos por limpeza.</p>}
        {report.candidates.length > 0 ? (
          <ul>
            {report.candidates.map((c) => {
              const checked = selected.has(keyOf(c.bucket, c.path));
              return (
                <li key={keyOf(c.bucket, c.path)} className="admin-row">
                  <label className="admin-checkbox-inline">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy || !!confirmOpen || (!checked && selected.size >= MAX_CLEANUP)}
                      onChange={() => toggleSelection(c.bucket, c.path)}
                    />
                    <span>
                      <strong>{c.bucket}</strong> / <code>{c.path}</code>
                    </span>
                  </label>
                  {c.failure && <span className="admin-error-text">Erro anterior: {c.failure}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="admin-muted">Nenhum objeto órfão elegível para limpeza neste momento.</p>
        )}
      </section>

      <section className="admin-card">
        <div className="admin-photo-header">
          <h2>Limpezas pendentes ou falhadas ({report.cleanup.length})</h2>
          {report.cleanup.length > 0 && (
            <button
              type="button"
              disabled={busy}
              className="admin-cta"
              onClick={() => setConfirmOpen("pending")}
            >
              Repetir pendentes ({Math.min(MAX_CLEANUP, report.cleanup.length)})
            </button>
          )}
        </div>
        {confirmOpen === 'pending' && <div role="group" aria-label="Confirmar limpeza pendente" className="admin-confirm-box">
          <p>Concluir a limpeza dos primeiros {Math.min(MAX_CLEANUP, report.cleanup.length)} objetos pendentes?</p>
          <button type="button" disabled={busy} onClick={() => runCleanup(report.cleanup.slice(0, MAX_CLEANUP).map(({ bucket, path }) => ({ bucket, path })))}>Confirmar limpeza pendente</button>
          <button type="button" disabled={busy} onClick={() => setConfirmOpen(null)}>Cancelar</button>
        </div>}
        {report.cleanup.length > 0 ? (
          <ul>
            {report.cleanup.map((l) => (
              <li key={l.id} className="admin-row">
                <div className="flex-1 min-w-0">
                  <strong>{l.bucket}</strong> / <code>{l.path}</code>
                  {l.failure && <p className="admin-error-text">Motivo: {l.failure}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-muted">Nenhuma limpeza pendente.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>Operações de fotografia pendentes ({report.operations.length})</h2>
        {report.operations.length > 0 ? (
          <ul>
            {report.operations.map((op) => (
              <li key={op.id} className="admin-row">
                <div className="flex-1 min-w-0">
                  <strong>{op.kind} · {op.state}</strong> · Viatura {op.vehicle_id}
                  {op.failure && <p className="admin-error-text">Erro: {op.failure}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-muted">Sem operações pendentes ou falhadas.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>Referências com objeto em falta no Storage ({report.missing.length})</h2>
        {report.missing.length > 0 ? (
          <ul>
            {report.missing.map((m) => (
              <li key={`${m.image_id}-${m.bucket}-${m.path}`} className="admin-row">
                <div className="flex-1 min-w-0">
                  <strong>Imagem {m.image_id}</strong> · {m.bucket}/{m.path}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-muted">Todas as referências guardadas correspondem a objetos existentes.</p>
        )}
      </section>
    </div>
  );
}
