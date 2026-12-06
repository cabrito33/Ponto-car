import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { isCrmId } from '@/lib/crm/commands';
import { contactRecord, vehicleOptions } from '@/lib/crm/records';
import { ORIGIN_LABELS, STAGE_LABELS } from '@/lib/crm/labels';
import { CrmReadError, CrmRecord } from '../../CrmRecord';
import { OpportunityForm } from '../../oportunidades/OpportunityForm';
import { ContactForm } from '../ContactForm';

export const dynamic = 'force-dynamic';

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await requireCrm();
  const { id } = await params;
  if (!isCrmId(id)) notFound();
  const [contact, vehicles] = await Promise.all([contactRecord(client, id), vehicleOptions(client)]);
  if (contact.error) return <CrmRecord title="Ficha do cliente"><CrmReadError /></CrmRecord>;
  if (!contact.data) notFound();
  const { name, revision, crm_contact_points: points, crm_opportunities: opportunities } = contact.data;
  const emails = points.filter(point => point.kind === 'email');
  const phones = points.filter(point => point.kind === 'phone');

  return (
    <CrmRecord title="Ficha do cliente">
      <section className="admin-card crm-section crm-record-data" aria-label="Dados guardados">
        <h2>{name}</h2>
        <dl>
          <dt>Email</dt><dd>{emails.map(point => point.normalized_value).join(' · ') || '—'}</dd>
          <dt>Telefone</dt><dd>{phones.map(point => point.normalized_value).join(' · ') || '—'}</dd>
          <dt>Revisão</dt><dd>{revision}</dd>
        </dl>
      </section>
      {emails.length > 1 || phones.length > 1 ? (
        <section className="admin-card crm-section"><p>Esta ficha tem vários canais do mesmo tipo. A edição está indisponível para preservar esses canais.</p></section>
      ) : <ContactForm saved={{ id, revision, name, email: emails[0]?.normalized_value ?? '', phone: phones[0]?.normalized_value ?? '' }} />}
      <section className="admin-card crm-section crm-record-data">
        <h2>Oportunidades associadas</h2>
        {opportunities.length ? <ul className="crm-list">{opportunities.map(opportunity => (
          <li key={opportunity.id}>
            <Link prefetch={false} className="crm-link" href={'/admin/crm/oportunidades/' + opportunity.id}>
              {opportunity.vehicle_label ?? 'Sem viatura associada'} · {STAGE_LABELS[opportunity.stage]} · {ORIGIN_LABELS[opportunity.origin]}
            </Link>
          </li>
        ))}</ul> : <p className="admin-muted">Sem oportunidades associadas.</p>}
      </section>
      {vehicles.error ? <CrmReadError /> : <OpportunityForm contact={id} vehicles={vehicles.data} />}
    </CrmRecord>
  );
}
