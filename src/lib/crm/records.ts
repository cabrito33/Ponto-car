import 'server-only';
import type { CrmClient } from './queries';
import { CRM_PAGE_SIZE } from './list-settings';
import { OPEN_STAGES } from './labels';
import { PhotoError } from '@/lib/photos/contracts';

export async function eligibleAssigneePage(client: CrmClient, after?: string) {
  const pageSize = 25;
  const { data, error } = await client.rpc('crm_eligible_assignees', {
    p_after: after, p_limit: pageSize + 1,
  });
  if (error) throw new PhotoError(error.code === '42501' ? 'forbidden' : 'unavailable');
  const items = data.slice(0, pageSize);
  return { items, next: data.length > pageSize ? items[pageSize - 1].id : null };
}

export async function assignedNames(client: CrmClient, assignments: (string | null)[]) {
  const ids = [...new Set(assignments.filter((id): id is string => id !== null))];
  const pages = [];
  for (let start = 0; start < ids.length; start += 50) {
    pages.push(client.rpc('crm_eligible_assignees', { p_ids: ids.slice(start, start + 50) }));
  }
  const results = await Promise.all(pages);
  if (results.some(result => result.error)) return null;
  return Object.fromEntries(results.flatMap(result => (result.data ?? []).map(({ id, name }) => [id, name])));
}

export function assignmentLabel(id: string | null, names: Awaited<ReturnType<typeof assignedNames>>, empty: string) {
  if (id === null) return empty;
  return names === null ? 'Não foi possível verificar o responsável' : names[id] ?? 'Responsável já não elegível';
}

export async function vehicleOptions(client: CrmClient, includeArchived = false) {
  let query = client.from('vehicles').select('id,marca,modelo,ano,versao,publication');
  if (!includeArchived) query = query.neq('publication', 'archived');
  return query.order('marca').order('modelo').order('ano').order('id');
}

export async function contactRecord(client: CrmClient, id: string) {
  return client.from('crm_contacts').select('id,name,revision,crm_contact_points(kind,normalized_value),crm_opportunities(id,stage,vehicle_label,origin)')
    .eq('id', id).order('created_at', { referencedTable: 'crm_opportunities', ascending: false }).maybeSingle();
}

export async function opportunityRecord(client: CrmClient, id: string) {
  return client.from('crm_opportunities')
    .select('id,contact_id,revision,origin,stage,vehicle_id,vehicle_label,owner_id,created_at,first_contacted_at,closed_at,loss_reason,crm_contacts(name)')
    .eq('id', id).maybeSingle();
}

export async function opportunityInteractions(client: CrmClient, id: string, page: number) {
  const from = (page - 1) * CRM_PAGE_SIZE;
  const res = await client.from('crm_interactions')
    .select('id,kind,direction,outcome,body,occurred_at,created_at,actor_id', { count: 'exact' })
    .eq('opportunity_id', id)
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + CRM_PAGE_SIZE - 1);
  return { items: res.error ? [] : (res.data ?? []), total: res.error ? 0 : (res.count ?? 0), error: Boolean(res.error) };
}

export async function opportunityHasEffectiveContact(client: CrmClient, id: string) {
  const res = await client.from('crm_interactions')
    .select('id', { count: 'exact', head: true })
    .eq('opportunity_id', id)
    .eq('outcome', 'reached')
    .in('kind', ['call', 'email', 'whatsapp', 'visit'])
    .in('direction', ['inbound', 'outbound']);
  return { ok: !res.error, hasContact: (res.count ?? 0) > 0 };
}

export async function opportunityTasks(client: CrmClient, id: string) {
  const res = await client.from('crm_tasks')
    .select('id,kind,title,due_at,status,resolved_at,assignee_id,revision,created_at')
    .eq('opportunity_id', id)
    .order('due_at', { ascending: true })
    .order('id', { ascending: true });
  return { items: res.error ? [] : (res.data ?? []), error: Boolean(res.error) };
}

export async function opportunityTestDrives(client: CrmClient, id: string) {
  const res = await client.from('crm_requests')
    .select('id,status,vehicle_id,vehicle_label,vehicles(id,publication,estado),crm_test_drives(request_id,status,scheduled_at,preferred_from,preferred_until,revision)')
    .eq('opportunity_id', id)
    .eq('kind', 'test_drive')
    .eq('status', 'accepted')
    .order('received_at', { ascending: false })
    .order('id', { ascending: false });
  return { items: res.error ? [] : (res.data ?? []), error: Boolean(res.error) };
}

export async function requestRecord(client: CrmClient, id: string) {
  return client.from('crm_requests')
    .select('id,kind,origin,status,received_at,vehicle_id,vehicle_label,submitted_name,submitted_email,submitted_phone,message,opportunity_id')
    .eq('id', id).maybeSingle();
}

export async function tradeInDetails(client: CrmClient, id: string) {
  return client.from('crm_trade_ins').select('make,model,year,mileage_km').eq('request_id', id).maybeSingle();
}

export async function testDriveDetails(client: CrmClient, id: string) {
  return client.from('crm_test_drives').select('preferred_from,preferred_until').eq('request_id', id).maybeSingle();
}

export async function compatibleOpportunities(client: CrmClient, contacts: string[], vehicle: string | null) {
  let query = client.from('crm_opportunities').select('id,contact_id,stage,vehicle_label,created_at')
    .in('contact_id', contacts).in('stage', [...OPEN_STAGES]);
  if (vehicle) query = query.eq('vehicle_id', vehicle);
  return query.order('created_at', { ascending: false }).order('id');
}
