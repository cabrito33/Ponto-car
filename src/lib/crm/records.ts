import 'server-only';
import type { CrmClient } from './queries';
import { OPEN_STAGES } from './labels';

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
  return client.from('crm_opportunities').select('id,contact_id,revision,origin,stage,vehicle_id,vehicle_label,owner_id,crm_contacts(name)')
    .eq('id', id).maybeSingle();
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
