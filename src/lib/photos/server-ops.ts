import { manifest, operation, photoErrorMessage, PhotoError, publicOperation, record, unwrap, type Manifest, type Operation, type PhotoDB, type PublicOperation } from './contracts';
import { uuid } from '../admin-ui';

export type PhotoKind = 'upload' | 'reprocess' | 'publish';

export type AdminPhotoItem = {
  id: string;
  alt: string;
  position: number;
  is_primary: boolean;
  photo_state: 'legacy' | 'ready' | 'published';
  manifest: Manifest | null;
  created_at: string;
};

export type VehiclePhotosState = {
  revision: number;
  publication: string;
  images: AdminPhotoItem[];
  operations: PublicOperation[];
};

export function requireUuid(value: unknown): string {
  if (typeof value !== 'string' || !uuid.test(value)) throw new PhotoError('invalid_request');
  return value;
}

export function requireRevision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new PhotoError('invalid_request');
  return value;
}

function parseManifestOrNull(value: unknown): Manifest | null {
  if (!value) return null;
  try { return manifest(value); }
  catch { return null; }
}

function parsePhotoState(value: string): AdminPhotoItem['photo_state'] {
  if (value === 'ready' || value === 'published') return value;
  return 'legacy';
}

export async function fetchVehiclePhotosState(db: PhotoDB, vehicleId: string): Promise<VehiclePhotosState> {
  requireUuid(vehicleId);
  const nowIso = new Date().toISOString();
  // The revision and the editable gallery must describe the same SQL snapshot.
  const vehicleRes = await db.from('vehicles')
    .select('revision,publication,vehicle_images(id,alt,position,is_primary,photo_state,manifest,created_at),photo_operations(*)')
    .eq('id', vehicleId)
    .neq('photo_operations.state', 'ready').neq('photo_operations.state', 'cancelled').gt('photo_operations.expires_at', nowIso)
    .order('position', { referencedTable: 'vehicle_images' }).order('id', { referencedTable: 'vehicle_images' })
    .order('created_at', { referencedTable: 'photo_operations' }).maybeSingle();
  const vehicle = vehicleRes.error ? unwrap(vehicleRes) : vehicleRes.data;
  if (!vehicle) throw new PhotoError('not_found');
  return {
    revision: vehicle.revision,
    publication: vehicle.publication,
    images: vehicle.vehicle_images.map((row) => ({
      id: row.id,
      alt: row.alt,
      position: row.position,
      is_primary: row.is_primary,
      photo_state: parsePhotoState(row.photo_state),
      manifest: parseManifestOrNull(row.manifest),
      created_at: row.created_at,
    })),
    operations: vehicle.photo_operations.map(publicOperation),
  };
}

export async function reservePhotoOperation(db: PhotoDB, vehicleId: string, body: unknown) {
  requireUuid(vehicleId);
  if (!record(body)) throw new PhotoError('invalid_request');
  const operationId = requireUuid(body.operationId);
  const revision = requireRevision(body.revision);
  const kind = body.kind;
  if (kind !== 'upload' && kind !== 'reprocess' && kind !== 'publish') throw new PhotoError('invalid_request');
  const imageId = body.imageId == null ? undefined : requireUuid(body.imageId);
  if ((kind === 'upload') !== (imageId === undefined)) throw new PhotoError('invalid_request');
  const op = operation(
    unwrap(await db.rpc('photo_request', {
      p_operation: operationId,
      p_vehicle: vehicleId,
      p_revision: revision,
      p_kind: kind,
      ...(imageId ? { p_image: imageId } : {}),
    })),
    operationId,
    vehicleId,
  );
  return { operation: publicOperation(op) };
}

export async function lookupOperation(db: PhotoDB, vehicleId: string, body: unknown) {
  requireUuid(vehicleId);
  if (!record(body)) throw new PhotoError('invalid_request');
  const id = requireUuid(body.operationId);
  return operation(unwrap(await db.rpc('photo_status', { p_operation: id })), id, vehicleId);
}

export async function startPhotoOperation(db: PhotoDB, vehicleId: string, body: unknown) {
  if (!record(body)) throw new PhotoError('invalid_request');
  const revision = requireRevision(body.revision);
  // Both mutation RPCs accept an operation ID only. Bind that immutable ID to
  // the URL before authorizing a side effect with this user's session.
  const op = await lookupOperation(db, vehicleId, body);
  return operation(unwrap(await db.rpc('photo_start', { p_operation: op.id, p_revision: revision })), op.id, vehicleId);
}

export async function processPhotoOperation(
  db: PhotoDB,
  vehicleId: string,
  body: unknown,
  runWorker: (op: Operation, signal: AbortSignal) => Promise<Operation>,
  signal: AbortSignal,
) {
  const started = await startPhotoOperation(db, vehicleId, body);
  if (started.state === 'processing' && Date.parse(started.lease_until ?? '') > Date.now()) {
    throw new PhotoError('busy');
  }
  const finalOp = started.state === 'ready' ? started : await runWorker(started, signal);
  const state = await fetchVehiclePhotosState(db, vehicleId);
  if (finalOp.state === 'failed') {
    const code = finalOp.failure ?? 'processing_error';
    const status = code === 'revision_conflict' ? 409 : code === 'source_missing' ? 404 : ['invalid_image', 'output_invalid'].includes(code) ? 422 : 503;
    return {
      ok: false as const,
      status,
      code,
      error: photoErrorMessage(code),
      operation: publicOperation(finalOp),
      ...state,
    };
  }
  if (finalOp.state !== 'ready') throw new PhotoError('conflict');
  return {
    ok: true as const,
    catalogChanged: finalOp.kind === 'publish',
    mutationRevision: finalOp.revision,
    operation: publicOperation(finalOp),
    ...state,
  };
}

export async function cancelPhotoOperation(db: PhotoDB, vehicleId: string, body: unknown) {
  const { id: operationId } = await lookupOperation(db, vehicleId, body);
  const op = operation(
    unwrap(await db.rpc('photo_cancel', { p_operation: operationId })),
    operationId,
    vehicleId,
  );
  return { operation: publicOperation(op) };
}

export async function saveVehicleGallery(db: PhotoDB, vehicleId: string, body: unknown) {
  requireUuid(vehicleId);
  if (!record(body) || !Array.isArray(body.items) || body.items.length > 30) throw new PhotoError('invalid_request');
  const revision = requireRevision(body.revision);
  const seen = new Set<string>();
  let primaryCount = 0;
  const items: { id: string; alt: string; is_primary: boolean }[] = [];
  for (const raw of body.items) {
    if (!record(raw) || typeof raw.alt !== 'string' || typeof raw.is_primary !== 'boolean') throw new PhotoError('invalid_request');
    const id = requireUuid(raw.id);
    if (seen.has(id)) throw new PhotoError('invalid_request');
    seen.add(id);
    const alt = raw.alt.trim();
    if (alt.length < 1 || alt.length > 240) throw new PhotoError('invalid_request');
    if (raw.is_primary) primaryCount += 1;
    items.push({ id, alt, is_primary: raw.is_primary });
  }
  if (items.length > 0 && primaryCount !== 1) throw new PhotoError('invalid_request');
  const mutationRevision = unwrap(await db.rpc('photo_edit_gallery', { p_vehicle: vehicleId, p_revision: revision, p_items: items }));
  const state = await fetchVehiclePhotosState(db, vehicleId);
  return { ...state, mutationRevision, catalogChanged: true };
}

export async function removeVehiclePhoto(db: PhotoDB, vehicleId: string, body: unknown) {
  requireUuid(vehicleId);
  if (!record(body)) throw new PhotoError('invalid_request');
  const imageId = requireUuid(body.imageId);
  const revision = requireRevision(body.revision);
  const action = body.mode;
  if (action !== 'unpublish' && action !== 'remove') throw new PhotoError('invalid_request');
  const mutationRevision = unwrap(await db.rpc('photo_remove', { p_vehicle: vehicleId, p_image: imageId, p_revision: revision, p_action: action }));
  const state = await fetchVehiclePhotosState(db, vehicleId);
  return { ...state, mutationRevision, catalogChanged: true };
}
