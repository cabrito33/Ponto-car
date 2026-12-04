import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/database.types';
import { OPEN_STAGES, STAGE_ORDER } from './labels';

export type CrmClient = SupabaseClient<Database>;
export const CRM_PAGE_SIZE = 25;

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
  upcomingTasks: Array<{
    id: string;
    kind: string;
    title: string;
    due_at: string;
    status: string;
  }>;
  upcomingTestDrives: Array<{
    request_id: string;
    status: string;
    scheduled_at: string | null;
    preferred_from: string | null;
  }>;
};

export async function fetchCrmDashboard(client: CrmClient): Promise<DashboardData> {
  const nowIso = new Date().toISOString();

  const [
    pendingRes,
    openOppRes,
    overdueTasksRes,
    upcomingTdRes,
    pipelineResList,
    recentReqRes,
    tasksRes,
    tdListRes,
  ] = await Promise.all([
    client.from('crm_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    client.from('crm_opportunities').select('id', { count: 'exact', head: true }).in('stage', [...OPEN_STAGES]),
    client.from('crm_tasks').select('id', { count: 'exact', head: true }).eq('status', 'open').lt('due_at', nowIso),
    client.from('crm_test_drives').select('request_id', { count: 'exact', head: true }).eq('status', 'confirmed').gte('scheduled_at', nowIso),
    Promise.all(
      STAGE_ORDER.map(async (stage) => {
        const res = await client.from('crm_opportunities').select('id', { count: 'exact', head: true }).eq('stage', stage);
        return [stage, res.error ? null : (res.count ?? 0)] as const;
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
      .select('request_id,status,scheduled_at,preferred_from')
      .in('status', ['requested', 'confirmed'])
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .order('preferred_from', { ascending: true, nullsFirst: false })
      .order('request_id', { ascending: true })
      .limit(5),
  ]);

  const anyError = Boolean(
    pendingRes.error ||
    openOppRes.error ||
    overdueTasksRes.error ||
    upcomingTdRes.error ||
    recentReqRes.error ||
    tasksRes.error ||
    tdListRes.error,
  );

  return {
    error: anyError,
    counts: {
      pendingRequests: pendingRes.error ? null : (pendingRes.count ?? 0),
      openOpportunities: openOppRes.error ? null : (openOppRes.count ?? 0),
      overdueTasks: overdueTasksRes.error ? null : (overdueTasksRes.count ?? 0),
      upcomingTestDrives: upcomingTdRes.error ? null : (upcomingTdRes.count ?? 0),
    },
    pipeline: Object.fromEntries(pipelineResList),
    recentRequests: recentReqRes.data ?? [],
    upcomingTasks: tasksRes.data ?? [],
    upcomingTestDrives: tdListRes.data ?? [],
  };
}

export function parsePage(raw: string | string[] | undefined): number {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(val ?? '1', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export async function fetchCrmRequests(
  client: CrmClient,
  opts: { status?: string; kind?: string; page: number; search?: string },
) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;
  let query = client
    .from('crm_requests')
    .select('id,kind,origin,entry_point,received_at,status,vehicle_label,submitted_name', { count: 'exact' })
    .order('received_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (opts.status && opts.status !== 'all') query = query.eq('status', opts.status);
  if (opts.kind && opts.kind !== 'all') query = query.eq('kind', opts.kind);
  if (opts.search) {
    const term = opts.search.trim();
    if (term) query = query.or(`submitted_name.ilike.%${term}%,vehicle_label.ilike.%${term}%`);
  }

  const res = await query;
  return {
    items: res.data ?? [],
    total: res.count ?? 0,
    error: Boolean(res.error),
  };
}

export async function fetchCrmContacts(
  client: CrmClient,
  opts: { page: number; search?: string },
) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;
  let query = client
    .from('crm_contacts')
    .select('id,name,created_at,updated_at,crm_contact_points(id,kind,normalized_value)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (opts.search) {
    const term = opts.search.trim();
    if (term) query = query.ilike('name', `%${term}%`);
  }

  const res = await query;
  return {
    items: res.data ?? [],
    total: res.count ?? 0,
    error: Boolean(res.error),
  };
}

export async function fetchCrmOpportunities(
  client: CrmClient,
  opts: { stage?: string; origin?: string; page: number; search?: string },
) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;
  let query = client
    .from('crm_opportunities')
    .select('id,stage,origin,vehicle_label,created_at,updated_at,crm_contacts(name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (opts.stage && opts.stage !== 'all') query = query.eq('stage', opts.stage);
  if (opts.origin && opts.origin !== 'all') query = query.eq('origin', opts.origin);
  if (opts.search) {
    const term = opts.search.trim();
    if (term) query = query.ilike('vehicle_label', `%${term}%`);
  }

  const res = await query;
  return {
    items: res.data ?? [],
    total: res.count ?? 0,
    error: Boolean(res.error),
  };
}

export async function fetchCrmTasks(
  client: CrmClient,
  opts: { status?: string; overdue?: boolean; page: number },
) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;
  let query = client
    .from('crm_tasks')
    .select('id,kind,title,due_at,status,resolved_at,opportunity_id', { count: 'exact' })
    .order('due_at', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to);

  if (opts.status && opts.status !== 'all') query = query.eq('status', opts.status);
  if (opts.overdue) {
    query = query.eq('status', 'open').lt('due_at', new Date().toISOString());
  }

  const res = await query;
  return {
    items: res.data ?? [],
    total: res.count ?? 0,
    error: Boolean(res.error),
  };
}

export async function fetchCrmAgenda(
  client: CrmClient,
  opts: { status?: string; page: number },
) {
  const from = (opts.page - 1) * CRM_PAGE_SIZE;
  const to = from + CRM_PAGE_SIZE - 1;
  let query = client
    .from('crm_test_drives')
    .select('request_id,status,scheduled_at,preferred_from,preferred_until', { count: 'exact' })
    .order('scheduled_at', { ascending: true, nullsFirst: false })
    .order('preferred_from', { ascending: true, nullsFirst: false })
    .order('request_id', { ascending: true })
    .range(from, to);

  if (opts.status && opts.status !== 'all') query = query.eq('status', opts.status);

  const res = await query;
  return {
    items: res.data ?? [],
    total: res.count ?? 0,
    error: Boolean(res.error),
  };
}
