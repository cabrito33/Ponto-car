// Called only by the disposable CLI integration stack, using the existing SSR cookie.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

module.exports = async function photoHttp({ site, vehicle, cookie, admin, ok }) {
  const api = site + '/admin/viaturas/' + vehicle + '/fotos';
  const headers = { origin: site, cookie, 'content-type': 'application/json' };
  const post = (body, options = {}) => fetch(api + '/operacoes', {
    method: 'POST', headers: { ...headers, ...options }, body: JSON.stringify(body),
  });
  const success = async (response, label) => {
    assert.equal(response.status, 200, label);
    assert.match(response.headers.get('cache-control'), /no-store/);
    return response.json();
  };
  let { revision } = await success(await fetch(api, { headers: { cookie } }), 'snapshot');
  const operationId = randomUUID();
  const reserve = { action: 'reserve', kind: 'upload', revision, operationId };
  assert.equal((await post(reserve, { origin: 'https://example.invalid' })).status, 403);
  assert.equal((await post(reserve, { cookie: '' })).status, 403);
  assert.equal((await post(reserve, { 'content-type': 'image/jpeg' })).status, 415);
  assert.equal((await post({ ...reserve, ignored: 'x'.repeat(33000) })).status, 413);
  const allocated = (await success(await post(reserve), 'reserve')).operation;
  assert.deepEqual((await success(await post(reserve), 'idempotent reserve')).operation, allocated);
  assert.equal((await post({ action: 'start', operationId, revision })).status, 404);
  // The maximum original goes directly to Storage, never in the Next POST body.
  const original = await require('./photo-fixtures.cjs').twelveMiBPng();
  assert.equal(original.length, 12 * 1024 * 1024);
  ok(await admin.storage.from(allocated.upload.bucket).upload(allocated.upload.path, original, { upsert: false, contentType: 'image/png' }));
  assert.equal((await success(await post({ action: 'start', operationId, revision }), 'start')).operation.state, 'uploaded');
  const processed = await success(await post({ action: 'process', operationId, revision }), 'process');
  assert.equal(processed.operation.state, 'ready');
  assert.equal(processed.images.find(i => i.id === allocated.image).photo_state, 'ready');
  assert.equal((await success(await post({ action: 'status', operationId }), 'status')).operation.revision, processed.mutationRevision);
  assert.equal((await success(await post({ action: 'process', operationId, revision }), 'replay')).revision, processed.revision);
  revision = processed.revision;

  const publishing = randomUUID();
  await success(await post({ action: 'reserve', kind: 'publish', operationId: publishing, revision, imageId: allocated.image }), 'reserve publication');
  const published = await success(await post({ action: 'process', operationId: publishing, revision }), 'publish');
  const media = site + '/media/vehicles/' + vehicle + '/' + allocated.image + '.webp';
  for (const [url, width] of [[media, 1920], [media + '?thumb=1', 640]]) {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/webp');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).width, width);
  }
  const withdrawn = await success(await post({ action: 'remove', mode: 'unpublish', revision: published.revision, imageId: allocated.image }), 'unpublish');
  assert.equal(withdrawn.images.find(i => i.id === allocated.image).photo_state, 'ready');
  assert.equal((await fetch(media)).status, 404);
  const removed = await success(await post({ action: 'remove', mode: 'remove', revision: withdrawn.revision, imageId: allocated.image }), 'remove');
  assert.ok(!removed.images.some(i => i.id === allocated.image));
  assert.equal((await fetch(site + '/admin/fotos/' + allocated.image, { headers: { cookie } })).status, 404);
};
