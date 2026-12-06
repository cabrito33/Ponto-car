const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { createInterface } = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');

module.exports = async function assertCrmConcurrency({ container, sql }) {
  const actor = randomUUID();
  const assignee = randomUUID();
  const session = randomUUID();
  const request = randomUUID();
  const vehicle = randomUUID();
  const bookingOpportunity = randomUUID();
  const bookings = Array.from({ length:3 }, () => randomUUID());
  const requestEmail = 'triage-' + request + '@example.invalid';
  const sharedEmail = 'creation-' + request + '@example.invalid';
  const revokedEmail = 'revoked-' + request + '@example.invalid';
  const claims = JSON.stringify({ sub: actor, session_id: session, role: 'authenticated', aal: 'aal2' });
  const commands = [];
  const triage = "select public.crm_accept_request('" + request + "',null,null,false)";
  const create = email => "select public.crm_create_manual('" + randomUUID() +
    "','Fixture de concorrência','" + email + "',null,'phone',null,false)";

  function connection(name, statement, { administrator = true, hold = false } = {}) {
    const tag = 'crm-' + name + '-' + request.slice(0,12);
    const child = spawn('docker', ['exec', '-i', container, 'psql', '-qAtX', '-U', 'postgres',
      '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose']);
    let stderr = '';
    const rows = [];
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const output = createInterface({ input: child.stdout });
    let signalReady;
    const ready = new Promise(resolve => { signalReady = resolve; });
    output.on('line', line => {
      if (line === 'crm-ready') signalReady();
      else rows.push(line);
    });
    const done = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', code => {
        output.close();
        resolve({ code, stderr, rows });
      });
    });
    child.stdin.on('error', () => {}); // The process may exit on a deliberate SQL error.
    const handle = {
      tag, done, child,
      async ready() {
        await Promise.race([ready, done.then(result => {
          assert.fail('connection exited before barrier: ' + result.stderr);
        })]);
      },
      finish(command) { if (!child.stdin.destroyed && !child.stdin.writableEnded) child.stdin.end(command + ';\n'); }
    };
    commands.push(handle);
    const lines = [
      "set application_name = '" + tag + "';",
      'begin;',
      "set local statement_timeout = '15s';",
      "set local idle_in_transaction_session_timeout = '25s';",
      ...(administrator ? ['set local role authenticated;', "set local request.jwt.claims = '" + claims + "';"] : []),
      statement + ';',
      '\\echo crm-ready',
      ''
    ].join('\n');
    if (hold) child.stdin.write(lines);
    else child.stdin.end(lines + 'commit;\n');
    return handle;
  }

  async function waiting(handle) {
    for (let attempt = 0; attempt < 75; attempt++) {
      if (sql("select count(*) from pg_stat_activity where application_name='" +
          handle.tag + "' and wait_event_type='Lock'") === '1') return;
      if (handle.child.exitCode !== null) assert.fail((await handle.done).stderr || 'command did not wait for a lock');
      await delay(65);
    }
    assert.fail('command never waited for a lock');
  }

  function unavailable(statement) {
    sql("do $$ begin " + statement +
      "; raise exception 'expected a held lock'; exception when lock_not_available then null; end $$");
  }

  sql("insert into auth.users(id,email) values ('" + actor + "','crm-race-" + actor + "@example.invalid');" +
      "insert into public.staff_profiles(id,name,role,active) values ('" + actor + "','Fixture CRM','admin',true);" +
      "insert into auth.users(id,email) values ('" + assignee + "','crm-race-" + assignee + "@example.invalid');" +
      "insert into public.staff_profiles(id,name,role,active) values ('" + assignee + "','Fixture Responsável','admin',true);" +
      "insert into auth.sessions(id,user_id,aal) values ('" + session + "','" + actor + "','aal2');" +
      "insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at) values ('" + session + "','" + actor + "','totp','verified',now(),now());" +
      "update auth.sessions set factor_id='" + session + "' where id='" + session + "';" +
      "insert into private.crm_totp_bindings(user_id,factor_id) values ('" + actor + "','" + session + "');" +
      "insert into public.crm_requests(id,kind,origin,entry_point,submitted_name,submitted_email) values ('" + request +
      "','general','site','contact','Fixture CRM','" + requestEmail + "')");
  try {
    const first = connection('triage-first', triage, { hold: true });
    await first.ready();
    for (const [table, id] of [['auth.users', actor], ['auth.sessions', session], ['public.staff_profiles', actor]]) {
      unavailable("perform 1 from " + table + " where id='" + id + "' for no key update nowait");
    }
    unavailable('lock table private.photo_processors in row exclusive mode nowait');
    unavailable('lock table private.crm_request_holds in row exclusive mode nowait');
    const retry = connection('triage-retry', triage);
    await waiting(retry);
    first.finish('commit');
    const [accepted, replay] = await Promise.all([first.done, retry.done]);
    assert.equal(accepted.code, 0, accepted.stderr);
    assert.equal(replay.code, 0, replay.stderr);
    assert.deepEqual(JSON.parse(accepted.rows[0]), JSON.parse(replay.rows[0]));
    assert.equal(sql("select count(*) from public.crm_interactions where request_id='" + request + "'"), '1');
    assert.equal(sql("select count(*) from public.crm_tasks t join public.crm_requests r on r.opportunity_id=t.opportunity_id where r.id='" + request + "'"), '1');

    const opportunity = JSON.parse(accepted.rows[0]).opportunity_id;
    assert.match(opportunity, /^[a-f0-9-]{36}$/);
    const occurred = sql('select clock_timestamp()::text');
    assert.match(occurred, /^[0-9:. +\-]+$/);
    const record = "select public.crm_record_interaction('" + randomUUID() + "','" + opportunity +
      "',1,'call','outbound','reached',null,'" + occurred + "')";
    const logFirst = connection('log-first', record, { hold: true });
    await logFirst.ready();
    const logRetry = connection('log-retry', record);
    await waiting(logRetry);
    logFirst.finish('commit');
    const [logged, loggedAgain] = await Promise.all([logFirst.done, logRetry.done]);
    assert.equal(logged.code, 0, logged.stderr);
    assert.equal(loggedAgain.code, 0, loggedAgain.stderr);
    assert.deepEqual(JSON.parse(logged.rows[0]), JSON.parse(loggedAgain.rows[0]));
    assert.equal(sql("select count(*) from public.crm_interactions where opportunity_id='" + opportunity + "' and kind='call'"), '1');

    const transition = (revision, stage, reason = 'null') =>
      "select public.crm_transition_opportunity('" + opportunity + "'," + revision + ",'" + stage + "'," + reason + ",false)";
    const moveFirst = connection('move-first', transition(2, 'contacted'), { hold: true });
    await moveFirst.ready();
    const moveSecond = connection('move-second', transition(2, 'lost', "'other'"));
    await waiting(moveSecond);
    moveFirst.finish('commit');
    assert.equal((await moveFirst.done).code, 0);
    const stale = await moveSecond.done;
    assert.notEqual(stale.code, 0);
    assert.match(stale.stderr, /40001/);
    assert.equal(sql("select stage || ':' || revision from public.crm_opportunities where id='" + opportunity + "'"), 'contacted:3');
    assert.equal(sql("select count(*) from public.crm_events where opportunity_id='" + opportunity + "' and to_stage is not null"), '1');

    const restrict = connection('restrict', "insert into private.crm_request_holds(request_id,case_ref,review_at) values ('" +
      request + "','QA',now())", { administrator: false, hold: true });
    await restrict.ready();
    const restrictedReplay = connection('restricted-replay', record);
    await waiting(restrictedReplay);
    restrict.finish('commit');
    assert.equal((await restrict.done).code, 0);
    assert.match((await restrictedReplay.done).stderr, /55000/);
    assert.match((await connection('restricted-triage', triage).done).stderr, /55000/);
    sql("delete from private.crm_request_holds where request_id='" + request + "'");

    const deactivate = connection('deactivate-assignee', "update public.staff_profiles set active=false where id='" +
      assignee + "'", { administrator: false, hold: true });
    await deactivate.ready();
    const assign = connection('assign-inactive', "select public.crm_edit_opportunity('" + opportunity + "',3,'" +
      assignee + "',null)");
    await waiting(assign);
    deactivate.finish('commit');
    assert.equal((await deactivate.done).code, 0);
    assert.match((await assign.done).stderr, /23514/);
    assert.equal(sql("select owner_id from public.crm_opportunities where id='" + opportunity + "'"), actor);

    const createFirst = connection('create-first', create(sharedEmail), { hold: true });
    await createFirst.ready();
    const createSecond = connection('create-second', create(sharedEmail));
    await waiting(createSecond);
    createFirst.finish('commit');
    assert.equal((await createFirst.done).code, 0);
    const duplicate = await createSecond.done;
    assert.notEqual(duplicate.code, 0);
    assert.match(duplicate.stderr, /23505/);
    assert.equal(sql("select count(*) from public.crm_contact_points where normalized_value='" + sharedEmail + "'"), '1');

    sql("insert into public.vehicles (id,slug,marca,modelo,ano,mes,km,preco,combustivel,caixa,cor,segmento,portas,lugares)" +
        " values ('" + vehicle + "','race-" + vehicle + "','QA','QA',2020,1,1,1,'Gasolina','Manual','QA','QA',4,4);" +
        "update public.vehicles set publication='published' where id='" + vehicle + "';" +
        "insert into public.crm_opportunities(id,contact_id,origin,vehicle_id,vehicle_label)" +
        " select '" + bookingOpportunity + "',contact_id,'site','" + vehicle + "','QA' from public.crm_opportunities where id='" + opportunity + "'");
    for (const id of bookings) {
      sql("insert into public.crm_requests(id,kind,origin,entry_point,status,reviewed_at,opportunity_id,vehicle_id,vehicle_label)" +
          " values ('" + id + "','test_drive','site','vehicle','accepted',now(),'" + bookingOpportunity + "','" + vehicle + "','QA');" +
          "insert into public.crm_test_drives(request_id) values ('" + id + "')");
    }
    const timeAnchor = sql("select date_trunc('hour',clock_timestamp())::text");
    assert.match(timeAnchor, /^[0-9:. +\-]+$/);
    const book = (id, days) => "select public.crm_update_test_drive('" + id + "',1,'confirmed','" +
      timeAnchor + "'::timestamptz+interval '" + days + " days')";
    const booked = connection('book-first', book(bookings[0],1), { hold:true });
    await booked.ready();
    unavailable("perform 1 from public.vehicles where id='" + vehicle + "' for no key update nowait");
    const overlap = connection('book-overlap', book(bookings[1],1));
    await waiting(overlap);
    booked.finish('commit');
    assert.equal((await booked.done).code, 0);
    assert.match((await overlap.done).stderr, /23P01/);

    const unavailableVehicle = connection('vehicle-change', "update public.vehicles set estado='Reservado' where id='" +
      vehicle + "'", { administrator:false, hold:true });
    await unavailableVehicle.ready();
    const afterAvailability = connection('book-after-change', book(bookings[2],2));
    await waiting(afterAvailability);
    unavailableVehicle.finish('commit');
    assert.equal((await unavailableVehicle.done).code, 0);
    assert.match((await afterAvailability.done).stderr, /55000/);
    assert.equal(sql("select count(*) from public.crm_test_drives d join public.crm_requests r on r.id=d.request_id" +
      " where r.vehicle_id='" + vehicle + "' and d.status='confirmed'"), '1');

    const revoke = connection('revoke', "delete from auth.sessions where id='" + session + "'",
      { administrator: false, hold: true });
    await revoke.ready();
    const blocked = connection('after-revocation', create(revokedEmail));
    const blockedTransition = connection('pipeline-revoked', transition(3, 'lost', "'other'"));
    await waiting(blocked);
    await waiting(blockedTransition);
    revoke.finish('commit');
    assert.equal((await revoke.done).code, 0);
    const revoked = await blocked.done;
    assert.notEqual(revoked.code, 0);
    assert.match(revoked.stderr, /42501/);
    const revokedTransition = await blockedTransition.done;
    assert.notEqual(revokedTransition.code, 0);
    assert.match(revokedTransition.stderr, /42501/);
    assert.equal(sql("select stage from public.crm_opportunities where id='" + opportunity + "'"), 'contacted');
    assert.equal(sql("select count(*) from public.crm_contact_points where normalized_value='" + revokedEmail + "'"), '0');
  } finally {
    for (const command of commands) command.finish('rollback');
    await Promise.allSettled(commands.map(command => command.done));
    sql("delete from private.crm_request_holds where request_id='" + request + "';" +
      "delete from public.crm_contacts where id in (select contact_id from public.crm_contact_points" +
      " where normalized_value in ('" + requestEmail + "','" + sharedEmail + "','" + revokedEmail + "'));" +
      "delete from public.crm_requests where id='" + request + "'; delete from public.vehicles where id='" + vehicle +
      "'; delete from public.vehicle_activity where vehicle_id='" + vehicle + "'; delete from auth.users where id in ('" + actor + "','" + assignee + "')");
  }
};
