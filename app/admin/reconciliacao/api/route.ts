import { NextRequest } from 'next/server';
import { PhotoError, record } from '@/lib/photos/contracts';
import { jsonError, jsonOk, readJsonBody, requireAdminApi, verifySameOrigin } from '@/lib/photos/http';
import { processorClient } from '@/lib/photos/processor-client';
import { executeControlledCleanup, fetchReconcileReport, parseReportCursor } from '@/lib/photos/reconcile';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const db = await requireAdminApi();
    const report = await fetchReconcileReport(db, { after: parseReportCursor(request.nextUrl.searchParams.get('cursor')) });
    return jsonOk(report);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    verifySameOrigin(request);
    const db = await requireAdminApi();
    const body = await readJsonBody(request, 64 * 1024);
    if (!record(body) || body.confirm !== true) throw new PhotoError('invalid_request');
    const outcomes = await executeControlledCleanup(
      db,
      () => processorClient(AbortSignal.timeout(45_000)),
      body.items,
    );
    const report = await fetchReconcileReport(db);
    return jsonOk({ outcomes, report });
  } catch (error) {
    return jsonError(error);
  }
}
