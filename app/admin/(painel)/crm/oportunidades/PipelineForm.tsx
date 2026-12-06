'use client';

import { useState, type FormEvent } from 'react';
import {
  ALLOWED_STAGE_TRANSITIONS,
  LOSS_REASONS,
  LOSS_REASON_LABELS,
  STAGE_LABELS,
} from '@/lib/crm/labels';
import {
  afterMutation,
  OperationStatus,
  RevisionStatus,
  useCrmOperation,
  type CommandBody,
} from '../CrmOperation';

export function PipelineForm({
  opportunityId,
  stage,
  revision,
  hasEffectiveContact,
  openTaskCount,
}: {
  opportunityId: string;
  stage: string;
  revision: number;
  hasEffectiveContact: boolean;
  openTaskCount: number;
}) {
  const allowed = ALLOWED_STAGE_TRANSITIONS[stage] ?? [];
  const operation = useCrmOperation();
  const [targetStage, setTargetStage] = useState(allowed[0] ?? '');
  const [lossReason, setLossReason] = useState<string>(LOSS_REASONS[0]);
  const [confirmWon, setConfirmWon] = useState(false);
  const [expected, setExpected] = useState(revision);
  const [conflict, setConflict] = useState(false);
  const disabled = operation.busy || !!operation.pending;

  if (allowed.length === 0) {
    return (
      <section className="admin-card crm-section">
        <h2>Pipeline comercial</h2>
        <p className="admin-muted">
          Etapa atual: <strong>{STAGE_LABELS[stage] ?? stage}</strong>. Estado terminal: a oportunidade está encerrada e não pode ser reaberta.
        </p>
      </section>
    );
  }

  const isClosing = targetStage === 'won' || targetStage === 'lost';
  const needsEffectiveContact = targetStage === 'contacted' && !hasEffectiveContact;
  const submitBlocked = conflict || (targetStage === 'won' && !confirmWon);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitBlocked) return;
    const command: CommandBody = {
      action: 'transition_opportunity',
      opportunity: opportunityId,
      revision: expected,
      stage: targetStage,
      lossReason: targetStage === 'lost' ? lossReason : null,
      confirmWon: targetStage === 'won',
    };
    void operation.send(
      command,
      () => afterMutation('/admin/crm/oportunidades/' + encodeURIComponent(opportunityId)),
      (code) => {
        if (code === 'revision') setConflict(true);
      },
    );
  }

  return (
    <section className="admin-card crm-section">
      <h2>Pipeline comercial</h2>
      <p className="admin-muted">
        Etapa atual: <strong>{STAGE_LABELS[stage] ?? stage}</strong>
      </p>
      <form className="crm-record-form" method="post" onSubmit={submit}>
        <fieldset disabled={disabled}>
          <label>
            <span>Próxima etapa</span>
            <select
              name="stage"
              value={targetStage}
              onChange={(event) => {
                setTargetStage(event.target.value);
                setConfirmWon(false);
                operation.clearError();
              }}
            >
              {allowed.map((next) => (
                <option key={next} value={next}>
                  {STAGE_LABELS[next] ?? next}
                </option>
              ))}
            </select>
          </label>

          {needsEffectiveContact && (
            <p className="admin-muted" role="note">
              Para passar para Contactado é necessário existir pelo menos uma interação com contacto efetivo (chamada, email, WhatsApp ou visita).
            </p>
          )}

          {targetStage === 'lost' && (
            <label>
              <span>Motivo da perda</span>
              <select
                name="lossReason"
                value={lossReason}
                onChange={(event) => setLossReason(event.target.value)}
                required
              >
                {LOSS_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {LOSS_REASON_LABELS[reason] ?? reason}
                  </option>
                ))}
              </select>
            </label>
          )}

          {targetStage === 'won' && (
            <label className="crm-confirm">
              <input
                type="checkbox"
                checked={confirmWon}
                onChange={(event) => setConfirmWon(event.target.checked)}
              />
              Confirmo o fecho desta oportunidade como negócio ganho.
            </label>
          )}

          {isClosing && (
            <p className="admin-muted" role="note">
              O fecho cancela automaticamente {openTaskCount === 1 ? '1 tarefa aberta' : `${openTaskCount} tarefas abertas`} desta oportunidade e não altera o estado da viatura no inventário.
            </p>
          )}

          <button type="submit" className="crm-form-button" disabled={submitBlocked}>
            Avançar etapa
          </button>
        </fieldset>
        <OperationStatus operation={operation} />
        <RevisionStatus
          conflict={conflict}
          latest={revision !== expected}
          blocked={disabled}
          onReconcile={() => {
            setExpected(revision);
            setConflict(false);
            operation.clearError();
          }}
        />
      </form>
    </section>
  );
}
