import { NextRequest } from 'next/server';
import { crmAccess } from '@/lib/supabase/crm-auth';
import { jsonError, jsonOk, readJsonBody, verifySameOrigin } from '@/lib/photos/http';
import { PhotoError, record } from '@/lib/photos/contracts';
import { isCrmId } from '@/lib/crm/commands';
import { eligibleAssigneePage } from '@/lib/crm/records';
import {
  fetchCrmContacts,
  fetchCrmOpportunities,
  fetchCrmRequests,
  parsePage,
} from '@/lib/crm/queries';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    verifySameOrigin(request);
    const access = await crmAccess();
    if (!access || access.state !== 'ready') throw new PhotoError('forbidden');
    const body = await readJsonBody(request, 16 * 1024);
    if (!record(body)) throw new PhotoError('invalid_request');

    const scope = typeof body.scope === 'string' ? body.scope : '';
    const search = typeof body.search === 'string' ? body.search.slice(0, 120) : '';
    const page = parsePage(typeof body.page === 'number' ? String(body.page) : undefined);

    switch (scope) {
      case 'assignees': {
        const after = body.after;
        if (after != null && (typeof after !== 'string' || !isCrmId(after))) {
          throw new PhotoError('invalid_request');
        }
        return jsonOk({ data: await eligibleAssigneePage(access.client, after ?? undefined) });
      }
      case 'contacts':
        return jsonOk(await fetchCrmContacts(access.client, { page, search }));
      case 'requests':
        return jsonOk(
          await fetchCrmRequests(access.client, {
            page,
            search,
            status: typeof body.status === 'string' ? body.status : undefined,
            kind: typeof body.kind === 'string' ? body.kind : undefined,
          }),
        );
      case 'opportunities':
        return jsonOk(
          await fetchCrmOpportunities(access.client, {
            page,
            search,
            stage: typeof body.stage === 'string' ? body.stage : undefined,
            origin: typeof body.origin === 'string' ? body.origin : undefined,
            scope: typeof body.openScope === 'string' ? body.openScope : undefined,
          }),
        );
      default:
        throw new PhotoError('invalid_request');
    }
  } catch (error) {
    return jsonError(error);
  }
}
