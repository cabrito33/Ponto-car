import Link from 'next/link';
import { requireCrm } from '@/lib/supabase/crm-auth';
import { fetchCrmDashboard } from '@/lib/crm/queries';
import {
  formatLisbonDate,
  ORIGIN_LABELS,
  REQUEST_KIND_LABELS,
  REQUEST_STATUS_LABELS,
  STAGE_LABELS,
  STAGE_ORDER,
  TASK_KIND_LABELS,
  TEST_DRIVE_STATUS_LABELS,
} from '@/lib/crm/labels';
import { CrmNav } from './CrmNav';

export const dynamic = 'force-dynamic';

function formatCount(value: number | null): string {
  return value === null ? '—' : String(value);
}

export default async function CrmHome() {
  const client = await requireCrm();
  const data = await fetchCrmDashboard(client);
  const pipelineValues = STAGE_ORDER.map((s) => data.pipeline[s]);
  const pipelineReady = pipelineValues.every((v) => v !== null);
  const totalPipeline = pipelineReady
    ? pipelineValues.reduce<number>((sum, v) => sum + (v ?? 0), 0)
    : 0;

  return (
    <section className="crm-page">
      <div className="crm-header">
        <div>
          <h1 className="font-display text-3xl font-bold">CRM Ponto Car</h1>
          <p className="admin-muted">Visão geral comercial, fila de triagem e acompanhamento de oportunidades.</p>
        </div>
      </div>

      <CrmNav />

      {data.error && (
        <p role="alert" className="message">
          Não foi possível carregar todos os indicadores do CRM. Alguns valores estão indisponíveis.
        </p>
      )}

      <div className="crm-kpi-grid">
        <Link href="/admin/crm/pedidos?status=pending" prefetch={false} className="admin-card crm-kpi-card">
          <span className="crm-kpi-label">Pedidos pendentes de triagem</span>
          <strong className={data.counts.pendingRequests ? 'crm-kpi-accent' : ''}>
            {formatCount(data.counts.pendingRequests)}
          </strong>
        </Link>
        <Link href="/admin/crm/oportunidades?scope=open" prefetch={false} className="admin-card crm-kpi-card">
          <span className="crm-kpi-label">Oportunidades abertas</span>
          <strong>{formatCount(data.counts.openOpportunities)}</strong>
        </Link>
        <Link href="/admin/crm/tarefas?overdue=1" prefetch={false} className="admin-card crm-kpi-card">
          <span className="crm-kpi-label">Tarefas vencidas</span>
          <strong className={data.counts.overdueTasks ? 'crm-kpi-accent' : ''}>
            {formatCount(data.counts.overdueTasks)}
          </strong>
        </Link>
        <Link href="/admin/crm/agenda?status=confirmed&upcoming=1" prefetch={false} className="admin-card crm-kpi-card">
          <span className="crm-kpi-label">Test-drives confirmados futuros</span>
          <strong>{formatCount(data.counts.upcomingTestDrives)}</strong>
        </Link>
      </div>

      <section className="admin-card crm-section" aria-labelledby="crm-pipeline-heading">
        <div className="crm-section-head">
          <h2 id="crm-pipeline-heading">Distribuição do pipeline comercial</h2>
          <Link href="/admin/crm/oportunidades" prefetch={false} className="crm-link">
            Ver oportunidades
          </Link>
        </div>
        <div className="crm-pipeline-grid">
          {STAGE_ORDER.map((stage) => {
            const count = data.pipeline[stage];
            const pct = count !== null && totalPipeline > 0 ? Math.round((count / totalPipeline) * 100) : 0;
            return (
              <Link
                key={stage}
                href={`/admin/crm/oportunidades?stage=${stage}`}
                prefetch={false}
                className="crm-pipeline-item"
              >
                <div className="crm-pipeline-row">
                  <span>{STAGE_LABELS[stage]}</span>
                  <strong>{formatCount(count)}</strong>
                </div>
                <div className="crm-pipeline-bar" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="crm-two-col">
        <section className="admin-card crm-section" aria-labelledby="crm-recent-requests-heading">
          <div className="crm-section-head">
            <h2 id="crm-recent-requests-heading">Últimos pedidos recebidos</h2>
            <Link href="/admin/crm/pedidos" prefetch={false} className="crm-link">
              Ver todos
            </Link>
          </div>
          {data.recentRequestsError ? (
            <p role="alert" className="admin-muted">Não foi possível carregar os pedidos recentes.</p>
          ) : data.recentRequests.length === 0 ? (
            <p className="admin-muted">Sem pedidos registados.</p>
          ) : (
            <ul className="crm-list">
              {data.recentRequests.map((req) => (
                <li key={req.id} className="crm-list-item">
                  <div className="crm-list-main">
                    <strong>{req.submitted_name || 'Pedido triado'}</strong>
                    <span className="admin-muted">
                      {REQUEST_KIND_LABELS[req.kind] ?? req.kind} · {ORIGIN_LABELS[req.origin] ?? req.origin}
                      {req.vehicle_label ? ` · ${req.vehicle_label}` : ''}
                    </span>
                  </div>
                  <div className="crm-list-meta">
                    <span className="crm-badge">{REQUEST_STATUS_LABELS[req.status] ?? req.status}</span>
                    <span className="admin-muted">{formatLisbonDate(req.received_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card crm-section" aria-labelledby="crm-upcoming-heading">
          <div className="crm-section-head">
            <h2 id="crm-upcoming-heading">Próximas tarefas e marcações</h2>
            <div className="crm-inline-links">
              <Link href="/admin/crm/tarefas" prefetch={false} className="crm-link">
                Tarefas
              </Link>
              <Link href="/admin/crm/agenda" prefetch={false} className="crm-link">
                Agenda
              </Link>
            </div>
          </div>

          <h3 className="crm-subheading">Tarefas abertas</h3>
          {data.upcomingTasksError ? (
            <p role="alert" className="admin-muted">Não foi possível carregar as tarefas.</p>
          ) : data.upcomingTasks.length === 0 ? (
            <p className="admin-muted">Sem tarefas abertas.</p>
          ) : (
            <ul className="crm-list">
              {data.upcomingTasks.map((task) => (
                <li key={task.id} className="crm-list-item">
                  <div className="crm-list-main">
                    <strong>{task.title}</strong>
                    <span className="admin-muted">{TASK_KIND_LABELS[task.kind] ?? task.kind}</span>
                  </div>
                  <span className="admin-muted">{formatLisbonDate(task.due_at)}</span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="crm-subheading">Test-drives confirmados futuros</h3>
          {data.upcomingConfirmedTestDrivesError ? (
            <p role="alert" className="admin-muted">Não foi possível carregar a agenda.</p>
          ) : data.upcomingConfirmedTestDrives.length === 0 ? (
            <p className="admin-muted">Sem test-drives confirmados futuros.</p>
          ) : (
            <ul className="crm-list">
              {data.upcomingConfirmedTestDrives.map((td) => (
                <li key={td.request_id} className="crm-list-item">
                  <div className="crm-list-main">
                    <span className="crm-badge">{TEST_DRIVE_STATUS_LABELS[td.status] ?? td.status}</span>
                  </div>
                  <span className="admin-muted">{formatLisbonDate(td.scheduled_at)}</span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="crm-subheading">Pedidos de marcação por confirmar</h3>
          {data.requestedTestDrivesError ? (
            <p role="alert" className="admin-muted">Não foi possível carregar os pedidos de marcação.</p>
          ) : data.requestedTestDrives.length === 0 ? (
            <p className="admin-muted">Sem pedidos de marcação pendentes.</p>
          ) : (
            <ul className="crm-list">
              {data.requestedTestDrives.map((td) => (
                <li key={td.request_id} className="crm-list-item">
                  <div className="crm-list-main">
                    <span className="crm-badge">{TEST_DRIVE_STATUS_LABELS[td.status] ?? td.status}</span>
                  </div>
                  <span className="admin-muted">{formatLisbonDate(td.preferred_from)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="admin-muted crm-footnote">
        Indicadores analíticos agregados (tempo médio de resposta a pedidos e taxa de conversão por período) serão adicionados numa etapa posterior com RPCs SQL dedicadas.
      </p>
    </section>
  );
}
