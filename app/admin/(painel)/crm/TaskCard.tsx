'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  formatLisbonDate,
  TASK_KIND_LABELS,
  TASK_STATUS_LABELS,
} from '@/lib/crm/labels';
import { utcToLisbonInput, type LisbonOffset } from '@/lib/crm/lisbon-time';
import {
  afterMutation,
  OperationStatus,
  RevisionStatus,
  useCrmOperation,
  type CommandBody,
} from './CrmOperation';
import { LisbonDateTimeField, resolveLisbonFieldValue } from './LisbonDateTimeField';

export type TaskCardItem = {
  id: string;
  kind: string;
  title: string;
  due_at: string;
  status: string;
  resolved_at: string | null;
  assignee_id: string | null;
  revision: number;
  opportunity_id?: string;
  opportunity_label?: string | null;
  contact_name?: string | null;
};

export function TaskCard({
  task,
  opportunityOpen,
  overdue,
  returnPath,
  showOpportunityLink = false,
}: {
  task: TaskCardItem;
  opportunityOpen: boolean;
  overdue: boolean;
  returnPath: string;
  showOpportunityLink?: boolean;
}) {
  const operation = useCrmOperation();
  const [mode, setMode] = useState<'view' | 'edit' | 'done' | 'cancelled'>('view');
  const [title, setTitle] = useState(task.title);
  const [dueLocal, setDueLocal] = useState(() => utcToLisbonInput(task.due_at)?.value ?? '');
  const [offsetChoice, setOffsetChoice] = useState<LisbonOffset | ''>('');
  const [ambiguousOptions, setAmbiguousOptions] = useState<
    Array<{ offset: LisbonOffset; label: string; iso: string }>
  >([]);
  const [assigneeMode, setAssigneeMode] = useState(task.assignee_id ? 'keep' : 'self');
  const [otherAssignee, setOtherAssignee] = useState('');
  const [confirmedResolve, setConfirmedResolve] = useState(false);
  const [localError, setLocalError] = useState('');
  const [expected, setExpected] = useState(task.revision);
  const [conflict, setConflict] = useState(false);

  const disabled = operation.busy || !!operation.pending;
  const canMutate = task.status === 'open' && opportunityOpen;

  function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict) return;
    setLocalError('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setLocalError('Indique o título da tarefa.');
      return;
    }

    const resolved = resolveLisbonFieldValue(dueLocal, offsetChoice);
    if (!resolved.ok) {
      setAmbiguousOptions(resolved.ambiguous ?? []);
      setLocalError(resolved.message);
      return;
    }
    setAmbiguousOptions([]);

    const assignee =
      assigneeMode === 'keep'
        ? task.assignee_id
        : assigneeMode === 'other'
          ? otherAssignee.trim()
          : 'self';

    if (!assignee) {
      setLocalError('Indique um responsável válido.');
      return;
    }

    const command: CommandBody = {
      action: 'edit_task',
      task: task.id,
      revision: expected,
      title: trimmedTitle,
      dueAt: resolved.iso,
      assignee,
    };

    void operation.send(
      command,
      () => afterMutation(returnPath),
      (code) => {
        if (code === 'revision') setConflict(true);
      },
    );
  }

  function submitResolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || !confirmedResolve || (mode !== 'done' && mode !== 'cancelled')) {
      return;
    }
    const command: CommandBody = {
      action: 'resolve_task',
      task: task.id,
      revision: expected,
      status: mode,
      confirmed: true,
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
    <li className="admin-row crm-task-card">
      <div className="crm-row-between">
        <div className="crm-list-main">
          <strong>{task.title}</strong>
          <span className="admin-muted">
            {TASK_KIND_LABELS[task.kind] ?? task.kind} · Responsável:{' '}
            {task.assignee_id ?? 'Por atribuir'}
          </span>
          {showOpportunityLink && task.opportunity_id && (
            <Link
              href={'/admin/crm/oportunidades/' + task.opportunity_id}
              prefetch={false}
              className="crm-link"
            >
              {task.contact_name ?? 'Oportunidade'}
              {task.opportunity_label ? ` — ${task.opportunity_label}` : ''}
            </Link>
          )}
        </div>
        <div className="crm-list-meta">
          <span className="crm-badge">{TASK_STATUS_LABELS[task.status] ?? task.status}</span>
          {overdue && task.status === 'open' && <span className="crm-badge">Vencida</span>}
          <span className="admin-muted">Prazo: {formatLisbonDate(task.due_at)}</span>
          {task.resolved_at && (
            <span className="admin-muted">Resolvida: {formatLisbonDate(task.resolved_at)}</span>
          )}
        </div>
      </div>

      {canMutate && (
        <div className="crm-inline-actions">
          <button
            type="button"
            className="crm-form-button"
            disabled={disabled}
            onClick={() => {
              setMode(mode === 'edit' ? 'view' : 'edit');
              setLocalError('');
              operation.clearError();
            }}
          >
            {mode === 'edit' ? 'Fechar edição' : 'Editar tarefa'}
          </button>
          <button
            type="button"
            className="crm-form-button"
            disabled={disabled}
            onClick={() => {
              setMode(mode === 'done' ? 'view' : 'done');
              setConfirmedResolve(false);
              setLocalError('');
              operation.clearError();
            }}
          >
            Concluir tarefa
          </button>
          <button
            type="button"
            className="crm-form-button"
            disabled={disabled}
            onClick={() => {
              setMode(mode === 'cancelled' ? 'view' : 'cancelled');
              setConfirmedResolve(false);
              setLocalError('');
              operation.clearError();
            }}
          >
            Cancelar tarefa
          </button>
        </div>
      )}

      {canMutate && mode === 'edit' && (
        <form className="crm-record-form" method="post" onSubmit={submitEdit}>
          <fieldset disabled={disabled}>
            <label>
              <span>Título da tarefa</span>
              <input
                type="text"
                name="title"
                maxLength={120}
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <LisbonDateTimeField
              label="Prazo"
              name="dueAt"
              value={dueLocal}
              onChange={(next) => {
                setDueLocal(next);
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

            <label>
              <span>Responsável</span>
              <select
                name="assigneeMode"
                value={assigneeMode}
                onChange={(event) => setAssigneeMode(event.target.value)}
              >
                {task.assignee_id && <option value="keep">Manter responsável atual</option>}
                <option value="self">Atribuir-me</option>
                <option value="other">Indicar outro administrador</option>
              </select>
            </label>

            {assigneeMode === 'other' && (
              <label>
                <span>UUID do administrador</span>
                <input
                  type="text"
                  name="assignee"
                  maxLength={36}
                  required
                  autoComplete="off"
                  value={otherAssignee}
                  onChange={(event) => setOtherAssignee(event.target.value)}
                />
              </label>
            )}

            <button type="submit" className="crm-form-button" disabled={conflict}>
              Guardar tarefa
            </button>
          </fieldset>
        </form>
      )}

      {canMutate && (mode === 'done' || mode === 'cancelled') && (
        <form className="crm-record-form" method="post" onSubmit={submitResolve}>
          <fieldset disabled={disabled}>
            <label className="crm-confirm">
              <input
                type="checkbox"
                checked={confirmedResolve}
                onChange={(event) => setConfirmedResolve(event.target.checked)}
              />
              {mode === 'done'
                ? 'Confirmo que esta tarefa foi concluída.'
                : 'Confirmo o cancelamento desta tarefa.'}
            </label>
            <button
              type="submit"
              className="crm-form-button"
              disabled={conflict || !confirmedResolve}
            >
              {mode === 'done' ? 'Confirmar conclusão' : 'Confirmar cancelamento'}
            </button>
          </fieldset>
        </form>
      )}

      {localError && <p role="alert" className="message">{localError}</p>}
      <OperationStatus operation={operation} />
      <RevisionStatus
        conflict={conflict}
        latest={task.revision !== expected}
        blocked={disabled}
        onReconcile={() => {
          setExpected(task.revision);
          setConflict(false);
          operation.clearError();
        }}
      />
    </li>
  );
}
