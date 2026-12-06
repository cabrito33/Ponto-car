import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { CrmCommandError, findCrmCandidates, isCrmId } from '@/lib/crm/commands';
import { compatibleOpportunities, requestRecord, testDriveDetails, tradeInDetails } from '@/lib/crm/records';
import { formatLisbonDate, ORIGIN_LABELS, REQUEST_KIND_LABELS, REQUEST_STATUS_LABELS } from '@/lib/crm/labels';
import { isContactCandidate, type ContactCandidate } from '../../CrmFields';
import { CrmReadError, CrmRecord } from '../../CrmRecord';
import { TriageForm } from '../TriageForm';

export const dynamic = 'force-dynamic';

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await requireCrm();
  const { id } = await params;
  if (!isCrmId(id)) notFound();
  const result = await requestRecord(client, id);
  if (result.error) return <CrmRecord title="Ficha do pedido"><CrmReadError /></CrmRecord>;
  if (!result.data) notFound();
  const item = result.data;
  const pending = item.status === 'pending';
  let canAccept = pending && !!(item.vehicle_id ||
    (!item.vehicle_label && item.kind !== 'test_drive' && item.kind !== 'vehicle_info'));
  let candidates: ContactCandidate[] = [];
  if (canAccept) {
    try {
      const matches = await findCrmCandidates(client, { email: item.submitted_email ?? '', phone: item.submitted_phone ?? '' });
      if (Array.isArray(matches)) candidates = matches.filter(isContactCandidate);
      else canAccept = false;
    } catch (error) {
      if (error instanceof CrmCommandError && error.code === 'forbidden') redirect('/admin/crm');
      canAccept = false;
    }
  }
  const [compatible, tradeIn, drive] = await Promise.all([
    candidates.length ? compatibleOpportunities(client, candidates.map(candidate => candidate.contact_id), item.vehicle_id) : null,
    pending && item.kind === 'trade_in' ? tradeInDetails(client, id) : null,
    pending && item.kind === 'test_drive' ? testDriveDetails(client, id) : null,
  ]);

  return (
    <CrmRecord title="Ficha do pedido">
      <section className="admin-card crm-section crm-record-data">
        <h2>{REQUEST_KIND_LABELS[item.kind]}</h2>
        <dl>
          <dt>Estado</dt><dd>{REQUEST_STATUS_LABELS[item.status]}</dd>
          <dt>Recebido</dt><dd>{formatLisbonDate(item.received_at)}</dd>
          <dt>Origem</dt><dd>{ORIGIN_LABELS[item.origin]}</dd>
          <dt>Viatura</dt><dd>{item.vehicle_label ?? '—'}</dd>
          {pending && <>
            <dt>Nome</dt><dd>{item.submitted_name ?? '—'}</dd>
            <dt>Email</dt><dd>{item.submitted_email ?? '—'}</dd>
            <dt>Telefone</dt><dd>{item.submitted_phone ?? '—'}</dd>
            <dt>Mensagem</dt><dd className="crm-request-message">{item.message ?? '—'}</dd>
          </>}
        </dl>
        {(tradeIn?.error || drive?.error) && <p role="alert">Os detalhes do pedido estão temporariamente indisponíveis.</p>}
        {tradeIn?.data && (
          <div className="crm-stack">
            <h3>Dados da retoma</h3>
            <p>{tradeIn.data.make} {tradeIn.data.model} · {tradeIn.data.year} · {tradeIn.data.mileage_km} km</p>
          </div>
        )}
        {drive?.data && (
          <div className="crm-stack">
            <h3>Preferência para o test-drive</h3>
            <p>{drive.data.preferred_from
              ? formatLisbonDate(drive.data.preferred_from) + ' a ' + formatLisbonDate(drive.data.preferred_until)
              : 'Sem horário indicado.'}</p>
          </div>
        )}
        {item.opportunity_id && <Link prefetch={false} className="crm-link" href={'/admin/crm/oportunidades/' + item.opportunity_id}>
          Consultar oportunidade associada
        </Link>}
      </section>
      {pending && <TriageForm request={id} candidates={candidates} opportunities={compatible?.data ?? []}
        canAccept={canAccept && !compatible?.error} />}
    </CrmRecord>
  );
}
