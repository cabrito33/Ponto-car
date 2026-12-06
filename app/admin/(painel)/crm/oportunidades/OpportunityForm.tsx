'use client';

import { useState, type FormEvent } from 'react';
import { afterMutation, OperationStatus, RevisionStatus, useCrmOperation, type CommandBody } from '../CrmOperation';
import { field, OriginField, VehicleField, type VehicleOption } from '../CrmFields';

type SavedOpportunity = { id: string; revision: number; vehicleId: string | null; vehicleLabel: string | null; ownerId: string | null };

export function OpportunityForm({ contact, saved, vehicles }: {
  contact: string; saved?: SavedOpportunity; vehicles: VehicleOption[];
}) {
  const operation = useCrmOperation();
  const [ownerMode, setOwnerMode] = useState(saved ? 'keep' : 'none');
  const [expected, setExpected] = useState(saved?.revision ?? 0);
  const [conflict, setConflict] = useState(false);
  const [allowEquivalent, setAllowEquivalent] = useState(false);
  const disabled = operation.busy || !!operation.pending;
  const needsConfirmation = operation.error === 'equivalent';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || (needsConfirmation && !allowEquivalent)) return;
    const form = new FormData(event.currentTarget);
    const owner = ownerMode === 'keep' ? saved?.ownerId ?? null
      : ownerMode === 'other' ? field(form, 'owner') : ownerMode === 'self' ? 'self' : null;
    const vehicle = field(form, 'vehicle') || null;
    const command: CommandBody = saved
      ? { action: 'edit_opportunity', opportunity: saved.id, revision: expected, vehicle, owner }
      : { action: 'create_opportunity', contact, operation: crypto.randomUUID(), origin: field(form, 'origin'),
        vehicle, owner, allowEquivalent };
    void operation.send(command, data => {
      const id = saved?.id ?? data;
      if (typeof id !== 'string') throw new Error();
      return afterMutation('/admin/crm/oportunidades/' + encodeURIComponent(id));
    }, code => {
      if (code === 'revision') setConflict(true);
      if (code === 'equivalent') setAllowEquivalent(false);
    });
  }

  return (
    <section className="admin-card crm-section">
      <h2>{saved ? 'Editar oportunidade' : 'Criar oportunidade adicional'}</h2>
      <form className="crm-record-form" method="post" onSubmit={submit}>
        <fieldset disabled={disabled}>
          {!saved && <OriginField />}
          <VehicleField vehicles={vehicles} original={saved && { id: saved.vehicleId, label: saved.vehicleLabel }}
            onChange={() => { setAllowEquivalent(false); if (needsConfirmation) operation.clearError(); }} />
          <label><span id="crm-owner-label">Responsável</span>
            <select aria-labelledby="crm-owner-label" value={ownerMode} onChange={event => setOwnerMode(event.target.value)}>
              {saved && <option value="keep">Manter responsável atual</option>}
              <option value="none">Sem responsável</option>
              <option value="self">Atribuir-me</option>
              <option value="other">Indicar outro administrador</option>
            </select>
          </label>
          {ownerMode === 'other' && <label>UUID do administrador<input name="owner" required maxLength={36} autoComplete="off" /></label>}
          {needsConfirmation && <label className="crm-confirm">
            <input type="checkbox" checked={allowEquivalent} onChange={event => setAllowEquivalent(event.target.checked)} />
            Confirmo a criação de outra oportunidade equivalente.
          </label>}
          <button type="submit" className="crm-form-button" disabled={conflict || (needsConfirmation && !allowEquivalent)}>
            {saved ? 'Guardar oportunidade' : 'Criar oportunidade'}
          </button>
        </fieldset>
        <OperationStatus operation={operation} />
        {saved && <RevisionStatus conflict={conflict} latest={saved.revision !== expected} blocked={disabled}
          onReconcile={() => { setExpected(saved.revision); setConflict(false); operation.clearError(); }} />}
      </form>
    </section>
  );
}
