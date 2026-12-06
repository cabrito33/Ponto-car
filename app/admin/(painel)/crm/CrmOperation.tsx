'use client';

import { createContext, useCallback, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const Denied = createContext<() => void>(() => {});
const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
export type CommandBody = Record<string, string | number | boolean | null>;
type OnSuccess = (data: unknown) => true | void;

export function afterMutation(path: string) {
  window.location.replace(path);
  return true as const;
}

const messages: Record<string, string> = {
  invalid: 'Os dados são inválidos ou a associação já não é compatível. Reveja os campos.',
  shared: 'Este canal já pertence a outro cliente. Confirme a partilha para continuar.',
  equivalent: 'Já existe uma oportunidade aberta equivalente. Confirme se pretende criar outra.',
  hold: 'A operação está bloqueada por uma marcação de conservação de dados.',
  unavailable: 'O registo já não está disponível para esta operação.',
  assignee_unavailable: 'O responsável escolhido já não está elegível. Escolha um administrador ativo.',
  operation_conflict: 'A chave desta operação já foi usada com outros dados. Confirme o estado da ficha antes de continuar.',
  revision: 'Outro utilizador alterou a ficha. Atualize os dados guardados e compare com o seu rascunho.',
  retry: 'Não foi possível confirmar o resultado. Repita o mesmo pedido para evitar duplicados.',
  schedule_conflict: 'O horário escolhido sobrepõe-se a outro test-drive da mesma viatura (cada marcação ocupa 30 minutos).',
  vehicle_unavailable: 'A viatura associada não está publicada ou disponível para test-drive.',
  not_realizable: 'O test-drive só pode ser marcado como realizado a partir da hora agendada.',
  effective_contact_required: 'Registe primeiro uma interação de contacto efetivo antes de avançar para Contactado.',
  future_time_required: 'A marcação de test-drive exige uma data e hora futura.',
};

export function CrmPrivacy({ children }: { children: ReactNode }) {
  const [denied, setDenied] = useState(false);
  const deny = useCallback(() => setDenied(true), []);
  return denied ? (
    <section className="admin-card crm-section">
      <p role="alert">O acesso ao CRM foi recusado. Volte a autenticar-se para continuar.</p>
      <Link href="/admin/crm" prefetch={false} className="crm-link">Voltar ao CRM</Link>
    </section>
  ) : <Denied.Provider value={deny}>{children}</Denied.Provider>;
}

export function useCrmDenial() {
  return useContext(Denied);
}

export function useCrmOperation() {
  const deny = useContext(Denied);
  const ready = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<CommandBody | null>(null);
  const [retryHandler, setRetryHandler] = useState<{
    success: OnSuccess; failure?: (code: string) => void;
  } | null>(null);

  async function send(body: CommandBody, success: OnSuccess, failure?: (code: string) => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    let navigating = false;
    try {
      const response = await fetch('/admin/crm/api/operacoes', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
      });
      if (response.status === 401 || response.status === 403) {
        deny();
        return;
      }
      if (response.status >= 500) throw new Error();
      const reply = await response.json();
      setPending(null);
      setRetryHandler(null);
      if (!response.ok) {
        const code = typeof reply.code === 'string' ? reply.code : 'invalid';
        setError(code);
        failure?.(code);
        return;
      }
      navigating = success(reply.data) === true;
    } catch {
      setPending(body);
      setRetryHandler({ success, failure });
      setError('retry');
    } finally {
      if (!navigating) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  return { busy, disabled: !ready || busy || pending !== null, error, pending, send, clearError: () => setError(''), retry: () => {
    if (pending && retryHandler) void send(pending, retryHandler.success, retryHandler.failure);
  } };
}

export function OperationStatus({ operation }: { operation: ReturnType<typeof useCrmOperation> }) {
  return (
    <>
      {operation.busy && <p role="status">A processar…</p>}
      {operation.error && <p role="alert" className="message">{messages[operation.error] ?? messages.invalid}</p>}
      {operation.pending && (
        <button type="button" className="crm-form-button" disabled={operation.busy} onClick={operation.retry}>
          Repetir o pedido
        </button>
      )}
    </>
  );
}

export function RevisionStatus({ conflict, latest, blocked, onReconcile }: {
  conflict: boolean; latest: boolean; blocked: boolean; onReconcile: () => void;
}) {
  const router = useRouter();
  if (!conflict) return null;
  return latest ? (
    <button type="button" className="crm-form-button" disabled={blocked} onClick={onReconcile}>
      Usar a revisão atual e manter o rascunho
    </button>
  ) : (
    <button type="button" className="crm-form-button" disabled={blocked} onClick={() => router.refresh()}>
      Atualizar dados guardados
    </button>
  );
}
