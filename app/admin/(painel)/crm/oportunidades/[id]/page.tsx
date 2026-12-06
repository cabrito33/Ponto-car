import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { isCrmId } from '@/lib/crm/commands';
import { opportunityRecord, vehicleOptions } from '@/lib/crm/records';
import { OPEN_STAGES, ORIGIN_LABELS, STAGE_LABELS } from '@/lib/crm/labels';
import { CrmReadError, CrmRecord } from '../../CrmRecord';
import { OpportunityForm } from '../OpportunityForm';

export const dynamic = 'force-dynamic';

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await requireCrm();
  const { id } = await params;
  if (!isCrmId(id)) notFound();
  const result = await opportunityRecord(client, id);
  if (result.error) return <CrmRecord title="Ficha da oportunidade"><CrmReadError /></CrmRecord>;
  if (!result.data) notFound();
  const item = result.data;
  const vehicles = OPEN_STAGES.some(stage => stage === item.stage) ? await vehicleOptions(client, true) : null;

  return (
    <CrmRecord title="Ficha da oportunidade">
      <section className="admin-card crm-section crm-record-data" aria-label="Dados guardados">
        <h2>{item.vehicle_label ?? 'Sem viatura associada'}</h2>
        <dl>
          <dt>Cliente</dt><dd><Link prefetch={false} className="crm-link" href={'/admin/crm/contactos/' + item.contact_id}>
            {item.crm_contacts?.name ?? 'Consultar cliente'}
          </Link></dd>
          <dt>Etapa</dt><dd>{STAGE_LABELS[item.stage]}</dd>
          <dt>Origem</dt><dd>{ORIGIN_LABELS[item.origin]}</dd>
          <dt>Responsável</dt><dd>{item.owner_id ?? 'Sem responsável'}</dd>
          <dt>Revisão</dt><dd>{item.revision}</dd>
        </dl>
      </section>
      {vehicles && (vehicles.error ? <CrmReadError /> : <OpportunityForm contact={item.contact_id} vehicles={vehicles.data}
        saved={{ id, revision: item.revision, vehicleId: item.vehicle_id, vehicleLabel: item.vehicle_label, ownerId: item.owner_id }} />)}
    </CrmRecord>
  );
}
