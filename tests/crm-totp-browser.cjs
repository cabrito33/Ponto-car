const assert = require('node:assert/strict');
const { createHmac, randomUUID, randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

function codeAt(secret, counter) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer = 0, bits = 0;
  const bytes = [];
  for (const char of secret.replace(/=+$/, '').toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error('Invalid test TOTP setup');
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255); }
  }
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(time).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}

async function browserSession(context) {
  const parts = (await context.cookies()).filter(cookie => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name));
  parts.sort((a,b) => a.name.localeCompare(b.name,undefined,{numeric:true}));
  const value = parts.map(cookie => cookie.value).join('');
  if (!value.startsWith('base64-')) throw new Error('Missing SSR test session cookie');
  const session = JSON.parse(Buffer.from(value.slice(7),'base64url').toString());
  const claims = JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString());
  return { token:session.access_token, claims };
}

module.exports = async function crmTotpBrowser({ site, api, key, visitor, authAdmin, users, ok, sql, make }) {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
  const { createClient } = require('@supabase/supabase-js');
  const email = 'mfa-' + randomUUID() + '@example.invalid';
  const password = randomBytes(32).toString('hex');
  const { user } = ok(await authAdmin.createUser({ email,password,email_confirm:true }));
  assert.match(user.id,/^[a-f0-9-]{36}$/);
  sql("insert into public.staff_profiles(id,name,role,active) values ('" + user.id + "','Fixture TOTP','admin',true)");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport:{ width:320,height:800 } });
  const page = await context.newPage();
  const apiFor = token => createClient(api,key,{ accessToken:async () => token });
  const assertFit = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const openCrm = async expected => {
    const response = await page.goto(site + '/admin/crm');
    await page.waitForURL(site + expected);
    return response;
  };
  const sensitive = [password];
  const phases = [];
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/admin/crm/mfa/api') phases.push(response.status());
  });
  let phase = 'login AAL1';
  const enterCode = async (field, value) => {
    sensitive.push(value);
    await field.fill(value);
  };
  const avoidClockEdge = async () => {
    const elapsed = Date.now() % 30000;
    if (elapsed > 27000) await delay(31000 - elapsed);
  };
  const access = async () => {
    await page.goto(site + '/admin/crm');
    assert.equal(new URL(page.url()).pathname,'/admin/crm');
    await page.getByRole('heading',{ name:'CRM Ponto Car' }).waitFor();
  };
  const login = async () => {
    await page.goto(site + '/admin/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Palavra-passe').fill(password);
    await page.getByRole('button',{ name:'Entrar',exact:true }).click();
    await page.waitForURL(site+'/admin');
  };
  try {
    await login();
    const initial = await browserSession(context);
    assert.equal(initial.claims.aal,'aal1');
    const deniedWrite = await context.request.post(site + '/admin/crm/api/operacoes', {
      headers: { origin: site }, data: { action: 'reject_request', request: randomUUID(), confirmed: true },
    });
    assert.equal(deniedWrite.status(), 403);
    assert.match(deniedWrite.headers()['cache-control'], /no-store/);
    await page.goto(site + '/admin/crm/contactos/novo');
    await page.waitForURL(site + '/admin/crm/mfa');
    assert.equal(await page.getByRole('heading', { name: 'Novo cliente' }).count(), 0);
    assert.deepEqual(ok(await apiFor(initial.token).from('crm_contacts').select('id')),[]);
    assert.equal((await apiFor(initial.token).rpc('crm_find_contacts',{ p_email:'mfa-crm@example.invalid',p_phone:null })).error?.code,'42501');
    await page.goto(site + '/admin/viaturas');
    assert.equal(new URL(page.url()).pathname,'/admin/viaturas');
    const mfaPage = await openCrm('/admin/crm/mfa');
    assert.match(mfaPage.headers()['cache-control'],/no-store/);
    const crossSite = await context.request.post(site+'/admin/crm/mfa/api',{
      headers:{ origin:'https://example.invalid' },data:{ action:'enroll' }
    });
    assert.equal(crossSite.status(),403);

    await page.getByRole('button',{ name:'Configurar autenticador' }).click();
    phase = 'inscrição TOTP';
    const qr = page.getByRole('img',{ name:'Código QR do autenticador' });
    await qr.waitFor();
    assert.ok(await qr.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }),'QR renders locally');
    const setup = await page.getByLabel('Chave de configuração manual').inputValue();
    sensitive.push(setup);
    if (!/^[A-Z2-7]+=*$/i.test(setup)) throw new Error('Missing setup key');
    assert.ok(await assertFit(),'No horizontal overflow at 320 px');
    const field = page.getByLabel('Código de seis dígitos');
    let counter = Math.floor(Date.now()/30000);
    const validWindow = [-1,0,1].map(offset=>codeAt(setup,counter+offset));
    const wrong = ['000000','111111','222222','333333'].find(value=>!validWindow.includes(value));
    await enterCode(field,wrong);
    await page.getByRole('button',{ name:'Confirmar código' }).click();
    await page.getByRole('alert').filter({ hasText:/código inválido/i }).waitFor();
    assert.equal((await browserSession(context)).claims.aal,'aal1');
    await avoidClockEdge();
    counter = Math.floor(Date.now()/30000);
    await enterCode(field,codeAt(setup,counter));
    await page.getByRole('button',{ name:'Confirmar código' }).click();
    await page.waitForURL(site+'/admin/crm');
    await access();
    const elevated = await browserSession(context);
    assert.equal(elevated.claims.aal,'aal2');
    assert.match(elevated.claims.session_id,/^[a-f0-9-]{36}$/);
    const client = apiFor(elevated.token);
    assert.equal(ok(await client.rpc('crm_mfa_status')).state,'ready');
    const created = ok(await client.rpc('crm_create_manual',{
      p_operation_id:randomUUID(),p_name:'Fixture MFA',p_email:'mfa-crm@example.invalid',p_phone:null,
      p_origin:'phone',p_vehicle_id:null,p_allow_shared:false
    }));
    assert.equal(ok(await client.from('crm_contacts').select('id').eq('id',created.contact_id)).length,1);
    assert.deepEqual(ok(await apiFor(initial.token).from('crm_contacts').select('id').eq('id',created.contact_id)),[]);

    ok(await users.staff.client.auth.updateUser({ data:{ role:'admin', aal:'aal2' } }));
    for (const identity of [users.staff,users.processor,users.publisher]) {
      assert.equal(ok(await identity.client.rpc('crm_mfa_status')).state,'denied');
    }
    assert.ok((await visitor.rpc('crm_mfa_status')).error);
    phase = 'perfil desativado';
    sql("update public.staff_profiles set active=false where id='" + user.id + "'");
    assert.deepEqual(ok(await client.from('crm_contacts').select('id')),[]);
    await openCrm('/admin/login');
    sql("update public.staff_profiles set active=true where id='" + user.id + "'");
    await access();
    phase = 'logout';
    const logoutResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/admin/logout'
      && response.request().method() === 'POST');
    await page.getByRole('button',{ name:'Terminar sessão' }).click();
    assert.equal((await logoutResponse).status(),303,'CRM form preserves Origin for logout');
    await page.waitForURL(site+'/admin/login');
    assert.deepEqual(ok(await client.from('crm_contacts').select('id')),[]);
    await openCrm('/admin/login');

    await page.setViewportSize({ width:1440,height:950 });
    phase = 'novo login e desafio';
    await login();
    assert.equal((await browserSession(context)).claims.aal,'aal1');
    await openCrm('/admin/crm/mfa');
    assert.equal(await page.getByRole('button',{ name:'Configurar autenticador' }).count(),0);
    assert.ok(await assertFit(),'No horizontal overflow at 1440 px');
    await delay(Math.max(0,(counter+1)*30000-Date.now()+1200));
    await avoidClockEdge();
    await enterCode(page.getByLabel('Código de seis dígitos'),codeAt(setup,Math.floor(Date.now()/30000)));
    await page.getByRole('button',{ name:'Confirmar código' }).click();
    await page.waitForURL(site+'/admin/crm');
    const challenged = await browserSession(context);
    assert.equal(challenged.claims.aal,'aal2');
    assert.notEqual(challenged.claims.session_id,elevated.claims.session_id);
    await require('./crm-dashboard-browser.cjs')(page, site, apiFor(challenged.token), sql, user.id);
    phase = 'gestão de clientes, oportunidades e triagem';
    await require('./crm-management-browser.cjs')({
      page, site, sql, staffId: user.id, make, key, authAdmin, ok, codeAt, avoidClockEdge,
    });
    phase = 'pipeline, interações, tarefas e agenda';
    await require('./crm-pipeline-browser.cjs')({
      page, site, sql, staffId: user.id, make, key, authAdmin, ok, codeAt, avoidClockEdge,
    });
    const auth = make(key);
    const { user: authenticated } = ok(await auth.auth.getUser(challenged.token));
    phase = 'remoção e possível substituição do fator';
    const factor = authenticated.factors.find(value=>value.factor_type==='totp' && value.status==='verified');
    if (!factor) throw new Error('Missing verified TOTP factor');
    ok(await authAdmin.mfa.deleteFactor({ id:factor.id,userId:user.id }));
    const old = apiFor(challenged.token);
    assert.deepEqual(ok(await old.from('crm_contacts').select('id')),[]);
    assert.equal((await old.rpc('crm_find_contacts',{ p_email:'mfa-crm@example.invalid',p_phone:null })).error?.code,'42501');
    await page.goto(site+'/admin/crm');
    await page.waitForURL(url => ['/admin/crm/mfa','/admin/login'].includes(url.pathname));
    assert.ok(['/admin/crm/mfa','/admin/login'].includes(new URL(page.url()).pathname));
    if (new URL(page.url()).pathname === '/admin/login') await login();
    await openCrm('/admin/crm/mfa');
    await page.getByText('Recuperação assistida necessária.').waitFor();
    assert.equal(await page.getByRole('button',{ name:'Configurar autenticador' }).count(),0);
    const direct = make(key);
    ok(await direct.auth.signInWithPassword({ email,password }));
    const replacement = ok(await direct.auth.mfa.enroll({ factorType:'totp',friendlyName:'Fixture replacement' }));
    sensitive.push(replacement.totp.secret);
    await avoidClockEdge();
    const replacementCode = codeAt(replacement.totp.secret,Math.floor(Date.now()/30000));
    sensitive.push(replacementCode);
    ok(await direct.auth.mfa.challengeAndVerify({ factorId:replacement.id,code:replacementCode }));
    assert.equal(ok(await direct.rpc('crm_mfa_finish')),false,'provider-only replacement cannot unlock the CRM');
    assert.deepEqual(ok(await direct.from('crm_contacts').select('id')),[]);
  } catch (error) {
    const safeMessage = sensitive.filter(Boolean).reduce((message,value) => message.split(value).join('[redigido]'), String(error));
    throw new Error(`${phase} · ${new URL(page.url()).pathname} · estados HTTP MFA: ${phases.join(',')}: ${safeMessage}`);
  } finally {
    await browser.close();
    sql("delete from public.crm_contacts where id in (select contact_id from public.crm_contact_points where normalized_value='mfa-crm@example.invalid');" +
      "delete from auth.users where id='" + user.id + "'");
  }
};
