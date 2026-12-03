// Hold an actual finalization open in one PostgreSQL connection, then ask a
// second connection whether Auth could revoke these rows before the commit.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { once } = require('node:events');

module.exports = async function assertPhotoAuthorityLocks({ container, sql, humanId, worker, operation, manifest }) {
  const session = (await worker.auth.getSession()).data.session;
  const { sub, session_id } = JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString());
  for (const id of [humanId, sub, session_id, operation.id]) assert.match(id, /^[a-f0-9-]{36}$/);
  const psql = spawn('docker', ['exec', '-i', container, 'psql', '-qAtX', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1']);
  const lines = createInterface({ input: psql.stdout });
  const exited = once(psql, 'close');
  // Manifests in this test consist exclusively of locally generated fixture values.
  const terminal = new Promise((resolve, reject) => {
    lines.on('line', line => { if (line === 'photo-locks-held') resolve(); });
    psql.once('error', reject);
    psql.once('close', code => reject(new Error('Finalization connection exited before lock check (' + code + ')')));
  });
  try {
    psql.stdin.write([
      'begin;',
      "set local statement_timeout='8s';",
      "set local idle_in_transaction_session_timeout='15s';",
      'set local role authenticated;',
      "select set_config('request.jwt.claims','" + JSON.stringify({ sub, session_id, role: 'authenticated' }) + "',true);",
      "select public.photo_finish('" + operation.id + "'," + operation.generation + ",'" + JSON.stringify(manifest) + "')->>'state';",
      '\\echo photo-locks-held',
      '',
    ].join('\n'));
    await terminal;
    for (const [table, id] of [['auth.users', humanId], ['auth.users', sub], ['auth.sessions', session_id]]) {
      sql("do $$ begin perform 1 from " + table + " where id='" + id + "' for no key update nowait;"
        + " raise exception 'Auth revocation was not serialized'; exception when lock_not_available then null; end $$");
    }
  } finally {
    psql.stdin.end('rollback;\n');
    const [exit] = await exited;
    lines.close();
    assert.equal(exit, 0, 'finalization transaction rolled back cleanly');
  }
};
