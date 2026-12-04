import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { allowValue, fetchCrmTasks, parsePage } from '@/lib/crm/queries';
import { formatLisbonDate, TASK_KIND_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from '@/lib/crm/labels';
import { CrmNav } from '../CrmNav';
import { CrmPagination } from '../CrmPagination';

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

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">Tarefas</h1>
          <p className="admin-muted">Seguimento comercial e prazos de contacto.</p>
        </div>
      </div>

      <CrmNav />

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
            {data.items.map((task) => (
              <li key={task.id} className="admin-row crm-row-between">
                <div className="crm-list-main">
                  <strong>{task.title}</strong>
                  <span className="admin-muted">{TASK_KIND_LABELS[task.kind] ?? task.kind}</span>
                </div>
                <div className="crm-list-meta">
                  <span className="crm-badge">{TASK_STATUS_LABELS[task.status] ?? task.status}</span>
                  <span className="admin-muted">Prazo: {formatLisbonDate(task.due_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <CrmPagination
          basePath="/admin/crm/tarefas"
          page={page}
          total={data.total}
          params={{ status, overdue: overdue ? '1' : undefined }}
        />
      </section>
    </section>
  );
}
