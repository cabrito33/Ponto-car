'use client';

import { useState, type FormEvent } from 'react';
import { TASK_KINDS, TASK_KIND_LABELS } from '@/lib/crm/labels';
import { utcToLisbonInput, type LisbonOffset } from '@/lib/crm/lisbon-time';
import {
  afterMutation,
  OperationStatus,
  RevisionStatus,
  useCrmOperation,
  type CommandBody,
} from '../CrmOperation';
import { LisbonDateTimeField, resolveLisbonFieldValue } from '../LisbonDateTimeField';
import { TaskCard, type TaskCardItem } from '../TaskCard';

export function TasksSection({
  opportunityId,
  opportunityOpen,
  revision,
  tasks,
  readError,
  initialDueAtLocal,
  nowMs,
}: {
  opportunityId: string;
  opportunityOpen: boolean;
  revision: number;
  tasks: TaskCardItem[];
  readError: boolean;
  initialDueAtLocal: string;
  nowMs: number;
}) {
  const operation = useCrmOperation();
  const [kind, setKind] = useState<string>('follow_up');
  const [title, setTitle] = useState('');
  const [dueLocal, setDueLocal] = useState(
    () => utcToLisbonInput(initialDueAtLocal)?.value ?? '',
  );
  const [offsetChoice, setOffsetChoice] = useState<LisbonOffset | ''>('');
  const [ambiguousOptions, setAmbiguousOptions] = useState<
    Array<{ offset: LisbonOffset; label: string; iso: string }>
  >([]);
  const [assigneeMode, setAssigneeMode] = useState('self');
  const [otherAssignee, setOtherAssignee] = useState('');
  const [localError, setLocalError] = useState('');
  const [operationId, setOperationId] = useState<string>(() => crypto.randomUUID());
  const [expected, setExpected] = useState(revision);
  const [conflict, setConflict] = useState(false);

  const disabled = operation.busy || !!operation.pending;
  const returnPath = '/admin/crm/oportunidades/' + encodeURIComponent(opportunityId);

  const overdue = tasks.filter(
    (t) => t.status === 'open' && Date.parse(t.due_at) < nowMs,
  );
  const upcoming = tasks.filter(
    (t) => t.status === 'open' && Date.parse(t.due_at) >= nowMs,
  );
  const resolved = tasks.filter((t) => t.status !== 'open');

  function resetOperationKey() {
    if (!operation.pending) {
      setOperationId(crypto.randomUUID());
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || !opportunityOpen) return;
    setLocalError('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setLocalError('Indique o título da tarefa.');
      return;
    }

    const resolvedDue = resolveLisbonFieldValue(dueLocal, offsetChoice);
    if (!resolvedDue.ok) {
      setAmbiguousOptions(resolvedDue.ambiguous ?? []);
      setLocalError(resolvedDue.message);
      return;
    }
    setAmbiguousOptions([]);

    const assignee = assigneeMode === 'other' ? otherAssignee.trim() : 'self';
    if (!assignee) {
      setLocalError('Indique um responsável válido.');
      return;
    }

    const command: CommandBody = {
      action: 'create_task',
      operation: operationId,
      opportunity: opportunityId,
      revision: expected,
      kind,
      title: trimmedTitle,
      dueAt: resolvedDue.iso,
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

  return (
    <section className="admin-card crm-section" aria-label="Tarefas">
      <h2>Tarefas</h2>

      {opportunityOpen && (
        <form className="crm-record-form" method="post" onSubmit={submit}>
          <fieldset disabled={disabled}>
            <label>
              <span>Tipo de tarefa</span>
              <select
                name="taskKind"
                value={kind}
                onChange={(event) => {
                  setKind(event.target.value);
                  resetOperationKey();
                }}
              >
                {TASK_KINDS.map((item) => (
                  <option key={item} value={item}>
                    {TASK_KIND_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Título da tarefa</span>
              <input
                type="text"
                name="taskTitle"
                maxLength={120}
                required
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setLocalError('');
                  resetOperationKey();
                }}
              />
            </label>

            <LisbonDateTimeField
              label="Prazo da tarefa"
              name="taskDueAt"
              value={dueLocal}
              onChange={(next) => {
                setDueLocal(next);
                setAmbiguousOptions([]);
                setLocalError('');
                resetOperationKey();
              }}
              offsetChoice={offsetChoice}
              onOffsetChange={(next) => {
                setOffsetChoice(next);
                setLocalError('');
                resetOperationKey();
              }}
              ambiguousOptions={ambiguousOptions}
            />

            <label>
              <span>Responsável</span>
              <select
                name="taskAssigneeMode"
                value={assigneeMode}
                onChange={(event) => {
                  setAssigneeMode(event.target.value);
                  resetOperationKey();
                }}
              >
                <option value="self">Atribuir-me</option>
                <option value="other">Indicar outro administrador</option>
              </select>
            </label>

            {assigneeMode === 'other' && (
              <label>
                <span>UUID do administrador</span>
                <input
                  type="text"
                  name="taskAssignee"
                  maxLength={36}
                  required
                  autoComplete="off"
                  value={otherAssignee}
                  onChange={(event) => {
                    setOtherAssignee(event.target.value);
                    resetOperationKey();
                  }}
                />
              </label>
            )}

            <button type="submit" className="crm-form-button" disabled={conflict}>
              Criar tarefa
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
      )}

      {readError ? (
        <p role="alert" className="message">Não foi possível carregar as tarefas desta oportunidade.</p>
      ) : (
        <>
          <h3 className="crm-subheading">Tarefas vencidas ({overdue.length})</h3>
          {overdue.length === 0 ? (
            <p className="admin-muted">Sem tarefas vencidas.</p>
          ) : (
            <ul className="crm-list">
              {overdue.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  opportunityOpen={opportunityOpen}
                  overdue={true}
                  returnPath={returnPath}
                />
              ))}
            </ul>
          )}

          <h3 className="crm-subheading">Tarefas futuras ({upcoming.length})</h3>
          {upcoming.length === 0 ? (
            <p className="admin-muted">Sem tarefas futuras.</p>
          ) : (
            <ul className="crm-list">
              {upcoming.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  opportunityOpen={opportunityOpen}
                  overdue={false}
                  returnPath={returnPath}
                />
              ))}
            </ul>
          )}

          <h3 className="crm-subheading">Tarefas resolvidas ({resolved.length})</h3>
          {resolved.length === 0 ? (
            <p className="admin-muted">Sem tarefas resolvidas.</p>
          ) : (
            <ul className="crm-list">
              {resolved.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  opportunityOpen={opportunityOpen}
                  overdue={false}
                  returnPath={returnPath}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
