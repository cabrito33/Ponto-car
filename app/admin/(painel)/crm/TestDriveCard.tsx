'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { formatLisbonDate, TEST_DRIVE_STATUS_LABELS } from '@/lib/crm/labels';
import { utcToLisbonInput, type LisbonOffset } from '@/lib/crm/lisbon-time';
import {
  afterMutation,
  OperationStatus,
  RevisionStatus,
  useCrmOperation,
  type CommandBody,
} from './CrmOperation';
import { LisbonDateTimeField, resolveLisbonFieldValue } from './LisbonDateTimeField';

export type TestDriveCardItem = {
  request_id: string;
  status: string;
  scheduled_at: string | null;
  preferred_from: string | null;
  preferred_until: string | null;
  revision: number;
  client_name: string;
  vehicle_label: string;
  opportunity_id: string | null;
  opportunity_open: boolean;
  request_accepted: boolean;
  vehicle_available: boolean;
  vehicle_matches_opportunity: boolean;
};

export function TestDriveCard({
  item,
  returnPath,
  showOpportunityLink = true,
}: {
  item: TestDriveCardItem;
  returnPath: string;
  showOpportunityLink?: boolean;
}) {
  const operation = useCrmOperation();
  const [mode, setMode] = useState<'view' | 'schedule' | 'cancel'>('view');
  const [scheduledLocal, setScheduledLocal] = useState(
    () =>
      utcToLisbonInput(item.scheduled_at ?? item.preferred_from)?.value ?? '',
  );
  const [offsetChoice, setOffsetChoice] = useState<LisbonOffset | ''>('');
  const [ambiguousOptions, setAmbiguousOptions] = useState<
    Array<{ offset: LisbonOffset; label: string; iso: string }>
  >([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [localError, setLocalError] = useState('');
  const [expected, setExpected] = useState(item.revision);
  const [conflict, setConflict] = useState(false);

  const disabled = operation.busy || !!operation.pending;
  const isClosed = item.status === 'completed' || item.status === 'cancelled';
  const canSchedule =
    !isClosed &&
    item.request_accepted &&
    item.opportunity_open &&
    item.vehicle_available &&
    item.vehicle_matches_opportunity;
  const unavailableWarning =
    !isClosed &&
    (!item.vehicle_available || !item.vehicle_matches_opportunity);

  function submitSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || !canSchedule) return;
    setLocalError('');

    const resolved = resolveLisbonFieldValue(scheduledLocal, offsetChoice);
    if (!resolved.ok) {
      setAmbiguousOptions(resolved.ambiguous ?? []);
      setLocalError(resolved.message);
      return;
    }
    setAmbiguousOptions([]);

    const command: CommandBody = {
      action: 'update_test_drive',
      request: item.request_id,
      revision: expected,
      status: 'confirmed',
      scheduledAt: resolved.iso,
    };
    void operation.send(
      command,
      () => afterMutation(returnPath),
      (code) => {
        if (code === 'revision') setConflict(true);
      },
    );
  }

  function submitComplete() {
    if (disabled || conflict || item.status !== 'confirmed' || !item.request_accepted) return;
    setLocalError('');
    const command: CommandBody = {
      action: 'update_test_drive',
      request: item.request_id,
      revision: expected,
      status: 'completed',
      scheduledAt: null,
    };
    void operation.send(
      command,
      () => afterMutation(returnPath),
      (code) => {
        if (code === 'revision') setConflict(true);
      },
    );
  }

  function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || !confirmCancel || isClosed || !item.request_accepted) return;
    setLocalError('');
    const command: CommandBody = {
      action: 'update_test_drive',
      request: item.request_id,
      revision: expected,
      status: 'cancelled',
      scheduledAt: null,
    };
    void operation.send(
      command,
      () => afterMutation(returnPath),
      (code) => {
        if (code === 'revision') setConflict(true);
      },
    );
  }

  return (
    <li className="admin-row crm-task-card" data-request-id={item.request_id}>
      <div className="crm-row-between">
        <div className="crm-list-main">
          <strong>{item.client_name}</strong>
          <span className="admin-muted">Viatura: {item.vehicle_label}</span>
          {showOpportunityLink && item.opportunity_id && (
            <Link
              href={'/admin/crm/oportunidades/' + item.opportunity_id}
              prefetch={false}
              className="crm-link"
            >
              Abrir oportunidade
            </Link>
          )}
          {!item.request_accepted && (
            <Link
              href={'/admin/crm/pedidos/' + item.request_id}
              prefetch={false}
              className="crm-link"
            >
              Triar pedido pendente
            </Link>
          )}
          {item.preferred_from && (
            <span className="admin-muted">
              Preferência (Europe/Lisbon): {formatLisbonDate(item.preferred_from)}
              {item.preferred_until ? ` — ${formatLisbonDate(item.preferred_until)}` : ''}
            </span>
          )}
        </div>
        <div className="crm-list-meta">
          <span className="crm-badge">
            {TEST_DRIVE_STATUS_LABELS[item.status] ?? item.status}
          </span>
          <span className="admin-muted">
            Confirmado (Europe/Lisbon): {formatLisbonDate(item.scheduled_at)}
          </span>
        </div>
      </div>

      {unavailableWarning && (
        <p role="alert" className="message">
          {!item.vehicle_available
            ? 'Viatura indisponível no inventário. A marcação existente não foi cancelada automaticamente.'
            : 'A viatura da oportunidade foi alterada. A marcação existente não foi cancelada automaticamente.'}
        </p>
      )}

      {!isClosed && item.request_accepted && (
        <div className="crm-inline-actions">
          {canSchedule && (
            <button
              type="button"
              className="crm-form-button"
              disabled={disabled}
              onClick={() => {
                setMode(mode === 'schedule' ? 'view' : 'schedule');
                setLocalError('');
                operation.clearError();
              }}
            >
              {item.status === 'confirmed' ? 'Reagendar' : 'Confirmar horário'}
            </button>
          )}
          {item.status === 'confirmed' && (
            <button
              type="button"
              className="crm-form-button"
              disabled={disabled || conflict}
              onClick={submitComplete}
            >
              Marcar como realizado
            </button>
          )}
          <button
            type="button"
            className="crm-form-button"
            disabled={disabled}
            onClick={() => {
              setMode(mode === 'cancel' ? 'view' : 'cancel');
              setConfirmCancel(false);
              setLocalError('');
              operation.clearError();
            }}
          >
            Cancelar marcação
          </button>
        </div>
      )}

      {mode === 'schedule' && canSchedule && (
        <form className="crm-record-form" method="post" onSubmit={submitSchedule}>
          <fieldset disabled={disabled}>
            <p className="admin-muted">Cada marcação de test-drive ocupa 30 minutos.</p>
            <LisbonDateTimeField
              label="Horário do test-drive"
              name="scheduledAt"
              value={scheduledLocal}
              onChange={(next) => {
                setScheduledLocal(next);
                setAmbiguousOptions([]);
                setLocalError('');
              }}
              offsetChoice={offsetChoice}
              onOffsetChange={(next) => {
                setOffsetChoice(next);
                setLocalError('');
              }}
              ambiguousOptions={ambiguousOptions}
            />
            <button type="submit" className="crm-form-button" disabled={conflict}>
              {item.status === 'confirmed' ? 'Guardar novo horário' : 'Confirmar test-drive'}
            </button>
          </fieldset>
        </form>
      )}

      {mode === 'cancel' && !isClosed && item.request_accepted && (
        <form className="crm-record-form" method="post" onSubmit={submitCancel}>
          <fieldset disabled={disabled}>
            <label className="crm-confirm">
              <input
                type="checkbox"
                checked={confirmCancel}
                onChange={(event) => setConfirmCancel(event.target.checked)}
              />
              Confirmo o cancelamento desta marcação de test-drive.
            </label>
            <button
              type="submit"
              className="crm-form-button"
              disabled={conflict || !confirmCancel}
            >
              Confirmar cancelamento
            </button>
          </fieldset>
        </form>
      )}

      {localError && <p role="alert" className="message">{localError}</p>}
      <OperationStatus operation={operation} />
      <RevisionStatus
        conflict={conflict}
        latest={item.revision !== expected}
        blocked={disabled}
        onReconcile={() => {
          setExpected(item.revision);
          setConflict(false);
          operation.clearError();
        }}
      />
    </li>
  );
}
