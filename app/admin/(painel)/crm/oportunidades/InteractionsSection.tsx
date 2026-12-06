'use client';

import { useState, type FormEvent } from 'react';
import {
  formatLisbonDate,
  INTERACTION_DIRECTION_LABELS,
  INTERACTION_KINDS,
  INTERACTION_KIND_LABELS,
  INTERACTION_OUTCOMES,
  INTERACTION_OUTCOME_LABELS,
} from '@/lib/crm/labels';
import { utcToLisbonInput, type LisbonOffset } from '@/lib/crm/lisbon-time';
import {
  afterMutation,
  OperationStatus,
  RevisionStatus,
  useCrmOperation,
  type CommandBody,
} from '../CrmOperation';
import { CrmPagination } from '../CrmPagination';
import { LisbonDateTimeField, resolveLisbonFieldValue } from '../LisbonDateTimeField';

export type InteractionItem = {
  id: string;
  kind: string;
  direction: string;
  outcome: string | null;
  body: string | null;
  occurred_at: string;
  created_at: string;
  actor_id: string | null;
};

export function InteractionsSection({
  opportunityId,
  revision,
  interactions,
  total,
  page,
  readError,
  initialOccurredAtLocal,
}: {
  opportunityId: string;
  revision: number;
  interactions: InteractionItem[];
  total: number;
  page: number;
  readError: boolean;
  initialOccurredAtLocal: string;
}) {
  const operation = useCrmOperation();
  const [kind, setKind] = useState<string>('call');
  const [direction, setDirection] = useState<string>('outbound');
  const [outcome, setOutcome] = useState<string>('reached');
  const [body, setBody] = useState('');
  const [occurredAtLocal, setOccurredAtLocal] = useState(
    () => utcToLisbonInput(initialOccurredAtLocal)?.value ?? '',
  );
  const [offsetChoice, setOffsetChoice] = useState<LisbonOffset | ''>(
    () => utcToLisbonInput(initialOccurredAtLocal)?.offset ?? '',
  );
  // Preserve the server's precise initial instant until the user edits the field.
  const [initialInstant] = useState(initialOccurredAtLocal);
  const [dateEdited, setDateEdited] = useState(false);
  const [ambiguousOptions, setAmbiguousOptions] = useState<
    Array<{ offset: LisbonOffset; label: string; iso: string }>
  >([]);
  const [localError, setLocalError] = useState('');
  const [operationId, setOperationId] = useState<string>(() => crypto.randomUUID());
  const [expected, setExpected] = useState(revision);
  const [conflict, setConflict] = useState(false);

  const disabled = operation.busy || !!operation.pending;
  const isNote = kind === 'note';

  function resetOperationKey() {
    if (!operation.pending) {
      setOperationId(crypto.randomUUID());
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict) return;
    setLocalError('');

    const resolved = dateEdited
      ? resolveLisbonFieldValue(occurredAtLocal, offsetChoice)
      : { ok: true as const, iso: initialInstant };
    if (!resolved.ok) {
      setAmbiguousOptions(resolved.ambiguous ?? []);
      setLocalError(resolved.message);
      return;
    }
    setAmbiguousOptions([]);

    const trimmed = body.trim();
    if (isNote && !trimmed) {
      setLocalError('Uma nota interna exige conteúdo.');
      return;
    }

    const command: CommandBody = {
      action: 'record_interaction',
      operation: operationId,
      opportunity: opportunityId,
      revision: expected,
      kind,
      direction: isNote ? 'internal' : direction,
      outcome: isNote ? null : outcome,
      body: trimmed || null,
      occurredAt: resolved.iso,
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
    <section className="admin-card crm-section" aria-label="Interações">
      <h2>Registar interação</h2>
      <p className="admin-muted">
        O registo guarda apenas o histórico comercial no CRM. Não envia emails nem mensagens automáticas.
      </p>
      <form className="crm-record-form" method="post" onSubmit={submit}>
        <fieldset disabled={disabled}>
          <label>
            <span>Tipo de interação</span>
            <select
              name="kind"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value);
                setLocalError('');
                operation.clearError();
                resetOperationKey();
              }}
            >
              {INTERACTION_KINDS.map((item) => (
                <option key={item} value={item}>
                  {INTERACTION_KIND_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          {!isNote && (
            <>
              <label>
                <span>Direção</span>
                <select
                  name="direction"
                  value={direction}
                  onChange={(event) => {
                    setDirection(event.target.value);
                    resetOperationKey();
                  }}
                >
                  <option value="outbound">{INTERACTION_DIRECTION_LABELS.outbound}</option>
                  <option value="inbound">{INTERACTION_DIRECTION_LABELS.inbound}</option>
                </select>
              </label>

              <label>
                <span>Resultado do contacto</span>
                <select
                  name="outcome"
                  value={outcome}
                  onChange={(event) => {
                    setOutcome(event.target.value);
                    resetOperationKey();
                  }}
                >
                  {INTERACTION_OUTCOMES.map((item) => (
                    <option key={item} value={item}>
                      {INTERACTION_OUTCOME_LABELS[item]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <LisbonDateTimeField
            label="Data e hora da ocorrência"
            name="occurredAt"
            value={occurredAtLocal}
            onChange={(next) => {
              setOccurredAtLocal(next);
              setDateEdited(true);
              setAmbiguousOptions([]);
              setLocalError('');
              resetOperationKey();
            }}
            offsetChoice={offsetChoice}
            onOffsetChange={(next) => {
              setOffsetChoice(next);
              setDateEdited(true);
              setLocalError('');
              resetOperationKey();
            }}
            ambiguousOptions={ambiguousOptions}
          />

          <label>
            <span>{isNote ? 'Conteúdo da nota' : 'Resumo (opcional)'}</span>
            <textarea
              name="body"
              rows={3}
              maxLength={2000}
              required={isNote}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                setLocalError('');
                resetOperationKey();
              }}
            />
          </label>

          <button type="submit" className="crm-form-button" disabled={conflict}>
            Registar interação
          </button>
        </fieldset>

        {localError && <p role="alert" className="message">{localError}</p>}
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

      <h3 className="crm-subheading">Histórico de interações</h3>
      {readError ? (
        <p role="alert" className="message">Não foi possível carregar o histórico de interações.</p>
      ) : interactions.length === 0 ? (
        <p className="admin-muted">Ainda não existem interações registadas nesta oportunidade.</p>
      ) : (
        <ul className="crm-list">
          {interactions.map((item) => (
            <li key={item.id} className="admin-row crm-list-item">
              <div className="crm-list-main">
                <strong>
                  {INTERACTION_KIND_LABELS[item.kind] ?? item.kind} ·{' '}
                  {INTERACTION_DIRECTION_LABELS[item.direction] ?? item.direction}
                </strong>
                {item.body && <p className="crm-request-message">{item.body}</p>}
              </div>
              <div className="crm-list-meta">
                {item.outcome && (
                  <span className="crm-badge">
                    {INTERACTION_OUTCOME_LABELS[item.outcome] ?? item.outcome}
                  </span>
                )}
                <span className="admin-muted">{formatLisbonDate(item.occurred_at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CrmPagination
        basePath={'/admin/crm/oportunidades/' + opportunityId}
        page={page}
        total={total}
      />
    </section>
  );
}
