import 'server-only';
import { redirect } from 'next/navigation';
import { sessionClient } from './admin';

export type CrmMfaState = 'denied' | 'enroll' | 'challenge' | 'bind' | 'recovery' | 'ready';
const states: readonly CrmMfaState[] = ['denied', 'enroll', 'challenge', 'bind', 'recovery', 'ready'];

export async function crmAccess(writable = false) {
  if (process.env.CATALOG_MODE !== 'supabase') return null;
  try {
    const client = await sessionClient(writable);
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return null;
    const permission = await client.rpc('crm_mfa_status');
    const status = permission.data;
    if (permission.error || !status || typeof status !== 'object' || Array.isArray(status)) return null;
    const state = states.find(value => value === status.state);
    if (!state || state === 'denied') return null;
    const factorId = typeof status.factorId === 'string' ? status.factorId : null;
    return { client, user, state, factorId };
  } catch {
    return null;
  }
}

export async function requireCrm() {
  const access = await crmAccess();
  if (!access) redirect('/admin/login');
  if (access.state !== 'ready') redirect('/admin/crm/mfa');
  return access.client;
}
