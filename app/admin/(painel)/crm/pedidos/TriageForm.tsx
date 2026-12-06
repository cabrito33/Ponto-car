'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { afterMutation, OperationStatus, useCrmOperation } from '../CrmOperation';
import { matchingChannels, type ContactCandidate } from '../CrmFields';
import { formatLisbonDate, STAGE_LABELS } from '@/lib/crm/labels';

type Compatible = { id: string; contact_id: string; stage: string; vehicle_label: string | null; created_at: string };

export function TriageForm({ request, candidates, opportunities, canAccept }: {
  request: string; candidates: ContactCandidate[]; opportunities: Compatible[]; canAccept: boolean;
}) {
  const operation = useCrmOperation();
  const router = useRouter();
  const [contact, setContact] = useState('');
  const [opportunity, setOpportunity] = useState('');
  const [allowShared, setAllowShared] = useState(false);
  const [decision, setDecision] = useState<'accept' | 'reject'>('accept');
  const [confirmed, setConfirmed] = useState(false);
  const disabled = operation.busy || !!operation.pending;
  const needsShared = !contact && (candidates.length > 0 || operation.error === 'shared');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (decision === 'reject') {
      if (!confirmed) return;
      void operation.send({ action: 'reject_request', request, confirmed },
        () => afterMutation('/admin/crm/pedidos/' + request));
      return;
    }
    if (!canAccept || (needsShared && !allowShared)) return;
    void operation.send({
      action: 'accept_request', request, contact: contact || null, opportunity: opportunity || null,
      allowShared: !contact && allowShared,
    }, () => afterMutation('/admin/crm/pedidos/' + request));
  }

  return (
    <section className="admin-card crm-section">
      <h2>Triar pedido</h2>
      <form className="crm-record-form" method="post" onSubmit={submit}>
        <fieldset disabled={disabled}>
          <label><span id="crm-decision-label">Decisão</span>
            <select aria-labelledby="crm-decision-label" value={decision} onChange={event => {
              setDecision(event.target.value === 'reject' ? 'reject' : 'accept');
              setConfirmed(false);
              setAllowShared(false);
              operation.clearError();
            }}>
              <option value="accept">Aceitar</option>
              <option value="reject">Rejeitar</option>
            </select>
          </label>
          {decision === 'accept' ? (
            <>
              {!canAccept ? <p role="status">A aceitação está indisponível. Verifique a associação à viatura e atualize a ficha.</p> : (
                <>
                  <label><span id="crm-contact-label">Cliente</span>
                    <select aria-labelledby="crm-contact-label" value={contact} onChange={event => {
                      setContact(event.target.value);
                      setOpportunity('');
                      setAllowShared(false);
                    }}>
                      <option value="">Criar cliente com os dados do pedido</option>
                      {candidates.map(candidate => <option value={candidate.contact_id} key={candidate.contact_id}>
                        {candidate.name} · {matchingChannels(candidate)} · {candidate.contact_id.slice(0, 8)}
                      </option>)}
                    </select>
                  </label>
                  {contact && <label><span id="crm-opportunity-label">Oportunidade</span>
                    <select aria-labelledby="crm-opportunity-label" value={opportunity} onChange={event => setOpportunity(event.target.value)}>
                      <option value="">Criar oportunidade</option>
                      {opportunities.filter(item => item.contact_id === contact).map(item => (
                        <option value={item.id} key={item.id}>
                          {item.vehicle_label ?? 'Sem viatura associada'} · {STAGE_LABELS[item.stage]} · {formatLisbonDate(item.created_at)} · {item.id.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </label>}
                  {needsShared && <label className="crm-confirm">
                    <input type="checkbox" checked={allowShared} onChange={event => setAllowShared(event.target.checked)} />
                    Confirmo a criação de um cliente com um canal partilhado.
                  </label>}
                </>
              )}
              <button type="submit" className="crm-form-button" disabled={!canAccept || (needsShared && !allowShared)}>Aceitar pedido</button>
            </>
          ) : (
            <>
              <label className="crm-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
                Confirmo a rejeição e a remoção dos dados submetidos neste pedido.
              </label>
              <button type="submit" className="crm-form-button" disabled={!confirmed}>Rejeitar pedido</button>
            </>
          )}
        </fieldset>
        <OperationStatus operation={operation} />
        {decision === 'accept' && !operation.pending && (operation.error === 'shared' || operation.error === 'invalid' || !canAccept) && (
          <button type="button" className="crm-form-button" disabled={disabled} onClick={() => router.refresh()}>Atualizar opções da ficha</button>
        )}
      </form>
    </section>
  );
}
