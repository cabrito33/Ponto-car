import { processPhoto, PHOTO_LIMITS, type PhotoVariant } from './process';
import { manifest, operation, PhotoError, unwrap, type Operation, type PhotoDB, type Manifest } from './contracts';
import { verifyBytes, type Download } from './bytes';

type Runtime = { db: PhotoDB; download: Download; signal: AbortSignal; recover?: () => PhotoDB };

function describe({ width, height, sha256, bytes }: PhotoVariant) {
  return { width, height, sha256, size: bytes.length };
}

async function prepare(op: Operation, download: Download) {
  if (op.kind === 'publish') {
    const proof = manifest(op.manifest);
    if (!op.source_thumbnail_path) throw new PhotoError('output_invalid');
    const gallery = verifyBytes(await download(op.source_bucket, op.source_path, proof.gallery.size), proof.gallery);
    const thumbnail = verifyBytes(await download(op.source_bucket, op.source_thumbnail_path, proof.thumbnail.size), proof.thumbnail);
    return { proof, gallery, thumbnail };
  }
  const source = await download(op.source_bucket, op.source_path, PHOTO_LIMITS.bytes).catch(error => {
    if (error instanceof PhotoError && error.code === 'too_large') throw new PhotoError('invalid_image');
    throw error;
  });
  const variants = await processPhoto(source.bytes, source.mime).catch(() => { throw new PhotoError('invalid_image'); });
  const proof: Manifest = { version: 'pontocar-webp-1', gallery: describe(variants.gallery), thumbnail: describe(variants.thumbnail) };
  return { proof, gallery: variants.gallery.bytes, thumbnail: variants.thumbnail.bytes };
}

export async function runOperation({ db, download, signal, recover = () => db }: Runtime, current: Operation): Promise<Operation> {
  if (current.state === 'ready' || (current.state === 'processing' && Date.parse(current.lease_until ?? '') > Date.now())) return current;
  const args = { p_operation: current.id };
  const read = (value: Parameters<typeof operation>[0]) => operation(value, current.id, current.vehicle_id);
  const claimed = await db.rpc('photo_claim', args);
  if (claimed.error?.code === 'P0001' && claimed.error.message === 'operation not available') {
    const latest = read(unwrap(await db.rpc('photo_status', args)));
    if (latest.state === 'ready') return latest;
    if (latest.state === 'processing' && Date.parse(latest.lease_until ?? '') > Date.now()) throw new PhotoError('busy');
  }
  const op = read(unwrap(claimed));
  if (op.state === 'ready') return op;
  if (op.state !== 'processing' || !op.gallery_path || !op.thumbnail_path) throw new PhotoError('conflict');
  const attempt = { ...args, p_generation: op.generation };
  let recovery: PhotoDB | undefined;
  const recoveryDb = () => recovery ??= recover();
  const status = async () => read(unwrap(await recoveryDb().rpc('photo_status', args)));
  const fail = async (reason: string) => {
    try { return read(unwrap(await recoveryDb().rpc('photo_fail', { ...attempt, p_reason: reason }))); }
    catch { return status(); }
  };
  let proof: Manifest;
  try {
    const prepared = await prepare(op, download);
    proof = prepared.proof;
    const paths = { gallery: op.gallery_path, thumbnail: op.thumbnail_path };
    for (const name of ['gallery', 'thumbnail'] as const) {
      signal.throwIfAborted();
      const result = await db.storage.from(op.target_bucket).upload(paths[name], prepared[name], {
        upsert: false, contentType: 'image/webp', cacheControl: '0',
      });
      if (result.error) throw new PhotoError('storage_error');
    }
    for (const name of ['gallery', 'thumbnail'] as const) {
      verifyBytes(await download(op.target_bucket, paths[name], proof[name].size), proof[name]);
    }
  } catch (error) {
    if (signal.aborted) return fail('timeout');
    if (error instanceof PhotoError) {
      if (error.code === 'too_large') return fail('output_invalid');
      if (['invalid_image','source_missing','output_invalid','storage_error'].includes(error.code)) return fail(error.code);
    }
    return fail('processing_error');
  }
  // A lost reply can mean COMMIT succeeded. Only a definitive SQL revision rejection
  // permits marking the current attempt as failed; ambiguous outcomes are read back.
  try {
    const result = await db.rpc('photo_finish', { ...attempt, p_manifest: proof });
    if (result.error?.code === '40001') return fail('revision_conflict');
    return read(unwrap(result));
  } catch { return status(); }
}
