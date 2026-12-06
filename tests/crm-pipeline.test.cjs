const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(result.outputText, filename);
};

function loadServerTs(relPath) {
  const fullPath = require.resolve(relPath);
  const mod = new module.constructor(fullPath, module);
  const req = require('node:module').createRequire(fullPath);
  mod.require = (id) => (id === 'server-only' ? {} : req(id));
  require.extensions['.ts'](mod, fullPath);
  return mod.exports;
}

const { lisbonInputToUtc, utcToLisbonInput } = loadServerTs('../src/lib/crm/lisbon-time.ts');
const { runCrmCommand, CrmCommandError } = loadServerTs('../src/lib/crm/commands.ts');

test('lisbonInputToUtc e utcToLisbonInput convertem inverno, verão e mudança da hora', () => {
  const winter = lisbonInputToUtc('2026-01-15T14:30');
  assert.deepEqual(winter, { ok: true, iso: '2026-01-15T14:30:00.000Z', offset: '+00:00' });
  assert.deepEqual(utcToLisbonInput(winter.iso), { value: '2026-01-15T14:30', offset: '+00:00' });

  const summer = lisbonInputToUtc('2026-07-15T14:30');
  assert.deepEqual(summer, { ok: true, iso: '2026-07-15T13:30:00.000Z', offset: '+01:00' });
  assert.deepEqual(utcToLisbonInput(summer.iso), { value: '2026-07-15T14:30', offset: '+01:00' });

  // Spring forward: 2026-03-29 01:00..01:59 does not exist in Europe/Lisbon
  assert.deepEqual(lisbonInputToUtc('2026-03-29T01:30'), { ok: false, reason: 'nonexistent' });
  assert.deepEqual(lisbonInputToUtc('2026-03-29T02:00'), {
    ok: true,
    iso: '2026-03-29T01:00:00.000Z',
    offset: '+01:00',
  });

  // Fall back: 2026-10-25 01:30 occurs twice in Europe/Lisbon
  const ambiguous = lisbonInputToUtc('2026-10-25T01:30');
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.reason, 'ambiguous');
  assert.equal(ambiguous.options.length, 2);
  assert.deepEqual(lisbonInputToUtc('2026-10-25T01:30', '+01:00'), {
    ok: true,
    iso: '2026-10-25T00:30:00.000Z',
    offset: '+01:00',
  });
  assert.deepEqual(lisbonInputToUtc('2026-10-25T01:30', '+00:00'), {
    ok: true,
    iso: '2026-10-25T01:30:00.000Z',
    offset: '+00:00',
  });
});

test('runCrmCommand valida transições, interações, tarefas, test-drives e mapeia SQLSTATE 23P01', async () => {
  const actor = '11111111-1111-4111-8111-111111111111';
  const opp = '22222222-2222-4222-8222-222222222222';
  const op = '33333333-3333-4333-8333-333333333333';
  const task = '44444444-4444-4444-8444-444444444444';
  const req = '55555555-5555-4555-8555-555555555555';

  const calls = [];
  const fakeClient = (reply) => ({
    async rpc(fn, args) {
      calls.push({ fn, args });
      return reply;
    },
  });

  await assert.rejects(
    runCrmCommand(fakeClient({ data: null, error: null, status: 200 }), actor, {
      action: 'transition_opportunity',
      opportunity: opp,
      revision: 1,
      stage: 'lost',
      lossReason: null,
      confirmWon: false,
    }),
    (err) => err instanceof CrmCommandError && err.code === 'invalid' && err.status === 400,
  );

  await assert.rejects(
    runCrmCommand(fakeClient({ data: null, error: null, status: 200 }), actor, {
      action: 'transition_opportunity',
      opportunity: opp,
      revision: 1,
      stage: 'won',
      lossReason: null,
      confirmWon: false,
    }),
    (err) => err instanceof CrmCommandError && err.code === 'invalid' && err.status === 400,
  );

  await assert.rejects(
    runCrmCommand(fakeClient({ data: null, error: null, status: 200 }), actor, {
      action: 'record_interaction',
      operation: op,
      opportunity: opp,
      revision: 1,
      kind: 'note',
      direction: 'internal',
      outcome: null,
      body: '   ',
      occurredAt: '2026-01-15T14:30:00.000Z',
    }),
    (err) => err instanceof CrmCommandError && err.code === 'invalid' && err.status === 400,
  );

  const okInteraction = await runCrmCommand(
    fakeClient({ data: { interaction_id: op, revision: 2 }, error: null, status: 200 }),
    actor,
    {
      action: 'record_interaction',
      operation: op,
      opportunity: opp,
      revision: 1,
      kind: 'note',
      direction: 'internal',
      outcome: null,
      body: 'Linha 1\nLinha 2',
      occurredAt: '2026-01-15T14:30:00.000Z',
    },
  );
  assert.deepEqual(okInteraction, { interaction_id: op, revision: 2 });
  assert.equal(calls.at(-1).fn, 'crm_record_interaction');
  assert.equal(calls.at(-1).args.p_body, 'Linha 1\nLinha 2');

  await assert.rejects(
    runCrmCommand(fakeClient({ data: null, error: null, status: 200 }), actor, {
      action: 'resolve_task',
      task,
      revision: 1,
      status: 'done',
      confirmed: false,
    }),
    (err) => err instanceof CrmCommandError && err.code === 'invalid' && err.status === 400,
  );

  await assert.rejects(
    runCrmCommand(
      fakeClient({
        data: null,
        error: { code: '23P01', message: 'CRM test-drive overlaps an occupied slot', details: '', hint: '' },
        status: 409,
      }),
      actor,
      {
        action: 'update_test_drive',
        request: req,
        revision: 1,
        status: 'confirmed',
        scheduledAt: '2040-07-15T14:00:00.000Z',
      },
    ),
    (err) => err instanceof CrmCommandError && err.code === 'schedule_conflict' && err.status === 409,
  );
});
