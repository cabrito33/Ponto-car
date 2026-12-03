import { NextRequest } from 'next/server';
import { PhotoError, publicOperation, record } from '@/lib/photos/contracts';
import { jsonError, jsonOk, readJsonBody, requireAdminApi, revalidateCatalog, verifySameOrigin } from '@/lib/photos/http';
import { processorClient } from '@/lib/photos/processor-client';
import { cancelPhotoOperation, lookupOperation, processPhotoOperation, removeVehiclePhoto, reservePhotoOperation, saveVehicleGallery, startPhotoOperation } from '@/lib/photos/server-ops';
import { runOperation } from '@/lib/photos/worker';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    verifySameOrigin(request);
    const db = await requireAdminApi();
    const body = await readJsonBody(request);
    if (!record(body)) throw new PhotoError('invalid_request');
    const { id } = await params;

    switch (body.action) {
      case 'reserve':
        return jsonOk(await reservePhotoOperation(db, id, body));

      case 'start':
        return jsonOk({ operation: publicOperation(await startPhotoOperation(db, id, body)) });

      case 'status':
        return jsonOk({ operation: publicOperation(await lookupOperation(db, id, body)) });

      case 'process': {
        const signal = AbortSignal.timeout(45_000);
        const result = await processPhotoOperation(
          db,
          id,
          body,
          async (op, abortSignal) => runOperation(await processorClient(abortSignal, op.kind === 'publish'), op),
          signal,
        );
        if (!result.ok) {
          return jsonOk(result, result.status);
        }
        if (result.catalogChanged) revalidateCatalog();
        return jsonOk(result);
      }

      case 'cancel':
        return jsonOk(await cancelPhotoOperation(db, id, body));

      case 'edit_gallery': {
        const result = await saveVehicleGallery(db, id, body);
        revalidateCatalog();
        return jsonOk(result);
      }

      case 'remove': {
        const result = await removeVehiclePhoto(db, id, body);
        revalidateCatalog();
        return jsonOk(result);
      }

      default:
        throw new PhotoError('invalid_request');
    }
  } catch (error) {
    return jsonError(error);
  }
}
