import { photoErrorMessage, PhotoError, record, unwrap, type PhotoDB } from './contracts';
import { uuid } from '../admin-ui';

export type ReconcileCandidate = {
  bucket: string;
  path: string;
  claim_id: string | null;
  failure: string | null;
  cursor: string;
};

export type ReconcileCleanup = {
  id: string;
  bucket: string;
  path: string;
  requester: string;
  lease_until: string | null;
  failure: string | null;
  cursor: string;
};

export type ReconcileOperation = {
  id: string;
  vehicle_id: string;
  image_id: string;
  kind: string;
  state: string;
  generation: number;
  expires_at: string;
  lease_until: string | null;
  failure: string | null;
  cursor: string;
};

export type ReconcileMissing = {
  image_id: string;
  bucket: string;
  path: string;
  cursor: string;
};

export type ReconcileReport = {
  candidates: ReconcileCandidate[];
  cleanup: ReconcileCleanup[];
  operations: ReconcileOperation[];
  missing: ReconcileMissing[];
  truncated: boolean;
  next: ReportCursor | null;
};

type ReportCursor = Record<'candidates' | 'cleanup' | 'operations' | 'missing', string | null>;

export function parseReportCursor(encoded: string | null): ReportCursor | undefined {
  if (encoded === null) return undefined;
  if (encoded.length > 4096) throw new PhotoError('invalid_request');
  let value: unknown;
  try { value = JSON.parse(encoded); } catch { throw new PhotoError('invalid_request'); }
  if (!record(value)) throw new PhotoError('invalid_request');
  for (const key of ['candidates','cleanup','operations','missing']) {
    const cursor = value[key];
    if (cursor === null) continue;
    if (typeof cursor !== 'string' || !cursor.length || cursor.length > 1024 ||
        (key === 'operations' && !uuid.test(cursor))) throw new PhotoError('invalid_request');
  }
  return value as ReportCursor;
}

export type CleanupItemInput = { bucket: string; path: string };

export type CleanupOutcome = {
  bucket: string;
  path: string;
  claimId?: string;
  status: 'completed' | 'failed' | 'rejected';
  completedAt?: string;
  error?: string;
};

const VALID_BUCKETS = new Set(['vehicle-staging', 'vehicle-drafts', 'vehicle-published']);

function isSafeStoragePath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length < 1 || path.length > 512) return false;
  const parts = path.split('/');
  return parts.every((part) => /^[a-zA-Z0-9._-]+$/.test(part) && part !== '.' && part !== '..');
}

export async function fetchReconcileReport(
  db: PhotoDB,
  options: { limit?: number; maxPages?: number; after?: ReportCursor } = {},
): Promise<ReconcileReport> {
  const limit = Math.min(200, Math.max(1, Math.floor(options.limit ?? 200)));
  const maxPages = Math.min(10, Math.max(1, Math.floor(options.maxPages ?? 2)));

  const candidates = new Map<string, ReconcileCandidate>();
  const cleanup = new Map<string, ReconcileCleanup>();
  const operations = new Map<string, ReconcileOperation>();
  const missing = new Map<string, ReconcileMissing>();

  let after = options.after?.candidates ?? '';
  let cleanupAfter = options.after?.cleanup ?? '';
  let missingAfter = options.after?.missing ?? '';
  let operationsAfter = options.after?.operations ?? undefined;

  let doneCandidates = options.after?.candidates === null;
  let doneCleanup = options.after?.cleanup === null;
  let doneOperations = options.after?.operations === null;
  let doneMissing = options.after?.missing === null;
  let truncated = false;

  for (let page = 0; page < maxPages; page++) {
    const raw = unwrap(await db.rpc('photo_reconcile', {
      p_limit: limit,
      p_after: after,
      p_cleanup_after: cleanupAfter,
      p_missing_after: missingAfter,
      ...(operationsAfter ? { p_operations_after: operationsAfter } : {}),
    }));
    if (!record(raw)) throw new PhotoError('unavailable');

    if (![raw.candidates,raw.cleanup,raw.operations,raw.missing].every(Array.isArray)) throw new PhotoError('unavailable');
    const cPage = raw.candidates as ReconcileCandidate[];
    const lPage = raw.cleanup as ReconcileCleanup[];
    const oPage = raw.operations as ReconcileOperation[];
    const mPage = raw.missing as ReconcileMissing[];

    if (!doneCandidates) {
      for (const c of cPage) candidates.set(`${c.bucket}\0${c.path}`, c);
      if (cPage.length < limit) doneCandidates = true;
      else after = cPage[cPage.length - 1].cursor;
    }
    if (!doneCleanup) {
      for (const l of lPage) cleanup.set(`${l.bucket}\0${l.path}`, l);
      if (lPage.length < limit) doneCleanup = true;
      else cleanupAfter = lPage[lPage.length - 1].cursor;
    }
    if (!doneOperations) {
      for (const o of oPage) operations.set(o.id, o);
      if (oPage.length < limit) doneOperations = true;
      else operationsAfter = oPage[oPage.length - 1].cursor;
    }
    if (!doneMissing) {
      for (const m of mPage) missing.set(`${m.image_id}\0${m.bucket}\0${m.path}`, m);
      if (mPage.length < limit) doneMissing = true;
      else missingAfter = mPage[mPage.length - 1].cursor;
    }

    if (doneCandidates && doneCleanup && doneOperations && doneMissing) break;
    if (page === maxPages - 1) truncated = true;
  }

  return {
    candidates: [...candidates.values()],
    cleanup: [...cleanup.values()],
    operations: [...operations.values()],
    missing: [...missing.values()],
    truncated,
    next: truncated ? {
      candidates: doneCandidates ? null : after,
      cleanup: doneCleanup ? null : cleanupAfter,
      missing: doneMissing ? null : missingAfter,
      operations: doneOperations ? null : operationsAfter ?? null,
    } : null,
  };
}

export async function executeControlledCleanup(
  db: PhotoDB,
  getWorker: () => Promise<{ db: PhotoDB }>,
  rawItems: unknown,
): Promise<CleanupOutcome[]> {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    throw new PhotoError('invalid_request');
  }
  const unique = new Map<string, CleanupItemInput>();
  for (const item of rawItems) {
    if (!record(item) || typeof item.bucket !== 'string' || !VALID_BUCKETS.has(item.bucket) || !isSafeStoragePath(item.path)) {
      throw new PhotoError('invalid_request');
    }
    unique.set(`${item.bucket}\0${item.path}`, { bucket: item.bucket, path: item.path });
  }

  const outcomes: CleanupOutcome[] = [];
  let worker: { db: PhotoDB } | undefined;
  const deadline = Date.now() + 40_000;

  for (const { bucket, path } of unique.values()) {
    if (Date.now() >= deadline) {
      outcomes.push({ bucket, path, status: 'failed', error: photoErrorMessage('timeout') });
      continue;
    }
    const requested = await db.rpc('photo_cleanup_request', { p_bucket: bucket, p_path: path })
      .then(result => result, () => ({ data: null, error: { code: 'transport', message: '' } }));
    if (requested.error || !record(requested.data)) {
      let msg = 'O objeto mantém referências ativas, está no período de segurança de 24 horas ou já tem limpeza em curso.';
      if (!requested.error || !['P0001', '55P03', '55000'].includes(requested.error.code)) {
        outcomes.push({ bucket, path, status: 'failed', error: photoErrorMessage(requested.error?.code === '42501' ? 'forbidden' : 'unavailable') });
        continue;
      }
      if (requested.error?.message === 'cleanup busy') msg = 'Já existe uma limpeza ativa para este objeto.';
      outcomes.push({ bucket, path, status: 'rejected', error: msg });
      continue;
    }
    const claimId = requested.data.id;
    if (typeof claimId !== 'string' || !uuid.test(claimId)) {
      outcomes.push({ bucket, path, status: 'failed', error: photoErrorMessage('unavailable') });
      continue;
    }

    try {
      worker ??= await getWorker();
      const claimRes = await worker.db.rpc('photo_cleanup_claim', { p_claim: claimId });
      const claimed = unwrap(claimRes);
      if (!record(claimed) || claimed.id !== claimId || claimed.bucket !== bucket || claimed.path !== path) {
        outcomes.push({ bucket, path, claimId, status: 'failed', error: photoErrorMessage('unavailable') });
        continue;
      }
      if (typeof claimed.completed_at === 'string') {
        outcomes.push({ bucket, path, claimId, status: 'completed', completedAt: claimed.completed_at });
        continue;
      }
      if (typeof claimed.lease_until !== 'string') {
        outcomes.push({ bucket, path, claimId, status: 'failed', error: photoErrorMessage('conflict') });
        continue;
      }

      let removalFailed = false;
      try {
        const rm = await worker.db.storage.from(bucket).remove([path]);
        removalFailed = Boolean(rm.error);
      } catch {
        // The DELETE may already have committed. Finish checks Storage's actual state.
        removalFailed = true;
      }
      const finRes = await worker.db.rpc('photo_cleanup_finish', {
        p_claim: claimId,
        p_lease: claimed.lease_until,
        p_failed: removalFailed,
      });
      if (finRes.error || !record(finRes.data)) {
        outcomes.push({ bucket, path, claimId, status: 'failed', error: photoErrorMessage('storage_error') });
        continue;
      }
      if (typeof finRes.data.completed_at === 'string') {
        outcomes.push({ bucket, path, claimId, status: 'completed', completedAt: finRes.data.completed_at });
      } else {
        outcomes.push({ bucket, path, claimId, status: 'failed', error: 'O armazenamento ainda contém o objeto. Pode tentar novamente.' });
      }
    } catch (error) {
      const msg = error instanceof PhotoError ? error.message : photoErrorMessage('unavailable');
      outcomes.push({ bucket, path, claimId, status: 'failed', error: msg });
    }
  }

  return outcomes;
}
