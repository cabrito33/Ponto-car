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
    assert.deepEqual(ok(await apiFor(initial.token).from('crm_contacts').select('id')),[]);
    await page.goto(site + '/admin/viaturas');
    assert.equal(new URL(page.url()).pathname,'/admin/viaturas');
    const mfaPage = await page.goto(site + '/admin/crm');
    assert.equal(new URL(page.url()).pathname,'/admin/crm/mfa');
    assert.match(mfaPage.headers()['cache-control'],/no-store/);
    const crossSite = await context.request.post(site+'/admin/crm/mfa/api',{
      headers:{ origin:'https://example.invalid' },data:{ action:'enroll' }
    });
    assert.equal(crossSite.status(),403);

    await page.getByRole('button',{ name:'Configurar autenticador' }).click();
    const qr = page.getByRole('img',{ name:'Código QR do autenticador' });
    await qr.waitFor();
    assert.ok(await qr.evaluate(image => image.complete && image.naturalWidth > 0),'QR renders locally');
    const setup = await page.getByLabel('Chave de configuração manual').inputValue();
    if (!/^[A-Z2-7]+=*$/i.test(setup)) throw new Error('Missing setup key');
    assert.ok(await assertFit(),'No horizontal overflow at 320 px');
    const field = page.getByLabel('Código de seis dígitos');
    let counter = Math.floor(Date.now()/30000);
    const validWindow = [-1,0,1].map(offset=>codeAt(setup,counter+offset));
    const wrong = ['000000','111111','222222','333333'].find(value=>!validWindow.includes(value));
    await field.fill(wrong);
    await page.getByRole('button',{ name:'Confirmar código' }).click();
    await page.getByRole('alert').getByText(/código inválido/i).waitFor();
    assert.equal((await browserSession(context)).claims.aal,'aal1');
    counter = Math.floor(Date.now()/30000);
    await field.fill(codeAt(setup,counter));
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

    for (const identity of [users.staff,users.processor,users.publisher]) {
      assert.equal(ok(await identity.client.rpc('crm_mfa_status')).state,'denied');
    }
    assert.ok((await visitor.rpc('crm_mfa_status')).error);
    sql("update public.staff_profiles set active=false where id='" + user.id + "'");
    assert.deepEqual(ok(await client.from('crm_contacts').select('id')),[]);
    await page.goto(site+'/admin/crm');
    assert.equal(new URL(page.url()).pathname,'/admin/login');
    sql("update public.staff_profiles set active=true where id='" + user.id + "'");
    await access();
    await page.getByRole('button',{ name:'Terminar sessão' }).click();
    await page.waitForURL(site+'/admin/login');
    assert.deepEqual(ok(await client.from('crm_contacts').select('id')),[]);

    await page.setViewportSize({ width:1440,height:950 });
    await login();
    assert.equal((await browserSession(context)).claims.aal,'aal1');
    await page.goto(site+'/admin/crm');
    assert.equal(new URL(page.url()).pathname,'/admin/crm/mfa');
    assert.equal(await page.getByRole('button',{ name:'Configurar autenticador' }).count(),0);
    assert.ok(await assertFit(),'No horizontal overflow at 1440 px');
    await delay(Math.max(0,(counter+1)*30000-Date.now()+1200));
    await page.getByLabel('Código de seis dígitos').fill(codeAt(setup,Math.floor(Date.now()/30000)));
    await page.getByRole('button',{ name:'Confirmar código' }).click();
    await page.waitForURL(site+'/admin/crm');
    const challenged = await browserSession(context);
    assert.equal(challenged.claims.aal,'aal2');
    assert.notEqual(challenged.claims.session_id,elevated.claims.session_id);
    const auth = make(key);
    const { user: authenticated } = ok(await auth.auth.getUser(challenged.token));
    const factor = authenticated.factors.find(value=>value.factor_type==='totp' && value.status==='verified');
    if (!factor) throw new Error('Missing verified TOTP factor');
    ok(await authAdmin.mfa.deleteFactor({ id:factor.id,userId:user.id }));
    const old = apiFor(challenged.token);
    assert.deepEqual(ok(await old.from('crm_contacts').select('id')),[]);
    await page.goto(site+'/admin/crm');
    assert.ok(['/admin/crm/mfa','/admin/login'].includes(new URL(page.url()).pathname));
    if (new URL(page.url()).pathname === '/admin/login') await login();
    await page.goto(site+'/admin/crm');
    await page.getByText('Recuperação assistida necessária.').waitFor();
    assert.equal(await page.getByRole('button',{ name:'Configurar autenticador' }).count(),0);
  } finally {
    await browser.close();
    sql("delete from public.crm_contacts where id in (select contact_id from public.crm_contact_points where normalized_value='mfa-crm@example.invalid');" +
      "delete from auth.users where id='" + user.id + "'");
  }
};
