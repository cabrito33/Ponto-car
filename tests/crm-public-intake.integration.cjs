// Only the repository's isolated Supabase stack and synthetic data are used.
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { createHmac, randomBytes, randomUUID } = require('node:crypto');
const { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { Client } = require('pg');

const poolerName = 'supabase_pooler_ponto-car-fase2';
const login = 'crm_public_intake';
const path = '/api/crm/pedidos';
const docker = (...args) => execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

async function eventually(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if (await check()) return; } catch {}
    await delay(250);
  }
  assert.fail('Disposable integration service did not become ready');
}

test('public CRM intake on disposable Supabase via verified TLS and Supavisor transaction pooling',
  { timeout: 180_000 }, async t => {
    assert.equal(process.env.PONTOCAR_EPHEMERAL_TEST, '1');
    const stack = JSON.parse(docker('inspect', poolerName))[0];
    assert.equal(stack.Name, '/' + poolerName);
    assert.ok(stack.State.Running);
    const temp = mkdtempSync(join(tmpdir(), 'ponto-crm-intake-'));
    const container = 'ponto-crm-tls-' + randomUUID();
    const children = [];
    const logs = [];
    const admin = new Client({
      host: '127.0.0.1', port: 54322, user: 'postgres', database: 'postgres', password: 'postgres',
      ssl: false, connectionTimeoutMillis: 2500,
    });
    t.after(async () => {
      for (const child of children) child.kill();
      await admin.end();
      try { docker('rm', '-f', container); } catch {}
      rmSync(temp, { recursive: true, force: true });
    });

    await admin.connect();
    const password = randomBytes(32).toString('hex');
    const hmacKey = randomBytes(32);
    // PostgreSQL utility statements do not bind parameters. This value is fresh random hex.
    await admin.query("alter role crm_public_intake password '" + password + "'");
    const certFile = join(temp, 'server.crt');
    const keyFile = join(temp, 'server.key');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost',
      '-keyout', keyFile, '-out', certFile], { stdio: 'ignore' });
    chmodSync(keyFile, 0o644);
    const ca = readFileSync(certFile, 'utf8');
    const poolerEnv = join(temp, 'pooler.env');
    writeFileSync(poolerEnv, stack.Config.Env.join('\n') + '\n', { mode: 0o600 });
    docker('run', '-d', '--name', container, '--network', stack.HostConfig.NetworkMode,
      '-p', '127.0.0.1:54330:6543', '--env-file', poolerEnv,
      '-e', 'GLOBAL_DOWNSTREAM_CERT_PATH=/tmp/ponto-tls.crt', '-e', 'GLOBAL_DOWNSTREAM_KEY_PATH=/tmp/ponto-tls.key',
      '-v', certFile + ':/tmp/ponto-tls.crt:ro', '-v', keyFile + ':/tmp/ponto-tls.key:ro',
      stack.Config.Image, '/app/bin/server');

    const connection = { host: 'localhost', port: 54330, database: 'postgres', user: login + '.pooler-dev',
      password, ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 2000 };
    async function throughPool(overrides, operation) {
      const client = new Client({ ...connection, ...overrides });
      try {
        await client.connect();
        return await operation(client);
      } finally { await client.end(); }
    }

    let startupError;
    try {
      await eventually(() => throughPool({}, async client => {
        try {
          return (await client.query('select current_user, session_user')).rows[0].current_user === login;
        } catch (error) {
          startupError = error.code;
          return false;
        }
      }).catch(error => { startupError = error.code; return false; }));
    } catch {
      assert.fail('TLS Supavisor dedicated login failed: ' + (startupError ?? 'role mismatch'));
    }
    await t.test('verifies TLS, the hostname and dedicated login permissions', async () => {
      await assert.rejects(throughPool({ ssl: { rejectUnauthorized: true } }, () => {}),
        error => error.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || error.code === 'SELF_SIGNED_CERT_IN_CHAIN');
      await assert.rejects(throughPool({
        host: '127.0.0.1', ssl: { ca, rejectUnauthorized: true, servername: 'different.example.invalid' },
      }, () => {}), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
      const staffId = randomUUID();
      const submitEmail = 'intake-role-' + staffId + '@example.invalid';
      await admin.query("insert into auth.users(id,email) values ($1,$2)", [staffId, 'staff-' + submitEmail]);
      await admin.query("insert into public.staff_profiles(id,name,role,active) values ($1,'QA','admin',true)", [staffId]);
      await throughPool({}, async client => {
        assert.deepEqual((await client.query('select current_user, session_user')).rows[0],
          { current_user: login, session_user: login });
        for (const statement of [
          'select * from public.crm_requests',
          'insert into public.crm_requests default values',
          "update public.crm_contacts set name = 'QA'",
          'delete from public.crm_opportunities',
          'select * from private.crm_submissions',
          'select * from private.crm_rate_windows',
          'select public.crm_find_contacts(null,null)',
          "select public.crm_transition_opportunity(null,1,'contacted',null,false)",
          'select public.inventory_totals()',
          'set role authenticated',
        ]) await assert.rejects(client.query(statement), { code: '42501' }, statement);
        await client.query('begin');
        try {
          await client.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
            [staffId, JSON.stringify({ sub: staffId, role: 'authenticated', aal: 'aal2' })]);
          const submitted = await client.query(
            'select outcome from crm_intake.submit($1::jsonb,$2::bytea,$3::bytea,$4::bytea,$5::bytea,null)',
            [JSON.stringify({ kind: 'general', name: 'QA', email: submitEmail }), ...Array.from({ length: 4 }, () => randomBytes(32))],
          );
          assert.equal(submitted.rows[0].outcome, 'received');
          await client.query('commit');
        } catch (error) {
          await client.query('rollback');
          throw error;
        }
      });
      assert.deepEqual((await admin.query(
        'select e.actor_id from public.crm_events e join public.crm_requests r on r.id=e.request_id where r.submitted_email=$1',
        [submitEmail])).rows, [{ actor_id: null }]);
    });

    const supaStatus = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.4.0', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    function app(port) {
      const origin = 'http://127.0.0.1:' + port;
      const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '-p', String(port)], {
        env: {
          ...process.env, CATALOG_MODE: 'supabase', CRM_PUBLIC_INTAKE_ENABLED: 'true', CRM_PUBLIC_INTAKE_ORIGIN: origin,
          NEXT_PUBLIC_SUPABASE_URL: supaStatus.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supaStatus.PUBLISHABLE_KEY,
          CRM_PUBLIC_INTAKE_DB_URL: 'postgresql://' + connection.user + ':' + password + '@localhost:54330/postgres',
          CRM_PUBLIC_INTAKE_DB_CA: ca, CRM_PUBLIC_INTAKE_HMAC_KEY: hmacKey.toString('hex'),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', chunk => logs.push(chunk.toString()));
      child.stderr.on('data', chunk => logs.push(chunk.toString()));
      children.push(child);
      return origin;
    }

    const sites = [app(3112), app(3113)];
    await Promise.all(sites.map(site => eventually(async () => (await fetch(site + path)).status === 405)));
    let nextIp = 1;
    const uniqueEmail = () => 'intake-' + randomUUID() + '@example.invalid';
    const general = (values = {}) => ({ kind: 'general', name: 'Pessoa Fictícia QA', email: uniqueEmail(), ...values });
    const ip = () => '2001:db8:0:' + (nextIp++).toString(16) + '::1';
    const hmac = (purpose, input) =>
      createHmac('sha256', hmacKey).update('crm-intake/v1/' + purpose + '\0' + input).digest();
    async function post(data, { node = 0, key = randomUUID(), from = ip(), headers = {}, stream = false } = {}) {
      const raw = typeof data === 'string' ? data : JSON.stringify(data);
      const body = stream ? new ReadableStream({ start(controller) {
        const bytes = Buffer.from(raw);
        controller.enqueue(bytes.subarray(0, 4096));
        controller.enqueue(bytes.subarray(4096));
        controller.close();
      } }) : raw;
      const response = await fetch(sites[node] + path, {
        method: 'POST', headers: {
          Origin: sites[node], 'Content-Type': 'application/json',
          'Idempotency-Key': key, 'X-Vercel-Forwarded-For': from, ...headers,
        }, body, ...(stream ? { duplex: 'half' } : {}),
      });
      assert.match(response.headers.get('cache-control'), /no-store/);
      return { status: response.status, reply: await response.json(), retry: response.headers.get('retry-after') };
    }
    const count = async (table, where = 'true', args = []) =>
      (await admin.query('select count(*)::integer as n from ' + table + ' where ' + where, args)).rows[0].n;
    const admitted = email => count('public.crm_requests', 'lower(submitted_email) = lower($1)', [email]);
    const vehicles = [randomUUID(), randomUUID(), randomUUID()];
    await admin.query(
      "insert into public.vehicles(id,slug,marca,modelo,ano,mes,km,preco,cor,segmento,portas,lugares,combustivel,caixa)" +
      " select v.id,'crm-intake-' || v.id,'Marca','Modelo',2000,1,1,1,'QA','QA',2,2,'Gasolina','Manual'" +
      " from unnest($1::uuid[]) as v(id)", [vehicles]);
    await admin.query("update public.vehicles set publication = 'published' where id in ($1,$2)", [vehicles[0], vehicles[1]]);
    await admin.query("update public.vehicles set estado = 'Reservado' where id = $1", [vehicles[1]]);

    await t.test('stores four request kinds in triage without contacts, opportunities or bookings', async () => {
      const contacts = await count('public.crm_contacts');
      const opportunities = await count('public.crm_opportunities');
      const date = '2040-07-01';
      const inputs = [
        general(),
        general({ kind: 'vehicle_info', vehicleId: vehicles[1] }),
        general({ kind: 'trade_in', tradeIn: { make: 'QA', model: 'Retoma', year: 2005, mileageKm: 120_000 } }),
        general({ kind: 'test_drive', vehicleId: vehicles[0],
          preferredWindow: { from: date + 'T10:00', until: date + 'T12:00' } }),
      ];
      for (const input of inputs) {
        const result = await post(input);
        assert.equal(result.status, 202, input.kind);
        assert.equal(result.reply.message, 'Envio processado');
        const row = (await admin.query(
          'select id,kind,status,origin,entry_point,opportunity_id,vehicle_label from public.crm_requests where submitted_email=$1',
          [input.email])).rows[0];
        assert.equal(row.kind, input.kind);
        assert.equal(row.status, 'pending');
        assert.equal(row.origin, 'site');
        assert.equal(row.entry_point, { general: 'contact', trade_in: 'trade_in' }[input.kind] ?? 'vehicle');
        assert.equal(row.opportunity_id, null);
        if (input.vehicleId) assert.equal(row.vehicle_label, 'Marca Modelo 2000');
        if (input.tradeIn) assert.equal(await count('public.crm_trade_ins', 'request_id=$1 and mileage_km=120000', [row.id]), 1);
        if (input.kind === 'test_drive') assert.equal(await count('public.crm_test_drives',
          "request_id=$1 and preferred_from='2040-07-01T09:00:00Z' and status='requested' and scheduled_at is null", [row.id]), 1);
      }
      assert.equal(await count('public.crm_contacts'), contacts);
      assert.equal(await count('public.crm_opportunities'), opportunities);
    });

    await t.test('rejects invalid HTTP inputs, excess bytes and origins, and silently drops a honeypot', async () => {
      const input = general();
      for (const headers of [
        { Origin: 'https://example.invalid' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' },
        { 'X-Vercel-Forwarded-For': '', 'X-Forwarded-For': '203.0.113.10' },
        { 'X-Vercel-Forwarded-For': '203.0.113.10, 203.0.113.11' },
      ]) assert.equal((await post(input, { headers })).status, 403);
      assert.equal((await post(input, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
      assert.equal((await post(input, { headers: { 'Content-Encoding': 'gzip' } })).status, 415);
      assert.equal((await post(input, { key: 'invalid' })).status, 400);
      assert.equal((await post('{')).status, 400);
      assert.equal((await post({ ...input, financial: 'QA' })).status, 400);
      assert.equal((await post({ ...input, email: 'invalid' })).status, 400);
      const excess = { ...input, message: '💡'.repeat(2500) };
      assert.equal((await post(excess)).status, 413);
      assert.equal((await post(excess, { stream: true })).status, 413);
      const good = JSON.stringify(input);
      const exact = good + ' '.repeat(8192 - Buffer.byteLength(good));
      assert.equal((await post(exact + ' ', { stream: true })).status, 413);
      const trap = await post({ ...input, website: 'bot.example.invalid' });
      assert.equal(trap.status, 202);
      assert.equal(await admitted(input.email), 0);
      const allowed = await post(exact, { stream: true });
      assert.deepEqual(allowed, trap);
      assert.equal(await admitted(input.email), 1);
    });

    await t.test('rejects unknown, unpublished and unavailable vehicles including a concurrent status change', async () => {
      const failures = [
        general({ kind: 'vehicle_info', vehicleId: randomUUID() }),
        general({ kind: 'vehicle_info', vehicleId: vehicles[2] }),
        general({ kind: 'test_drive', vehicleId: vehicles[1] }),
      ];
      for (const data of failures) {
        const answer = await post(data);
        assert.equal(answer.status, 422);
        assert.equal(answer.reply.code, 'invalid_vehicle');
        assert.equal(await admitted(data.email), 0);
      }
      const drive = general({ kind: 'test_drive', vehicleId: vehicles[0] });
      await admin.query('begin');
      try {
        await admin.query("update public.vehicles set estado='Vendido' where id=$1", [vehicles[0]]);
        const pending = post(drive);
        let sawLock = false;
        for (let attempt = 0; attempt < 25; attempt++) {
          if (await count('pg_stat_activity', "usename='crm_public_intake' and wait_event_type='Lock'")) {
            sawLock = true;
            break;
          }
          await delay(30);
        }
        await admin.query('commit');
        assert.equal((await pending).status, 422);
        assert.ok(sawLock, 'submission waited on the inventory update');
        assert.equal(await admitted(drive.email), 0);
      } finally { await admin.query('rollback'); }
    });

    await t.test('serializes idempotency keys and equivalent content across two application instances', async () => {
      const input = general();
      const key = randomUUID();
      const responses = await Promise.all([
        post(input, { key }), post(input, { node: 1, key }), post(input, { node: 1 }),
      ]);
      assert.ok(responses.every(reply => reply.status === 202));
      assert.equal(await admitted(input.email), 1);
      assert.deepEqual(await post(input, { key }), responses[0]);
      assert.equal((await post({ ...input, message: 'Outro conteúdo' }, { key })).status, 409);

      const collision = randomUUID();
      const different = [general(), general()];
      assert.deepEqual((await Promise.all(different.map((value, node) => post(value, { node, key: collision }))))
        .map(response => response.status).sort(), [202, 409]);
      assert.equal(await admitted(different[0].email) + await admitted(different[1].email), 1);
    });

    await t.test('enforces persistent network, channel and global limits without revealing existing contacts', async () => {
      let sameNetwork = ip();
      for (let n = 0; n < 5; n++) assert.equal((await post(general(), { from: sameNetwork })).status, 202);
      const blocked = await post(general(), { from: sameNetwork.replace('::1', '::2'), node: 1 });
      assert.equal(blocked.status, 429);
      assert.ok(Number(blocked.retry) > 0 && Number(blocked.retry) <= 600);
      const networkKey = hmac('network', sameNetwork.replace('::1', '::/64'));
      assert.equal(await count('private.crm_rate_windows', "scope='network_short' and key_hmac=$1 and hits=6", [networkKey]), 1);

      sameNetwork = ip();
      await admin.query(
        "insert into private.crm_rate_windows values ('network_day',$1,date_trunc('day',now(),'UTC'),20,date_trunc('day',now(),'UTC')+interval '24 hours')",
        [hmac('network', sameNetwork.replace('::1', '::/64'))]);
      assert.equal((await post(general(), { from: sameNetwork })).status, 429);
      const email = uniqueEmail();
      const contactId = randomUUID();
      await admin.query("insert into public.crm_contacts(id,name) values ($1,'Contacto Fictício')", [contactId]);
      await admin.query("insert into public.crm_contact_points(contact_id,kind,normalized_value) values ($1,'email',$2)", [contactId, email]);
      const responses = [];
      for (let n = 0; n < 4; n++) responses.push(await post(general({ email: n === 3 ? email.toUpperCase() : email, message: 'Email ' + n })));
      for (const response of responses) assert.deepEqual(response, responses[0]);
      assert.equal(responses[0].status, 202);
      assert.equal(await admitted(email), 3);
      for (let n = 0; n < 4; n++) assert.equal((await post(general({ phone: '+351910000000', message: 'Telefone ' + n }))).status, 202);
      assert.equal(await count('public.crm_requests', "submitted_phone='+351910000000'"), 3);

      const second = new Date().getUTCSeconds();
      if (second >= 55) await delay((61 - second) * 1000);
      await admin.query(
        "insert into private.crm_rate_windows values ('global',$1,date_trunc('minute',now()),119,date_trunc('minute',now())+interval '1 minute')" +
        " on conflict (scope,key_hmac,window_start) do update set hits=119", [Buffer.alloc(32)]);
      const global = await Promise.all([post(general()), post(general(), { node: 1 })]);
      assert.deepEqual(global.map(result => result.status).sort(), [202, 429]);
      assert.ok(Number(global.find(result => result.status === 429).retry) > 0);
      await admin.query("delete from private.crm_rate_windows where scope='global'");
    });

    await t.test('rolls back request, details, audit, receipt and counters on a forced final-write failure', async () => {
      const tables = ['public.crm_requests', 'public.crm_trade_ins', 'public.crm_events',
        'private.crm_submissions', 'private.crm_rate_windows'];
      const snapshot = async () => {
        const totals = [];
        for (const table of tables) totals.push(await count(table));
        totals.push((await admin.query('select coalesce(sum(hits),0)::text as hits from private.crm_rate_windows')).rows[0].hits);
        return totals;
      };
      const before = await snapshot();
      await admin.query(
        "create function private.crm_intake_test_fail() returns trigger language plpgsql as $$ begin raise exception 'synthetic rollback'; end $$;" +
        "create trigger intake_fail before insert on private.crm_submissions for each row execute function private.crm_intake_test_fail()");
      const body = general({ kind: 'trade_in', tradeIn: { make: 'QA', model: 'Rollback', year: 2000, mileageKm: 0 } });
      const key = randomUUID();
      try {
        const result = await post(body, { key });
        assert.equal(result.status, 503);
        assert.equal(result.reply.code, 'unavailable');
        assert.deepEqual(await snapshot(), before);
      } finally {
        await admin.query('drop trigger intake_fail on private.crm_submissions; drop function private.crm_intake_test_fail()');
      }
      assert.equal((await post(body, { key, node: 1 })).status, 202);
      assert.equal(await admitted(body.email), 1);
      for (const value of [password, hmacKey.toString('hex'), body.email, body.name, 'synthetic rollback', '2001:db8:']) {
        assert.ok(!logs.join('').includes(value), 'sensitive data in application output');
      }
    });

    if (process.env.PLAYWRIGHT_MODULE) {
      await t.test('browser E2E: public intake forms, Lisbon DST, responsiveness and triage persistence', async () => {
        const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
        const browserVehicle = randomUUID();
        await admin.query("insert into public.vehicles(id,slug,marca,modelo,ano,mes,km,preco,cor,segmento,portas,lugares,combustivel,caixa) values ($1,$2,'Marca','Modelo',2000,1,1,1,'QA','QA',2,2,'Gasolina','Manual')", [browserVehicle, 'crm-intake-' + browserVehicle]);
        await admin.query("update public.vehicles set publication='published' where id=$1", [browserVehicle]);
        const fs = require('node:fs');
        const pathModule = require('node:path');
        const capturasDir = pathModule.join(process.cwd(), 'admin-capturas');
        fs.mkdirSync(capturasDir, { recursive: true });
        const browser = await chromium.launch({ headless: true });
        try {
          for (const width of [320, 390, 768, 1440]) {
            const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-PT' });
            const page = await context.newPage();
            for (const route of ['/contactos', '/servicos/compramos-o-seu-carro', '/stock/crm-intake-' + browserVehicle]) {
              const res = await page.goto(sites[0] + route);
              assert.equal(res.status(), 200, route);
              const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
              assert.equal(overflow, false, `horizontal overflow at ${width}px on ${route}`);
            }
            if (width === 390 || width === 1440) {
              await page.goto(sites[0] + '/contactos');
              await page.screenshot({ path: pathModule.join(capturasDir, `public-intake-${width}-contactos.png`), animations: 'disabled' });
              await page.goto(sites[0] + '/stock/crm-intake-' + browserVehicle);
              await page.screenshot({ path: pathModule.join(capturasDir, `public-intake-${width}-viatura.png`), animations: 'disabled' });
            }
            await context.close();
          }

          const noScript = await browser.newContext({ javaScriptEnabled: false });
          const staticPage = await noScript.newPage();
          const staticRequests = [];
          staticPage.on('request', request => staticRequests.push(request));
          await staticPage.goto(sites[0] + '/contactos');
          const staticForm = staticPage.locator('form').filter({ has: staticPage.getByRole('button', { name: 'Enviar mensagem' }) });
          assert.equal(await staticForm.getAttribute('method'), 'post');
          assert.ok(await staticPage.getByLabel(/^Nome/).isDisabled());
          assert.ok(await staticPage.getByLabel('Email').isDisabled());
          assert.ok(await staticPage.getByRole('button', { name: 'Enviar mensagem' }).isDisabled());
          await staticPage.keyboard.press('Enter');
          assert.equal(staticPage.url(), sites[0] + '/contactos');
          assert.ok(!staticRequests.some(request => request.method() === 'POST'));
          await noScript.close();

          // Full submission checks at 1440px
          const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-PT' });
          const forwardedHeaders = route => ({
            headers: { ...route.request().headers(), 'x-vercel-forwarded-for': ip() },
          });
          await context.route('**/api/crm/pedidos', route => route.continue(forwardedHeaders(route)));
          const page = await context.newPage();
          const requests = [];
          const errors = [];
          const privateValues = [];
          page.on('request', request => requests.push({ url: request.url(), method: request.method() }));
          page.on('pageerror', error => errors.push(error.message));
          page.on('console', message => {
            if (message.type() !== 'error') return;
            const expected = message.location().url === sites[0] + path &&
              /^Failed to load resource: (?:net::ERR_FAILED|the server responded with a status of (?:400|409|422|429|503)\b)/.test(message.text());
            if (!expected) errors.push(message.text());
          });
          page.setDefaultTimeout(10_000);
          const focused = locator => locator.and(page.locator(':focus')).waitFor();
          const processed = page.getByRole('status').filter({ hasText: 'Envio processado' });
          const errorFeedback = page.locator('form [role="alert"][tabindex="-1"]');
          async function submit(button, expectedStatus) {
            const response = page.waitForResponse(item => item.url() === sites[0] + path && item.request().method() === 'POST');
            await button.click();
            const result = await response;
            assert.equal(result.status(), expectedStatus);
            return result.request();
          }
          const baseContacts = await count('public.crm_contacts');
          const baseOpps = await count('public.crm_opportunities');

          // 1. General contact
          const emailGeneral = uniqueEmail();
          privateValues.push(emailGeneral, 'Cliente QA Geral', 'Pedido geral de teste.');
          await page.goto(sites[0] + '/contactos');
          const sendGeneral = page.getByRole('button', { name: 'Enviar mensagem' });
          await sendGeneral.and(page.locator(':enabled')).focus();
          await page.keyboard.press('Enter');
          await focused(page.getByLabel(/^Nome/));
          await page.keyboard.type('Cliente QA Geral');
          await page.keyboard.press('Tab');
          await focused(page.getByLabel('Email'));
          await page.getByLabel('Email').fill(emailGeneral);
          await page.getByLabel(/Mensagem/).fill('Pedido geral de teste.');
          let lostSubmission;
          await page.route('**/api/crm/pedidos', async route => {
            lostSubmission = { key: route.request().headers()['idempotency-key'], body: route.request().postData() };
            const committed = await route.fetch(forwardedHeaders(route));
            assert.equal(committed.status(), 202);
            await route.abort();
          }, { times: 1 });
          await page.getByRole('button', { name: 'Enviar mensagem' }).click();
          await page.getByRole('button', { name: 'Repetir o mesmo pedido' }).waitFor();
          assert.ok(await page.getByLabel('Email').isDisabled());
          assert.equal(await page.getByLabel('Email').inputValue(), emailGeneral);
          assert.equal(await admitted(emailGeneral), 1, 'the original committed before the response was lost');
          await focused(errorFeedback);
          const abandon = page.getByRole('button', { name: 'Abandonar o envio original' });
          page.once('dialog', dialog => dialog.dismiss());
          await abandon.click();
          assert.ok(await page.getByLabel('Email').isDisabled());
          const replayRequest = await submit(page.getByRole('button', { name: 'Repetir o mesmo pedido' }), 202);
          assert.deepEqual({ key: replayRequest.headers()['idempotency-key'], body: replayRequest.postData() }, lostSubmission);
          await processed.waitFor();
          await focused(processed);
          assert.equal(await count('public.crm_requests', "submitted_email=$1 and kind='general' and status='pending'", [emailGeneral]), 1);

          // 2. Trade-in with desired vehicle
          const emailTrade = uniqueEmail();
          privateValues.push(emailTrade, 'Cliente QA Retoma', 'Marca Fictícia', 'Modelo Fictício');
          await page.goto(sites[0] + '/servicos/compramos-o-seu-carro?viatura=' + browserVehicle);
          await page.getByLabel(/^Marca/).fill('Marca Fictícia');
          await page.getByLabel(/^Modelo/).fill('Modelo Fictício');
          await page.getByLabel(/^Ano/).fill('2018');
          await page.getByLabel(/^Quilómetros/).fill('95000');
          await page.getByLabel(/^Nome/).fill('Cliente QA Retoma');
          await page.getByLabel('Email').fill(emailTrade);
          await submit(page.getByRole('button', { name: 'Enviar proposta de retoma' }), 202);
          await processed.waitFor();
          assert.equal(await count('public.crm_requests', "submitted_email=$1 and kind='trade_in' and status='pending' and vehicle_id=$2", [emailTrade, browserVehicle]), 1);

          // 3. Vehicle information on an available vehicle.
          const emailInfo = uniqueEmail();
          privateValues.push(emailInfo, 'Cliente QA Informação');
          await page.goto(sites[0] + '/stock/crm-intake-' + browserVehicle);
          await page.getByLabel(/^Nome/).fill('Cliente QA Informação');
          await page.getByLabel('Email').fill(emailInfo);
          await submit(page.getByRole('button', { name: 'Pedir informação', exact: true }), 202);
          await processed.waitFor();
          assert.equal(await count('public.crm_requests', "submitted_email=$1 and kind='vehicle_info' and status='pending' and vehicle_id=$2", [emailInfo, browserVehicle]), 1);

          // 4. Test-drive with Lisbon DST validation.
          const emailDrive = uniqueEmail();
          privateValues.push(emailDrive, 'Cliente QA TestDrive');
          await page.goto(sites[0] + '/stock/crm-intake-' + browserVehicle);
          const infoTab = page.getByRole('tab', { name: 'Pedir informação' });
          const driveTab = page.getByRole('tab', { name: 'Pedir test-drive' });
          await page.getByLabel(/^Nome/).and(page.locator(':enabled')).waitFor();
          await infoTab.focus();
          await page.keyboard.press('ArrowRight');
          await focused(driveTab);
          assert.equal(await driveTab.getAttribute('aria-selected'), 'true');
          await page.getByLabel(/^Nome/).fill('Cliente QA TestDrive');
          await page.getByLabel('Email').fill(emailDrive);
          await page.getByLabel('Início da preferência').fill('2040-03-25T01:30');
          await page.getByLabel('Fim da preferência').fill('2040-03-25T02:30');
          await page.getByRole('button', { name: 'Pedir test-drive' }).click();
          await page.getByText(/não existe em Europe\/Lisbon/i).waitFor();

          await page.getByLabel('Início da preferência').fill('2040-07-01T10:00');
          await page.getByLabel('Fim da preferência').fill('2040-07-01T11:30');
          let markDriveStarted;
          const driveStarted = new Promise(resolve => { markDriveStarted = resolve; });
          let resumeDrive;
          const drivePaused = new Promise(resolve => { resumeDrive = resolve; });
          await page.route('**/api/crm/pedidos', async route => {
            markDriveStarted();
            await drivePaused;
            await route.continue(forwardedHeaders(route));
          }, { times: 1 });
          const driveSubmit = page.getByRole('button', { name: 'Pedir test-drive' });
          const driveResponse = submit(driveSubmit, 202);
          try {
            await Promise.race([driveStarted, driveResponse]);
            assert.ok(await page.getByLabel('Email').isDisabled());
            assert.ok(await infoTab.isDisabled());
            assert.ok(await driveTab.isDisabled());
            assert.ok(await page.getByRole('link', { name: 'Propor retoma', exact: true }).isDisabled());
            assert.ok(await page.getByRole('button', { name: 'A enviar pedido...' }).isDisabled());
          } finally {
            resumeDrive();
            await driveResponse;
          }
          await processed.waitFor();
          assert.equal(await count('public.crm_requests', "submitted_email=$1 and kind='test_drive' and status='pending'", [emailDrive]), 1);

          assert.equal(await count('public.crm_test_drives d join public.crm_requests r on r.id=d.request_id', "r.submitted_email=$1 and d.status='requested' and d.scheduled_at is null", [emailDrive]), 1);

          await page.getByRole('button', { name: 'Enviar outro pedido' }).click();
          const unavailableEmail = uniqueEmail();
          const unavailableName = 'Cliente QA Indisponível';
          privateValues.push(unavailableEmail, unavailableName);
          await page.getByLabel(/^Nome/).fill(unavailableName);
          await page.getByLabel('Email').fill(unavailableEmail);
          await admin.query("update public.vehicles set estado = 'Reservado' where id = $1", [browserVehicle]);
          await submit(driveSubmit, 422);
          await errorFeedback.filter({ hasText: /já não se encontra disponível/ }).waitFor();
          await focused(errorFeedback);
          assert.equal(await page.getByLabel('Email').inputValue(), unavailableEmail);
          assert.equal(await admitted(unavailableEmail), 0);

          // Reserved and sold vehicles do not offer test-drive tab
          await page.goto(sites[0] + '/stock/crm-intake-' + vehicles[1]);
          assert.equal(await page.getByRole('tab', { name: 'Pedir test-drive' }).count(), 0);
          await page.goto(sites[0] + '/stock/crm-intake-' + vehicles[0]);
          assert.equal(await page.getByRole('tab', { name: 'Pedir test-drive' }).count(), 0);

          await page.goto(sites[0] + '/contactos');
          const errorEmail = uniqueEmail();
          const errorName = 'Cliente QA Erros';
          const errorMessage = 'Mensagem preservada perante falhas.';
          privateValues.push(errorEmail, errorName, errorMessage);
          await page.getByLabel(/^Nome/).fill(errorName);
          await page.getByLabel('Email').fill(errorEmail);
          await page.getByLabel(/Mensagem/).fill(errorMessage);
          let originalKey;
          let originalBody;
          for (const [status, code, feedback, locked] of [
            [400, 'invalid', /Reveja os dados/, false],
            [429, 'limited', /Limite de pedidos atingido/, false],
            [503, 'unavailable', /temporariamente indisponível/, true],
            [409, 'conflict', /Não foi possível reconciliar/, true],
          ]) {
            await page.route('**/api/crm/pedidos', route => route.fulfill({
              status, json: { code }, headers: status === 429 ? { 'retry-after': '2' } : {},
            }), { times: 1 });
            const button = page.getByRole('button', { name: status === 409 ? 'Repetir o mesmo pedido' : 'Enviar mensagem' });
            const outbound = await submit(button, status);
            originalKey ??= outbound.headers()['idempotency-key'];
            originalBody ??= outbound.postData();
            assert.equal(outbound.headers()['idempotency-key'], originalKey);
            assert.equal(outbound.postData(), originalBody);
            await errorFeedback.filter({ hasText: feedback }).waitFor();
            await focused(errorFeedback);
            assert.equal(await page.getByLabel(/^Nome/).inputValue(), errorName);
            assert.equal(await page.getByLabel('Email').inputValue(), errorEmail);
            assert.equal(await page.getByLabel(/Mensagem/).inputValue(), errorMessage);
            assert.equal(await page.getByLabel('Email').isDisabled(), locked);
            if (status === 429) {
              const waiting = page.getByRole('button', { name: /Aguarde \d+s/ });
              assert.ok(await waiting.isDisabled());
              await waiting.waitFor({ state: 'hidden' });
            }
          }
          assert.equal(await admitted(errorEmail), 0);
          page.once('dialog', dialog => dialog.accept());
          await abandon.click();
          await focused(page.getByLabel(/^Nome/));
          assert.equal(await page.getByLabel('Email').inputValue(), errorEmail);
          const newRequest = await submit(sendGeneral, 202);
          assert.notEqual(newRequest.headers()['idempotency-key'], originalKey);
          assert.equal(newRequest.postData(), originalBody);
          await processed.waitFor();
          assert.equal(await admitted(errorEmail), 1);

          for (const request of requests) {
            const decoded = decodeURIComponent(new URL(request.url).pathname + new URL(request.url).search).replaceAll('+', ' ');
            assert.ok(privateValues.every(value => !decoded.includes(value)), 'personal data found in a browser URL');
            if (request.url === sites[0] + path) assert.equal(request.method, 'POST');
          }
          assert.deepEqual(errors, [], 'unexpected browser console errors');
          assert.equal(await count('public.crm_contacts'), baseContacts);
          assert.equal(await count('public.crm_opportunities'), baseOpps);
          await context.close();
        } finally {
          await browser.close();
        }
      });
    }
  });
