import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmTasks, parsePage } from '@/lib/crm/queries';
import { assignedNames, assignmentLabel } from '@/lib/crm/records';
import { TASK_STATUSES, TASK_STATUS_LABELS } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPrivacy } from '../CrmOperation';
import { CrmPagination } from '../CrmPagination';
import { TaskCard } from '../TaskCard';

export const dynamic = 'force-dynamic';

export default async function CrmTasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const client = await requireCrm();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const overdue = sp.overdue === '1';
  const status = overdue ? 'open' : (allowValue(sp.status, TASK_STATUSES) ?? 'all');
  const data = await fetchCrmTasks(client, { status, overdue, page });
  const names = await assignedNames(client, data.items.map(task => task.assignee_id));
  const nowMs = Date.now();

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Tarefas</h1>
          <p className="admin-muted">Seguimento comercial e prazos de contacto.</p>
        </div>
      </div>

      <CrmNav />

      <CrmPrivacy>
        <section className="admin-card crm-section">
          <form method="get" className="crm-filter-bar">
            <label>
              Estado
              <select name="status" defaultValue={status}>
                <option value="all">Todas</option>
                {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <label className="admin-checkbox-inline">
              <input type="checkbox" name="overdue" value="1" defaultChecked={overdue} />
              <span>Apenas vencidas</span>
            </label>
            <button type="submit">Filtrar</button>
            {(status !== 'all' || overdue) && (
              <Link href="/admin/crm/tarefas" prefetch={false} className="crm-link">
                Limpar filtros
              </Link>
            )}
          </form>

          {data.error && (
            <p role="alert" className="message">
              Não foi possível consultar as tarefas.
            </p>
          )}

          {!data.error && data.items.length === 0 ? (
            <p className="admin-muted">Nenhuma tarefa encontrada com os filtros selecionados.</p>
          ) : (
            <ul className="crm-list">
              {data.items.map((task) => {
                const opp = task.crm_opportunities;
                const opportunityOpen = opp ? opp.closed_at === null : false;
                const isOverdue = task.status === 'open' && Date.parse(task.due_at) < nowMs;
                return (
                  <TaskCard
                    key={task.id}
                    task={{
                      id: task.id,
                      kind: task.kind,
                      title: task.title,
                      due_at: task.due_at,
                      status: task.status,
                      resolved_at: task.resolved_at,
                      assignee_id: task.assignee_id,
                      assignee_label: assignmentLabel(task.assignee_id, names, 'Por atribuir'),
                      revision: task.revision,
                      opportunity_id: task.opportunity_id,
                      opportunity_label: opp?.vehicle_label ?? null,
                      contact_name: opp?.crm_contacts?.name ?? null,
                    }}
                    opportunityOpen={opportunityOpen}
                    overdue={isOverdue}
                    returnPath="/admin/crm/tarefas"
                    showOpportunityLink={true}
                  />
                );
              })}
            </ul>
          )}

          <CrmPagination
            basePath="/admin/crm/tarefas"
            page={page}
            total={data.total}
            params={{ status, overdue: overdue ? '1' : undefined }}
          />
        </section>
      </CrmPrivacy>
    </section>
  );
}
