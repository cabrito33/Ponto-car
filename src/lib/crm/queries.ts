import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/database.types';
import {
  OPEN_STAGES,
  ORIGINS,
  REQUEST_KINDS,
  REQUEST_STATUSES,
  STAGE_ORDER,
  TASK_STATUSES,
  TEST_DRIVE_STATUSES,
} from './labels';
import { CRM_MAX_PAGE, CRM_PAGE_SIZE } from './list-settings';
export { CRM_MAX_PAGE, CRM_PAGE_SIZE } from './list-settings';

export type CrmClient = SupabaseClient<Database>;

export function parsePage(raw: string | string[] | undefined): number {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return 1;
  const parsed = Number(raw);
  return Math.min(parsed, CRM_MAX_PAGE);
}

export function allowValue<T extends readonly string[]>(raw: unknown, allowed: T): T[number] | undefined {
  if (typeof raw !== 'string') return undefined;
  return (allowed as readonly string[]).includes(raw) ? (raw as T[number]) : undefined;
}

function regexLiteral(term: string): string {
  // Use a literal regex substring. Unlike ILIKE, PostgREST imatch does not
  // treat asterisks as aliases for the percent wildcard.
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termValue(value?: string) {
  return (value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
}

// Quote a literal regex again when inserted into PostgREST's logic grammar.
const logicPattern = (term: string) => JSON.stringify(regexLiteral(term));

export type DashboardData = {
  error: boolean;
  counts: {
    pendingRequests: number | null;
    openOpportunities: number | null;
    overdueTasks: number | null;
    upcomingTestDrives: number | null;
  };
  pipeline: Record<string, number | null>;
  recentRequests: Array<{
    id: string;
    kind: string;
    origin: string;
    received_at: string;
    status: string;
    vehicle_label: string | null;
    submitted_name: string | null;
  }>;
  recentRequestsError: boolean;
  upcomingTasks: Array<{
    id: string;
    kind: string;
    title: string;
    due_at: string;
    status: string;
  }>;
  upcomingTasksError: boolean;
  upcomingConfirmedTestDrives: Array<{
    request_id: string;
    status: string;
    scheduled_at: string | null;
    preferred_from: string | null;
  }>;
  requestedTestDrives: Array<{
    request_id: string;
    status: string;
    scheduled_at: string | null;
    preferred_from: string | null;
  }>;
  upcomingConfirmedTestDrivesError: boolean;
  requestedTestDrivesError: boolean;
};

export async function fetchCrmDashboard(client: CrmClient): Promise<DashboardData> {
  const nowIso = new Date().toISOString();

  const [
    pendingRes,
    overdueTasksRes,
    pipelineResList,
    recentReqRes,
    tasksRes,
    confirmedTdRes,
    requestedTdRes,
  ] = await Promise.all([
    client.from('crm_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    client.from('crm_tasks').select('id', { count: 'exact', head: true }).eq('status', 'open').lt('due_at', nowIso),
    Promise.all(
      STAGE_ORDER.map(async (stage) => {
        const res = await client.from('crm_opportunities').select('id', { count: 'exact', head: true }).eq('stage', stage);
        return { stage, count: res.error ? null : (res.count ?? 0), error: Boolean(res.error) };
      }),
    ),
    client
      .from('crm_requests')
      .select('id,kind,origin,received_at,status,vehicle_label,submitted_name')
      .order('received_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(5),
    client
      .from('crm_tasks')
      .select('id,kind,title,due_at,status')
      .eq('status', 'open')
      .order('due_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(5),
    client
      .from('crm_test_drives')
      .select('request_id,status,scheduled_at,preferred_from', { count: 'exact' })
      .eq('status', 'confirmed')
      .gte('scheduled_at', nowIso)
      .order('scheduled_at', { ascending: true })
      .order('request_id', { ascending: true })
      .limit(5),
    client
      .from('crm_test_drives')
      .select('request_id,status,scheduled_at,preferred_from')
      .eq('status', 'requested')
      .order('preferred_from', { ascending: true, nullsFirst: false })
      .order('request_id', { ascending: true })
      .limit(5),
  ]);

  const pipelineError = pipelineResList.some((p) => p.error);
  const openStages = pipelineResList.filter(({ stage }) => OPEN_STAGES.some(value => value === stage));
  const anyError = Boolean(
    pendingRes.error ||
    overdueTasksRes.error ||
    pipelineError ||
    recentReqRes.error ||
    tasksRes.error ||
    confirmedTdRes.error ||
    requestedTdRes.error,
  );

  return {
    error: anyError,
    counts: {
      pendingRequests: pendingRes.error ? null : (pendingRes.count ?? 0),
      openOpportunities: openStages.some(({ error }) => error) ? null
        : openStages.reduce((sum, { count }) => sum + (count ?? 0), 0),
      overdueTasks: overdueTasksRes.error ? null : (overdueTasksRes.count ?? 0),
      upcomingTestDrives: confirmedTdRes.error ? null : (confirmedTdRes.count ?? 0),
    },
    pipeline: Object.fromEntries(pipelineResList.map((p) => [p.stage, p.count])),
    recentRequests: recentReqRes.error ? [] : (recentReqRes.data ?? []),
    recentRequestsError: Boolean(recentReqRes.error),
    upcomingTasks: tasksRes.error ? [] : (tasksRes.data ?? []),
    upcomingTasksError: Boolean(tasksRes.error),
    upcomingConfirmedTestDrives: confirmedTdRes.error ? [] : (confirmedTdRes.data ?? []),
    requestedTestDrives: requestedTdRes.error ? [] : (requestedTdRes.data ?? []),
    upcomingConfirmedTestDrivesError: Boolean(confirmedTdRes.error),
    requestedTestDrivesError: Boolean(requestedTdRes.error),
  };
}

export async function fetchCrmRequests(
  client: CrmClient,
  opts: { status?: string; kind?: string; page: number; search?: string },
) {
  const status = allowValue(opts.status, REQUEST_STATUSES);
  const kind = allowValue(opts.kind, REQUEST_KINDS);
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const term = termValue(opts.search);
  let query = client.from('crm_requests')
    .select('id,kind,origin,entry_point,received_at,status,vehicle_label,submitted_name', { count: 'exact' });
  if (status) query = query.eq('status', status);
  if (kind) query = query.eq('kind', kind);
  if (term) {
    const pattern = logicPattern(term);
    query = query.or(`submitted_name.imatch.${pattern},vehicle_label.imatch.${pattern}`);
  }
  const res = await query.order('received_at', { ascending: false }).order('id', { ascending: false })
    .range(from, from + CRM_PAGE_SIZE - 1);
  return { items: res.error ? [] : (res.data ?? []), total: res.error ? 0 : (res.count ?? 0), error: Boolean(res.error) };
}

export async function fetchCrmContacts(client: CrmClient, opts: { page: number; search?: string }) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const term = termValue(opts.search);
  let query = client.from('crm_contacts')
    .select('id,name,created_at,updated_at,crm_contact_points(id,kind,normalized_value),search_points:crm_contact_points()', { count: 'exact' });
  if (term) {
    query = query.or(`name.imatch.${logicPattern(term)},search_points.not.is.null`);
    const phone = /^[+\d\s().-]+$/.test(term) ? term.replace(/[\s().-]/g, '') : '';
    if (phone && /\d/.test(phone) && phone !== term) {
      query = query.or(
        `normalized_value.imatch.${logicPattern(term)},and(kind.eq.phone,normalized_value.imatch.${logicPattern(phone.replace(/^00/, '+'))})`,
        { referencedTable: 'search_points' },
      );
    } else {
      query = query.filter('search_points.normalized_value', 'imatch', regexLiteral(term));
    }
  }
  const res = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(from, from + CRM_PAGE_SIZE - 1);
  return { items: res.error ? [] : (res.data ?? []), total: res.error ? 0 : (res.count ?? 0), error: Boolean(res.error) };
}

export async function fetchCrmOpportunities(
  client: CrmClient,
  opts: { stage?: string; origin?: string; scope?: string; page: number; search?: string },
) {
  const stage = allowValue(opts.stage, STAGE_ORDER);
  const origin = allowValue(opts.origin, ORIGINS);
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const term = termValue(opts.search);
  let query = client.from('crm_opportunities')
    .select('id,stage,origin,vehicle_label,created_at,updated_at,crm_contacts(name),search_contact:crm_contacts()', { count: 'exact' });
  if (stage) query = query.eq('stage', stage);
  if (opts.scope === 'open') query = query.in('stage', [...OPEN_STAGES]);
  if (origin) query = query.eq('origin', origin);
  if (term) {
    query = query.filter('search_contact.name', 'imatch', regexLiteral(term))
      .or(`vehicle_label.imatch.${logicPattern(term)},search_contact.not.is.null`);
  }
  const res = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(from, from + CRM_PAGE_SIZE - 1);
  return { items: res.error ? [] : (res.data ?? []), total: res.error ? 0 : (res.count ?? 0), error: Boolean(res.error) };
}

export async function fetchCrmTasks(
  client: CrmClient,
  opts: { status?: string; overdue?: boolean; page: number },
) {
  const status = allowValue(opts.status, TASK_STATUSES);
  const page = Math.min(Math.max(1, opts.page), CRM_MAX_PAGE);
  const from = (page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;

  let query = client
    .from('crm_tasks')
    .select('id,kind,title,due_at,status,resolved_at,opportunity_id,assignee_id,revision,crm_opportunities(id,stage,vehicle_label,closed_at,crm_contacts(id,name))', { count: 'exact' })
    .order('due_at', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to);

  if (status) query = query.eq('status', status);
  if (opts.overdue) {
    query = query.eq('status', 'open').lt('due_at', new Date().toISOString());
  }

  const res = await query;
  return {
    items: res.error ? [] : (res.data ?? []),
    total: res.error ? 0 : (res.count ?? 0),
    error: Boolean(res.error),
  };
}

export async function fetchCrmAgenda(
  client: CrmClient,
  opts: { status?: string; upcoming?: boolean; page: number },
) {
  const status = allowValue(opts.status, TEST_DRIVE_STATUSES);
  const page = Math.min(Math.max(1, opts.page), CRM_MAX_PAGE);
  const from = (page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;

  let query = client
    .from('crm_test_drives')
    .select('request_id,status,scheduled_at,preferred_from,preferred_until,revision,crm_requests(id,status,submitted_name,vehicle_id,vehicle_label,opportunity_id,vehicles(id,publication,estado),crm_opportunities(id,stage,vehicle_id,vehicle_label,closed_at,crm_contacts(id,name)))', { count: 'exact' })
    .order('scheduled_at', { ascending: true, nullsFirst: false })
    .order('preferred_from', { ascending: true, nullsFirst: false })
    .order('request_id', { ascending: true })
    .range(from, to);

  if (status) query = query.eq('status', status);
  if (opts.upcoming) {
    query = query.gte('scheduled_at', new Date().toISOString());
  }

  const res = await query;
  return {
    items: res.error ? [] : (res.data ?? []),
    total: res.error ? 0 : (res.count ?? 0),
    error: Boolean(res.error),
  };
}
