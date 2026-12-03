const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const sharp = require('sharp');
const { randomUUID, createHash } = require('node:crypto');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);
const { runOperation } = require('../src/lib/photos/worker.ts');
const { readBounded } = require('../src/lib/photos/bytes.ts');
const { startPhotoOperation, cancelPhotoOperation, processPhotoOperation, removeVehiclePhoto, saveVehicleGallery } = require('../src/lib/photos/server-ops.ts');
const { executeControlledCleanup, fetchReconcileReport } = require('../src/lib/photos/reconcile.ts');

async function fixture(options = {}) {
  const bytes = await sharp({ create: { width: 8, height: 5, channels: 3, background: 'white' } }).webp().toBuffer();
  const variant = { width: 8, height: 5, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  const manifest = { version: 'fixture', gallery: variant, thumbnail: variant };
  let row = { id: randomUUID(), vehicle_id: randomUUID(), image_id: randomUUID(), requester: randomUUID(),
    state: 'uploaded', kind: options.publish ? 'publish' : 'upload', generation: 0, revision: 1,
    source_bucket: options.publish ? 'vehicle-drafts' : 'vehicle-staging', target_bucket: options.publish ? 'vehicle-published' : 'vehicle-drafts',
    source_path: 'source', source_thumbnail_path: 'small', manifest: options.publish ? manifest : null,
    expires_at: new Date(Date.now() + 86400000).toISOString(), lease_until: null, failure: null };
  const calls = [], outputs = new Map();
  const db = {
    rpc: async (name, args) => {
      calls.push(name);
      if (name === 'photo_claim') row = { ...row, state: 'processing', generation: 1, gallery_path: 'gallery', thumbnail_path: 'thumbnail', lease_until: new Date(Date.now()+90000).toISOString() };
      if (name === 'photo_finish') {
        row = { ...row, state: 'ready', manifest: args.p_manifest };
        if (options.loseFinish) throw Error('network');
      }
      if (name === 'photo_fail') row = { ...row, state: 'failed', failure: args.p_reason };
      return { data: { ...row }, error: null };
    },
    storage: { from: () => ({ upload: async (path, data, opts) => {
      assert.deepEqual(opts, { upsert: false, contentType: 'image/webp', cacheControl: '0' });
      if (options.partial && path === 'thumbnail') return { error: { statusCode: '500' } };
      outputs.set(path, data); return { error: null };
    } }) },
  };
  const download = async (_bucket, path) => ({ bytes: options.corrupt && path === 'gallery' ? Buffer.from('corrupt') : outputs.get(path) ?? bytes,
    mime: options.invalid && path === 'source' ? 'image/jpeg' : 'image/webp' });
  return { initial: { ...row }, runtime: { db, download, signal: AbortSignal.timeout(20000) }, calls, outputs, manifest };
}

test('processing verifies persisted variants and recovers a lost finish reply through status', async () => {
  const f = await fixture({ loseFinish: true });
  const result = await runOperation(f.runtime, f.initial);
  assert.equal(result.state, 'ready');
  assert.equal(f.outputs.size, 2);
  assert.deepEqual(f.calls, ['photo_claim', 'photo_finish', 'photo_status']);
  assert.equal((await runOperation(f.runtime, result)).state, 'ready');
  assert.equal(f.calls.length, 3);
});

test('partial writes, altered bytes and false MIME never finalize', async () => {
  for (const [opts, reason] of [[{ partial: true }, 'storage_error'], [{ corrupt: true }, 'output_invalid'], [{ invalid: true }, 'invalid_image']]) {
    const f = await fixture(opts);
    assert.equal((await runOperation(f.runtime, f.initial)).failure, reason);
    assert.deepEqual(f.calls, ['photo_claim', 'photo_fail']);
  }
});

test('publishing preserves the entire source manifest', async () => {
  const f = await fixture({ publish: true });
  const result = await runOperation(f.runtime, f.initial);
  assert.deepEqual(result.manifest, f.manifest);
  assert.equal(result.state, 'ready');
});

test('timeout recovery uses an independent transport before and after an uncertain finish', async () => {
  for (const duringFinish of [false, true]) {
    const f = await fixture();
    const controller = new AbortController();
    const original = f.runtime.db.rpc;
    const recovery = { rpc: original };
    f.runtime.signal = controller.signal;
    f.runtime.recover = () => recovery;
    f.runtime.db.rpc = async (name, args) => {
      controller.signal.throwIfAborted();
      const result = await original(name, args);
      if (name === (duringFinish ? 'photo_finish' : 'photo_claim')) {
        controller.abort();
        if (duringFinish) controller.signal.throwIfAborted();
      }
      return result;
    };
    const result = await runOperation(f.runtime, f.initial);
    assert.equal(result.state, duringFinish ? 'ready' : 'failed');
    assert.equal(f.calls.includes('photo_fail'), !duringFinish);
  }
});

test('a concurrent claim reports busy or returns the completed operation without hiding permission failures', async () => {
  for (const state of ['processing', 'ready', 'forbidden']) {
    const f = await fixture();
    f.runtime.db.rpc = async name => {
      if (name === 'photo_claim') return { data: null, error: { code: state === 'forbidden' ? '42501' : 'P0001', message: 'operation not available' } };
      assert.equal(name, 'photo_status');
      return { data: { ...f.initial, state, lease_until: new Date(Date.now() + 90000).toISOString() }, error: null };
    };
    if (state === 'ready') assert.equal((await runOperation(f.runtime, f.initial)).state, 'ready');
    else await assert.rejects(runOperation(f.runtime, f.initial), { code: state === 'forbidden' ? 'forbidden' : 'busy' });
  }
});

test('streamed bytes are capped without trusting Content-Length', async () => {
  let cancelled = false;
  const stream = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(4)); }, cancel() { cancelled = true; } });
  await assert.rejects(readBounded(stream, 5));
  assert.equal(cancelled, true);
});

test('wrong vehicle or revoked human cannot change, cancel, or dispatch an operation', async () => {
  const { initial } = await fixture();
  for (const denied of [true, false]) {
    const calls = [];
    const db = { rpc: async (name) => {
      calls.push(name);
      return denied ? { data: null, error: { code: '42501' } } : { data: initial, error: null };
    } };
    const vehicle = denied ? initial.vehicle_id : randomUUID();
    const body = { operationId: initial.id, revision: 1 };
    const rejects = { code: denied ? 'forbidden' : 'not_found' };
    await assert.rejects(startPhotoOperation(db, vehicle, body), rejects);
    await assert.rejects(cancelPhotoOperation(db, vehicle, body), rejects);
    await assert.rejects(processPhotoOperation(db, vehicle, body, () => assert.fail('must not dispatch')), rejects);
    assert.deepEqual(calls, ['photo_status','photo_status','photo_status']);
  }
});

function snapshotDB(rpc, revision) {
  const result = { data: { revision, publication: 'draft', vehicle_images: [], photo_operations: [] }, error: null };
  const query = { maybeSingle: async () => result };
  for (const method of ['select','eq','neq','gt','order']) query[method] = () => query;
  return { from: () => query, rpc };
}

test('explicit unpublish and removal retain separate semantics and the exact mutation revision', async () => {
  const actions = [];
  const db = snapshotDB(async (name, args) => {
    if (name === 'photo_remove') actions.push(args.p_action);
    else assert.equal(name, 'photo_edit_gallery');
    return { data: 2, error: null };
  }, 3);
  const vehicle = randomUUID();
  const body = { action: 'remove', imageId: randomUUID(), revision: 1 };
  await assert.rejects(removeVehiclePhoto(db, vehicle, body), { code: 'invalid_request' });
  for (const mode of ['unpublish','remove']) {
    const result = await removeVehiclePhoto(db, vehicle, { ...body, mode });
    assert.equal(result.mutationRevision, 2);
    assert.equal(result.revision, 3);
  }
  const gallery = await saveVehicleGallery(db, vehicle, { revision: 1, items: [] });
  assert.equal(gallery.mutationRevision, 2);
  assert.equal(gallery.revision, 3);
  assert.deepEqual(actions, ['unpublish','remove']);
});

test('failed claim and active lease do not read or write bytes', async () => {
  const f = await fixture();
  f.runtime.db.rpc = async () => ({ error: { code: '42501' }, data: null });
  f.runtime.download = () => assert.fail('must not download');
  await assert.rejects(runOperation(f.runtime, f.initial), { code: 'forbidden' });
  const active = { ...f.initial, state: 'processing', lease_until: new Date(Date.now()+90000).toISOString() };
  assert.equal(await runOperation(f.runtime, active), active);
  assert.equal(f.outputs.size, 0);
});

test('unknown finalization with unavailable status never triggers failure or cleanup', async () => {
  const f = await fixture();
  const real = f.runtime.db.rpc;
  const calls = [];
  f.runtime.db.rpc = async (name,args) => {
    calls.push(name);
    if (['photo_finish','photo_status'].includes(name)) throw Error('network');
    return real(name,args);
  };
  await assert.rejects(runOperation(f.runtime, f.initial));
  assert.deepEqual(calls, ['photo_claim','photo_finish','photo_status']);
  assert.equal(f.outputs.size, 2);
});

test('cleanup finalizes a lost DELETE reply from database state and preserves referenced objects', async () => {
  const claimId = randomUUID(), lease = new Date(Date.now()+90000).toISOString();
  const bucket = 'vehicle-staging', path = 'expired/original';
  const db = { rpc: async (_name, args) => args.p_path === path
    ? { data: { id: claimId }, error: null } : { data: null, error: { code: 'P0001' } } };
  const finished = [];
  const worker = { db: {
    rpc: async (name, args) => {
      if (name === 'photo_cleanup_claim') return { data: { id: claimId, bucket, path, lease_until: lease }, error: null };
      finished.push(args);
      return { data: { completed_at: new Date().toISOString() }, error: null };
    },
    storage: { from: () => ({ remove: async names => { assert.deepEqual(names, [path]); throw Error('lost reply'); } }) },
  } };
  const result = await executeControlledCleanup(db, async () => worker, [{ bucket, path }, { bucket, path: 'live/original' }]);
  assert.deepEqual(result.map(r => r.status), ['completed','rejected']);
  assert.deepEqual(finished, [{ p_claim: claimId, p_lease: lease, p_failed: true }]);
});

test('diagnostic continuation preserves independent list cursors across HTTP pages', async () => {
  const ops = [randomUUID(),randomUUID(),randomUUID()].sort();
  const lists = {
    candidates: ['a','b','c'].map(path => ({ path, bucket: 'vehicle-staging', cursor: path })),
    operations: ops.map(id => ({ id, cursor: id })),
    missing: ['1','2'].map(path => ({ image_id: path, bucket: 'vehicle-drafts', path, cursor: path })),
    cleanup: [],
  };
  const db = { rpc: async (name, args) => {
    assert.equal(name, 'photo_reconcile');
    const cursors = { candidates: args.p_after, cleanup: args.p_cleanup_after, missing: args.p_missing_after, operations: args.p_operations_after };
    return { data: Object.fromEntries(Object.entries(lists).map(([key, rows]) =>
      [key, rows.filter(r => !cursors[key] || r.cursor > cursors[key]).slice(0,args.p_limit)])), error: null };
  } };
  const first = await fetchReconcileReport(db, { limit: 2, maxPages: 1 });
  assert.deepEqual(first.next, { candidates:'b', operations:ops[1], missing:'2', cleanup:null });
  const next = await fetchReconcileReport(db, { limit: 2, after: first.next });
  assert.equal(next.next, null);
  assert.deepEqual(next.operations.map(o => o.id), [ops[2]]);
  assert.deepEqual(next.candidates.map(c => c.path), ['c']);
  assert.deepEqual(next.missing, []);
});

test('cleanup distinguishes infrastructure failures from ineligible objects', async () => {
  for (const throws of [false, true]) {
    const db = { rpc: async () => {
      if (throws) throw Error('network unavailable');
      return { data: null, error: { code: '503', message: 'unavailable' } };
    } };
    const outcomes = await executeControlledCleanup(db, () => assert.fail('must not delete'), [{ bucket: 'vehicle-staging', path: 'expired/original' }]);
    assert.equal(outcomes[0].status, 'failed');
  }
});

test('cleanup HTTP response preserves confirmed outcomes when the following dry-run fails', async () => {
  const Module = require('node:module');
  const load = Module._load;
  let executions = 0;
  const outcomes = [{ bucket: 'vehicle-staging', path: 'expired/original', status: 'completed' }];
  const mocks = {
    '@/lib/photos/contracts': require('../src/lib/photos/contracts.ts'),
    '@/lib/photos/http': {
      verifySameOrigin: () => {}, requireAdminApi: async () => ({}),
      readJsonBody: async () => ({ confirm: true, items: outcomes }),
      jsonOk: value => Response.json(value), jsonError: () => Response.json({}, { status: 500 }),
    },
    '@/lib/photos/processor-client': { processorClient: () => assert.fail('mock cleanup must not start worker') },
    '@/lib/photos/reconcile': {
      executeControlledCleanup: async () => { executions++; return outcomes; },
      fetchReconcileReport: async () => { throw Error('diagnostic unavailable'); },
    },
  };
  let POST;
  try {
    Module._load = function (name, ...args) { return mocks[name] ?? load.call(this, name, ...args); };
    ({ POST } = require('../app/admin/reconciliacao/api/route.ts'));
  } finally { Module._load = load; }
  const response = await POST(new Request('http://localhost/admin/reconciliacao/api', { method: 'POST' }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.outcomes, outcomes);
  assert.equal(body.report, null);
  assert.match(body.reportError, /diagnóstico/);
  assert.equal(executions, 1);
});

test('HTTP mutations require same-origin JSON and reject oversized bodies before processing', async () => {
  // The marker is resolved to the React server export by Next in production.
  const marker = require.resolve('server-only');
  require.cache[marker] = { id: marker, filename: marker, loaded: true, exports: {} };
  const { verifySameOrigin, readJsonBody } = require('../src/lib/photos/http.ts');
  const { NextRequest } = require('next/server');
  const origin = 'http://localhost:3000';
  const req = (body, extra = {}) => new NextRequest(origin + '/admin/viaturas', {
    method:'POST', headers:{ 'content-type':'application/json; charset=utf-8', host:'localhost:3000', origin, ...extra }, body,
  });
  assert.doesNotThrow(() => verifySameOrigin(req('{}')));
  for (const other of ['', 'null', 'https://other.invalid']) {
    assert.throws(() => verifySameOrigin(req('{}', { origin:other })), { code:'forbidden' });
  }
  assert.deepEqual(await readJsonBody(req('{"ok":true}')), { ok:true });
  await assert.rejects(readJsonBody(req('{}',{ 'content-type':'text/plain; application/json' })), { code:'unsupported' });
  await assert.rejects(readJsonBody(req('abc')), { code:'invalid_request' });
  await assert.rejects(readJsonBody(req('123456'), 5), { code:'too_large' });
});
