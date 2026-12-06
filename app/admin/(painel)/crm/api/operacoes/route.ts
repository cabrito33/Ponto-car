import type { NextRequest } from 'next/server';
import { crmAccess } from '@/lib/supabase/crm-auth';
import { jsonError, jsonOk, readJsonBody, verifySameOrigin } from '@/lib/photos/http';
import { record } from '@/lib/photos/contracts';
import { runCrmCommand, CrmCommandError } from '@/lib/crm/commands';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    verifySameOrigin(request);
    const access = await crmAccess();
    if (access?.state !== 'ready') return jsonOk({ code: 'forbidden' }, 403);
    const body = await readJsonBody(request, 8 * 1024);
    if (!record(body)) return jsonOk({ code: 'invalid' }, 400);
    return jsonOk({ data: await runCrmCommand(access.client, access.user.id, body) });
  } catch (error) {
    if (error instanceof CrmCommandError) return jsonOk({ code: error.code }, error.status);
    return jsonError(error);
  }
}
