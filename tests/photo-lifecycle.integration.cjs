// Executed by supabase.integration.cjs against the disposable CLI stack only.
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const sharp = require('sharp');

module.exports = async function photoLifecycle({ row, users, visitor, ok, sql, container, makeClient, postForm, site }) {
  const { admin: human, staff: employee, processor: technical } = users;
  const admin = human.client, staff = employee.client, worker = technical.client;
  const publisher = users.publisher.client;
  const other = makeClient();
  ok(await other.auth.signInWithPassword({ email: human.email, password: human.password }));
  const revision = async () => ok(await admin.from('vehicles').select('revision').eq('id', row.id).single()).revision;
  const call = async (client, name, args) => ok(await client.rpc('photo_' + name, args));
  const reserve = async (kind = 'upload', image = null) => call(admin, 'request', {
    p_operation: randomUUID(), p_vehicle: row.id, p_revision: await revision(), p_kind: kind, p_image: image,
  });
  const start = async op => call(admin, 'start', { p_operation: op.id, p_revision: await revision() });
  const claim = op => call(worker, 'claim', { p_operation: op.id });
  const thumb = await sharp({ create: { width: 1, height: 1, channels: 3, background: 'white' } }).webp().toBuffer();
  const variant = { sha256: createHash('sha256').update(thumb).digest('hex'), width: 1, height: 1, size: thumb.length };
  const manifest = { version: 'integration-test', gallery: variant, thumbnail: variant };
  const write = (c, b, path, upsert = false) => c.storage.from(b).upload(path, thumb, { contentType: 'image/webp', upsert, cacheControl: '0' });
  const finishArgs = op => ({ p_operation: op.id, p_generation: op.generation, p_manifest: manifest });
  const writeOutputs = async (op, executor = worker) => {
    for (const path of [op.gallery_path, op.thumbnail_path]) {
      ok(await write(executor, op.target_bucket, path));
      assert.deepEqual(Buffer.from(await ok(await executor.storage.from(op.target_bucket).download(path)).arrayBuffer()), thumb);
      assert.ok((await write(executor, op.target_bucket, path, true)).error, 'immutable output');
    }
  };

  assert.equal(ok(await worker.rpc('is_catalog_admin')), false);
  assert.deepEqual(ok(await worker.from('vehicles').select('id')), []);
  assert.ok((await worker.from('staff_profiles').select('id')).error);
  assert.ok((await worker.from('vehicles').insert({ ...row, id: randomUUID(), slug: randomUUID() })).error);
  assert.ok((await worker.from('features').insert({ name: randomUUID() })).error);
  // Keep the access token after logout and use it directly, bypassing the UI/SSR.
  const retiring = makeClient();
  const loggedIn = ok(await retiring.auth.signInWithPassword({ email: human.email, password: human.password }));
  const retiredToken = makeClient(loggedIn.session.access_token);
  const retiringOp = await call(retiring, 'request', {
    p_operation: randomUUID(), p_vehicle: row.id, p_revision: await revision(), p_kind: 'upload',
  });
  assert.equal(ok(await retiredToken.rpc('is_catalog_admin')), true);
  ok(await retiring.auth.signOut({ scope: 'local' }));
  assert.equal(ok(await retiredToken.rpc('is_catalog_admin')), false, 'logged-out JWT cannot retain administrative authority');
  assert.equal((await retiredToken.rpc('photo_start', { p_operation: retiringOp.id, p_revision: await revision() })).error?.code, '42501');
  assert.ok((await write(retiredToken, retiringOp.source_bucket, retiringOp.source_path)).error);
  assert.ok((await retiredToken.from('vehicles').insert({ ...row, id: randomUUID(), slug: randomUUID() })).error);
  await call(admin, 'cancel', { p_operation: retiringOp.id });
  const op = await reserve();
  assert.equal(op.requester, human.id);
  const replay = await call(admin, 'request', { p_operation: op.id, p_vehicle: row.id, p_revision: 0, p_kind: 'upload' });
  assert.equal(replay.image_id, op.image_id);
  for (const c of [visitor, staff, worker]) {
    assert.ok((await c.rpc('photo_request', { p_operation: randomUUID(), p_vehicle: row.id, p_revision: 1, p_kind: 'upload' })).error);
    assert.ok((await write(c, op.source_bucket, op.source_path)).error);
  }
  for (const c of [visitor, staff, admin, worker]) {
    assert.ok((await c.from('photo_operations').update({ requester: technical.id }).eq('id', op.id)).error);
    assert.ok((await c.from('vehicle_images').insert({ id: op.image_id, vehicle_id: row.id, alt: 'QA', object_path: row.id + '/' + op.image_id + '.webp' })).error);
  }

  ok(await write(admin, op.source_bucket, op.source_path));
  assert.ok((await write(admin, op.source_bucket, op.source_path, true)).error);
  assert.ok((await admin.storage.from(op.source_bucket).createSignedUploadUrl(op.source_path)).error);
  await start(op);
  assert.ok((await admin.rpc('photo_claim', { p_operation: op.id })).error);
  assert.equal((await publisher.rpc('photo_claim', { p_operation: op.id })).error?.code, '42501');
  let attempt = await claim(op);
  await writeOutputs(attempt);
  assert.ok((await write(worker, 'vehicle-published', attempt.gallery_path)).error);
  for (const c of [visitor, staff, admin]) {
    assert.ok((await write(c, attempt.target_bucket, attempt.gallery_path, true)).error);
    assert.ok((await c.rpc('photo_finish', finishArgs(attempt))).error);
  }
  for (const c of [visitor, staff, admin, worker]) {
    assert.ok((await c.storage.from(attempt.target_bucket).createSignedUrl(attempt.gallery_path, 60)).error);
  }
  sql("update public.staff_profiles set active=false where id='" + human.id + "'");
  try {
    assert.ok((await worker.rpc('photo_finish', finishArgs(attempt))).error);
    assert.ok((await worker.storage.from(op.source_bucket).download(op.source_path)).error);
  } finally { sql("update public.staff_profiles set active=true where id='" + human.id + "'"); }
  sql("update public.photo_operations set lease_until=clock_timestamp()-interval '1 second' where id='" + op.id + "'");
  assert.ok((await worker.rpc('photo_finish', finishArgs(attempt))).error);
  const previous = attempt;
  attempt = await claim(op);
  assert.equal(attempt.generation, previous.generation + 1);
  assert.ok((await worker.rpc('photo_finish', finishArgs(previous))).error);
  assert.ok((await worker.storage.from(attempt.target_bucket).download(previous.gallery_path)).error);
  await writeOutputs(attempt);
  await require('./photo-authority-locks.cjs')({ container, sql, humanId: human.id, worker, operation: attempt, manifest });
  const ready = await call(worker, 'finish', finishArgs(attempt));
  assert.equal(ready.state, 'ready');
  assert.deepEqual(await call(worker, 'finish', finishArgs(attempt)), ready);
  assert.equal((await call(admin, 'status', { p_operation: op.id })).state, 'ready');
  const audit = ok(await admin.from('vehicle_activity').select('actor,executor').eq('vehicle_id', row.id).eq('operation', 'PHOTO_INSERT'));
  assert.deepEqual(audit, [{ actor: human.id, executor: technical.id }]);
  assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')), []);
  assert.deepEqual(ok(await retiredToken.from('vehicle_images').select('id')), [], 'logged-out session cannot read draft metadata');
  assert.ok((await retiredToken.storage.from(ready.target_bucket).download(ready.gallery_path)).error, 'logged-out session cannot read draft bytes');

  const second = await reserve();
  ok(await write(admin, second.source_bucket, second.source_path));
  await start(second);
  const secondAttempt = await claim(second);
  await writeOutputs(secondAttempt);
  await call(worker, 'finish', finishArgs(secondAttempt));
  const items = [{ id: op.image_id, alt: 'Primeira', is_primary: true }, { id: second.image_id, alt: 'Segunda', is_primary: false }];
  const gallery = { p_vehicle: row.id, p_revision: await revision() };
  for (const invalid of [[items[0]], [items[0], items[0]], [items[0], { ...items[1], id: randomUUID() }]]) {
    assert.ok((await admin.rpc('photo_edit_gallery', { ...gallery, p_items: invalid })).error);
  }
  const concurrent = await Promise.all([
    admin.rpc('photo_edit_gallery', { ...gallery, p_items: [...items].reverse() }),
    other.rpc('photo_edit_gallery', { ...gallery, p_items: items.map(i => ({ ...i, is_primary: !i.is_primary })) }),
  ]);
  assert.equal(concurrent.filter(r => !r.error).length, 1);
  assert.equal(concurrent.filter(r => r.error?.code === '40001').length, 1);

  const requests = Array.from({ length: 29 }, () => ({
    p_operation: randomUUID(), p_vehicle: row.id, p_kind: 'upload', p_revision: 0,
  }));
  const rqRevision = await revision();
  const admission = await Promise.all(requests.map(args => admin.rpc('photo_request', { ...args, p_revision: rqRevision })));
  assert.equal(admission.filter(r => !r.error).length, 28, 'two images plus reservations are capped at 30');
  assert.equal(admission.filter(r => r.error?.code === '23514').length, 1);
  for (const { data } of admission.filter(r => !r.error)) await call(admin, 'cancel', { p_operation: data.id });

  const publish = await reserve('publish', op.image_id);
  let started = await start(publish);
  assert.equal((await worker.rpc('photo_claim', { p_operation: publish.id })).error?.code, '42501');
  // Inject a faulty copy at the Storage boundary while retaining the actual RPCs,
  // lease, actor, manifest and Storage reads of the publication worker.
  const fs = require('node:fs'), ts = require('typescript');
  const prior = require.extensions['.ts'];
  let runOperation;
  try {
    require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText, file);
    ({ runOperation } = require('../src/lib/photos/worker.ts'));
  } finally {
    if (prior) require.extensions['.ts'] = prior;
    else delete require.extensions['.ts'];
  }
  for (const variant of ['gallery', 'thumbnail']) {
    const faultyStorage = { from: bucket => ({
      upload: async (path, bytes, options) => {
        assert.ok((await write(worker, bucket, path)).error, 'processor cannot write publication output');
        const copy = Buffer.from(bytes);
        if (path.endsWith('/' + variant + '.webp')) copy[copy.length - 1] ^= 1;
        return publisher.storage.from(bucket).upload(path, copy, options);
      },
    }) };
    const failed = await runOperation({
      db: { rpc: publisher.rpc.bind(publisher), storage: faultyStorage },
      download: async (bucket, path) => {
        const blob = ok(await publisher.storage.from(bucket).download(path));
        return { bytes: Buffer.from(await blob.arrayBuffer()), mime: blob.type };
      },
      signal: AbortSignal.timeout(10_000),
    }, started);
    assert.equal(failed.state, 'failed');
    assert.equal(failed.failure, 'output_invalid');
    assert.deepEqual(failed.manifest, manifest);
    assert.equal((await worker.rpc('photo_finish', finishArgs(failed))).error?.code, '42501');
    for (const path of [failed.gallery_path, failed.thumbnail_path]) {
      assert.ok((await visitor.storage.from('vehicle-published').download(path)).error);
    }
    assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')), []);
    started = await start(publish);
  }
  const publishing = await call(publisher, 'claim', { p_operation: publish.id });
  assert.equal((await worker.rpc('photo_finish', finishArgs(publishing))).error?.code, '42501');
  await writeOutputs(publishing, publisher);
  assert.ok((await visitor.storage.from('vehicle-published').download(publishing.gallery_path)).error);
  assert.ok((await publisher.rpc('photo_finish', { ...finishArgs(publishing), p_manifest: { ...manifest, version: 'changed' } })).error);
  await call(publisher, 'finish', finishArgs(publishing));
  assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')), [{ id: op.image_id }]);
  for (const c of [visitor, staff, admin, worker]) {
    assert.ok((await c.storage.from('vehicle-published').createSignedUrl(publishing.gallery_path, 60)).error);
  }
  assert.deepEqual(Buffer.from(await ok(await visitor.storage.from('vehicle-published').download(publishing.gallery_path)).arrayBuffer()), thumb);
  assert.ok((await worker.storage.from('vehicle-published').download(publishing.gallery_path)).error);
  const jar = new Map();
  assert.equal(await postForm('/admin/login', { email: human.email, password: human.password }, jar), '/admin');
  const cookie = [...jar].map(([k, v]) => k + '=' + v).join('; ');
  const adminPath = site + '/admin/fotos/' + op.image_id;
  const image = await fetch(adminPath, { headers: { cookie } });
  assert.equal(image.status, 200);
  assert.match(image.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), thumb);
  assert.equal((await fetch(adminPath, { redirect: 'manual' })).status, 307);
  assert.equal((await fetch(site + '/admin/logout', { method: 'POST', headers: { cookie, origin: 'https://example.invalid' } })).status, 403);
  const publicPath = site + '/media/vehicles/' + row.id + '/' + op.image_id + '.webp';
  assert.equal((await fetch(publicPath)).status, 200);
  ok(await admin.from('vehicles').update({ publication: 'archived' }).eq('id', row.id));
  assert.equal((await fetch(publicPath)).status, 404);
  assert.deepEqual(ok(await visitor.from('features').select('id')), []);
  assert.ok((await visitor.storage.from('vehicle-published').download(publishing.gallery_path)).error);
  ok(await admin.from('vehicles').update({ publication: 'draft' }).eq('id', row.id));
  ok(await admin.from('vehicles').update({ publication: 'published' }).eq('id', row.id));
  assert.equal((await fetch(publicPath)).status, 404, 'restoring vehicle does not reauthorize image');
  assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')), []);

  // Reconciliation must leave current drafts intact even when object age passes eligibility.
  sql("update storage.objects set created_at=clock_timestamp()-interval '2 days' where bucket_id in ('vehicle-staging','vehicle-drafts','vehicle-published'); update private.photo_retired set retired_at=clock_timestamp()-interval '2 days'");
  const dry = await call(admin, 'reconcile', { p_limit: 100 });
  const pagination = require('node:fs').readFileSync(require.resolve('./photo-reconcile-pagination.sql'), 'utf8');
  assert.match(human.id, /^[a-f0-9-]{36}$/);
  const humanSession = ok(await admin.auth.getSession()).session;
  const { session_id: humanSessionId } = JSON.parse(Buffer.from(humanSession.access_token.split('.')[1], 'base64url').toString());
  sql("begin; select set_config('request.jwt.claims','" + JSON.stringify({ sub: human.id, session_id: humanSessionId, role: 'authenticated' }) + "',true);" + pagination + '; rollback;');
  assert.ok(dry.candidates.some(c => c.path === publishing.gallery_path));
  assert.ok(!dry.candidates.some(c => c.path === ready.gallery_path));
  assert.ok((await admin.rpc('photo_cleanup_request', { p_bucket: ready.target_bucket, p_path: ready.gallery_path })).error);
  const clean = await call(admin, 'cleanup_request', { p_bucket: publishing.target_bucket, p_path: publishing.gallery_path });
  assert.ok((await admin.rpc('photo_cleanup_claim', { p_claim: clean.id })).error);
  assert.equal((await publisher.rpc('photo_cleanup_claim', { p_claim: clean.id })).error?.code, '42501');
  const lease = await call(worker, 'cleanup_claim', { p_claim: clean.id });
  assert.ok((await worker.rpc('photo_cleanup_finish', { p_claim: clean.id, p_lease: lease.lease_until, p_failed: false })).error);
  ok(await worker.storage.from(lease.bucket).remove([lease.path]));
  const done = await call(worker, 'cleanup_finish', { p_claim: clean.id, p_lease: lease.lease_until, p_failed: false });
  assert.ok(done.completed_at);
  assert.equal((await call(worker, 'cleanup_claim', { p_claim: clean.id })).completed_at, done.completed_at);
  await require('./photo-http.integration.cjs')({ site, vehicle: row.id, cookie, admin, ok });
  await call(admin, 'remove', { p_action: 'remove', p_image: op.image_id, p_vehicle: row.id, p_revision: await revision() });
  assert.ok((await admin.from('vehicles').delete().eq('id', row.id)).error);
  sql("delete from public.vehicles where id='" + row.id + "'");
};
