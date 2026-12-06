'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { afterMutation, OperationStatus, RevisionStatus, useCrmOperation } from '../CrmOperation';
import { field, isContactCandidate, matchingChannels, OriginField, VehicleField, type VehicleOption, type ContactCandidate } from '../CrmFields';

type SavedContact = { id: string; revision: number; name: string; email: string; phone: string };

export function ContactForm({ saved, vehicles = [] }: { saved?: SavedContact; vehicles?: VehicleOption[] }) {
  const operation = useCrmOperation();
  const [name, setName] = useState(saved?.name ?? '');
  const [email, setEmail] = useState(saved?.email ?? '');
  const [phone, setPhone] = useState(saved?.phone ?? '');
  const [checked, setChecked] = useState<ContactCandidate[] | null>(null);
  const [allowShared, setAllowShared] = useState(false);
  const [expected, setExpected] = useState(saved?.revision ?? 0);
  const [conflict, setConflict] = useState(false);
  const disabled = operation.busy || !!operation.pending;
  const needsShared = !!checked?.length || operation.error === 'shared';

  function changeChannel(set: (value: string) => void, value: string) {
    set(value);
    setChecked(null);
    setAllowShared(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || conflict || (!saved && !checked) || (needsShared && !allowShared)) return;
    const values = { name, email, phone, allowShared };
    const form = new FormData(event.currentTarget);
    const command = saved
      ? { ...values, action: 'edit_contact', contact: saved.id, revision: expected }
      : { ...values, action: 'create_contact', operation: crypto.randomUUID(), origin: field(form, 'origin'), vehicle: field(form, 'vehicle') || null };
    void operation.send(command, data => {
      if (saved) {
        return afterMutation('/admin/crm/contactos/' + saved.id);
      } else if (data && typeof data === 'object' && 'contact_id' in data && typeof data.contact_id === 'string') {
        return afterMutation('/admin/crm/contactos/' + encodeURIComponent(data.contact_id));
      }
      throw new Error();
    }, code => { if (code === 'revision') setConflict(true); });
  }

  return (
    <section className="admin-card crm-section">
      <h2>{saved ? 'Editar cliente' : 'Dados do cliente'}</h2>
      <form className="crm-record-form" method="post" onSubmit={submit}>
        <fieldset disabled={disabled}>
          <label>Nome<input value={name} onChange={event => setName(event.target.value)} required maxLength={120} autoComplete="off" /></label>
          <label>Email<input type="email" value={email} onChange={event => changeChannel(setEmail, event.target.value)} maxLength={254} autoComplete="off" /></label>
          <label>Telefone<input type="tel" value={phone} onChange={event => changeChannel(setPhone, event.target.value)} maxLength={32} autoComplete="off" aria-describedby="crm-phone-help" /></label>
          <p id="crm-phone-help" className="admin-muted">Indique pelo menos um canal. Use o indicativo internacional no telefone, por exemplo +351.</p>
          {!saved && <><OriginField /><VehicleField vehicles={vehicles} /></>}
          {!saved && (
            <button type="button" className="crm-form-button" disabled={!email.trim() && !phone.trim()}
              onClick={() => {
                setChecked(null);
                setAllowShared(false);
                void operation.send({ action: 'find', email, phone }, data => {
                  if (Array.isArray(data)) setChecked(data.filter(isContactCandidate));
                });
              }}>
              Pesquisar duplicados
            </button>
          )}
          {checked && (checked.length ? (
            <div className="crm-stack" aria-live="polite">
              <p>Possíveis duplicados</p>
              <ul className="crm-list">
                {checked.map(candidate => (
                  <li key={candidate.contact_id}>
                    <Link className="crm-link" prefetch={false} href={'/admin/crm/contactos/' + candidate.contact_id}>{candidate.name}</Link>
                    {' · '}{matchingChannels(candidate)}
                  </li>
                ))}
              </ul>
            </div>
          ) : <p role="status">Nenhum canal coincidente encontrado.</p>)}
          {needsShared && (
            <label className="crm-confirm"><input type="checkbox" checked={allowShared} onChange={event => setAllowShared(event.target.checked)} />
              Confirmo que este cliente pode partilhar o canal de contacto.
            </label>
          )}
          <button type="submit" className="crm-form-button" disabled={conflict || (!saved && !checked) || (needsShared && !allowShared)}>
            {saved ? 'Guardar cliente' : 'Criar cliente e oportunidade'}
          </button>
        </fieldset>
        <OperationStatus operation={operation} />
        {saved && <RevisionStatus conflict={conflict} latest={saved.revision !== expected} blocked={disabled}
          onReconcile={() => { setExpected(saved.revision); setConflict(false); operation.clearError(); }} />}
      </form>
    </section>
  );
}
