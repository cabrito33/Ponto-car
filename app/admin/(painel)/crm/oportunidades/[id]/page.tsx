import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { isCrmId } from '@/lib/crm/commands';
import { parsePage } from '@/lib/crm/queries';
import {
  assignedNames,
  assignmentLabel,
  opportunityHasEffectiveContact,
  opportunityInteractions,
  opportunityRecord,
  opportunityTasks,
  opportunityTestDrives,
  vehicleOptions,
} from '@/lib/crm/records';
import {
  formatLisbonDate,
  LOSS_REASON_LABELS,
  OPEN_STAGES,
  ORIGIN_LABELS,
  STAGE_LABELS,
} from '@/lib/crm/labels';
import { CrmReadError, CrmRecord } from '../../CrmRecord';
import { OpportunityForm } from '../OpportunityForm';
import { PipelineForm } from '../PipelineForm';
import { InteractionsSection } from '../InteractionsSection';
import { TasksSection } from '../TasksSection';
import { TestDriveCard, type TestDriveCardItem } from '../../TestDriveCard';

export const dynamic = 'force-dynamic';

export default async function OpportunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const { id } = await params;
  if (!isCrmId(id)) notFound();
  const sp = await searchParams;
  const page = parsePage(sp.page);

  const result = await opportunityRecord(client, id);
  if (result.error) return <CrmRecord title="Ficha da oportunidade"><CrmReadError /></CrmRecord>;
  if (!result.data) notFound();
  const item = result.data;
  const isOpen = OPEN_STAGES.some((stage) => stage === item.stage);

  const [vehicles, interactions, effectiveContact, tasks, testDrives] = await Promise.all([
    isOpen ? vehicleOptions(client, true) : Promise.resolve(null),
    opportunityInteractions(client, id, page),
    opportunityHasEffectiveContact(client, id),
    opportunityTasks(client, id),
    opportunityTestDrives(client, id),
  ]);

  const nowIso = new Date().toISOString();
  const names = await assignedNames(client, [item.owner_id, ...tasks.items.map(task => task.assignee_id)]);
  const nowMs = Date.parse(nowIso);
  const openTaskCount = tasks.items.filter((t) => t.status === 'open').length;

  const tdItems: TestDriveCardItem[] = testDrives.items
    .map((req): TestDriveCardItem | null => {
      const td = Array.isArray(req.crm_test_drives)
        ? req.crm_test_drives[0]
        : req.crm_test_drives;
      if (!td) return null;
      const veh = req.vehicles;
      const vehicleAvailable =
        Boolean(veh) && veh?.publication === 'published' && veh?.estado === 'Disponível';
      return {
        request_id: td.request_id,
        status: td.status,
        scheduled_at: td.scheduled_at,
        preferred_from: td.preferred_from,
        preferred_until: td.preferred_until,
        revision: td.revision,
        client_name: item.crm_contacts?.name ?? 'Cliente',
        vehicle_label: req.vehicle_label ?? item.vehicle_label ?? 'Sem viatura',
        opportunity_id: item.id,
        opportunity_open: isOpen,
        request_accepted: req.status === 'accepted',
        vehicle_available: vehicleAvailable,
        vehicle_matches_opportunity:
          Boolean(req.vehicle_id) && req.vehicle_id === item.vehicle_id,
      };
    })
    .filter((entry): entry is TestDriveCardItem => entry !== null);

  return (
    <CrmRecord title="Ficha da oportunidade">
      <section className="admin-card crm-section crm-record-data" aria-label="Dados guardados">
        <h2>{item.vehicle_label ?? 'Sem viatura associada'}</h2>
        <dl>
          <dt>Cliente</dt>
          <dd>
            <Link
              prefetch={false}
              className="crm-link"
              href={'/admin/crm/contactos/' + item.contact_id}
            >
              {item.crm_contacts?.name ?? 'Consultar cliente'}
            </Link>
          </dd>
          <dt>Etapa</dt>
          <dd>{STAGE_LABELS[item.stage] ?? item.stage}</dd>
          <dt>Origem</dt>
          <dd>{ORIGIN_LABELS[item.origin] ?? item.origin}</dd>
          <dt>Responsável</dt>
          <dd>{assignmentLabel(item.owner_id, names, 'Sem responsável')}</dd>
          <dt>Criada em</dt>
          <dd>{formatLisbonDate(item.created_at)}</dd>
          {item.first_contacted_at && (
            <>
              <dt>Primeiro contacto</dt>
              <dd>{formatLisbonDate(item.first_contacted_at)}</dd>
            </>
          )}
          {item.closed_at && (
            <>
              <dt>Fechada em</dt>
              <dd>{formatLisbonDate(item.closed_at)}</dd>
            </>
          )}
          {item.loss_reason && (
            <>
              <dt>Motivo da perda</dt>
              <dd>{LOSS_REASON_LABELS[item.loss_reason] ?? item.loss_reason}</dd>
            </>
          )}
          <dt>Revisão</dt>
          <dd>{item.revision}</dd>
        </dl>
      </section>

      <PipelineForm
        opportunityId={id}
        stage={item.stage}
        revision={item.revision}
        hasEffectiveContact={effectiveContact.hasContact}
        openTaskCount={openTaskCount}
      />

      {vehicles &&
        (vehicles.error ? (
          <CrmReadError />
        ) : (
          <OpportunityForm
            contact={item.contact_id}
            vehicles={vehicles.data}
            saved={{
              id,
              revision: item.revision,
              vehicleId: item.vehicle_id,
              vehicleLabel: item.vehicle_label,
              ownerId: item.owner_id,
            }}
          />
        ))}

      <InteractionsSection
        opportunityId={id}
        revision={item.revision}
        interactions={interactions.items}
        total={interactions.total}
        page={page}
        readError={interactions.error}
        initialOccurredAtLocal={nowIso}
      />

      <TasksSection
        opportunityId={id}
        opportunityOpen={isOpen}
        revision={item.revision}
        tasks={tasks.items.map(task => ({
          ...task, assignee_label: assignmentLabel(task.assignee_id, names, 'Por atribuir'),
        }))}
        readError={tasks.error}
        initialDueAtLocal={new Date(nowMs + 24 * 60 * 60 * 1000).toISOString()}
        nowMs={nowMs}
      />

      {tdItems.length > 0 && (
        <section className="admin-card crm-section" aria-label="Test-drives da oportunidade">
          <h2>Test-drives</h2>
          <p className="admin-muted">
            Cada marcação ocupa 30 minutos em Europe/Lisbon.
          </p>
          <ul className="crm-list">
            {tdItems.map((td) => (
              <TestDriveCard
                key={td.request_id}
                item={td}
                returnPath={'/admin/crm/oportunidades/' + encodeURIComponent(id)}
                showOpportunityLink={false}
              />
            ))}
          </ul>
        </section>
      )}
    </CrmRecord>
  );
}
