// Run only against a fresh CLI stack on this machine. No hosted credentials are read.
const { execFileSync, spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { test } = require('node:test');

const api = 'http://127.0.0.1:54321';
const site = 'http://127.0.0.1:3111';
const container = 'supabase_db_ponto-car-fase2';
const sql = statement => execFileSync('docker', ['exec', '-i', container, 'psql', '-qAtX', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input: statement }).toString().trim();
function ok(result) { assert.ifError(result.error); return result.data; }
async function postForm(path, fields, jar) {
  const options = { redirect: 'manual', headers: { cookie: [...jar].map(([k,v]) => k + '=' + v).join('; ') } };
  const response = await fetch(site + path, options);
  const html = await response.text();
  const action = html.match(/name="(\$ACTION_ID_[a-f0-9]+)"/)?.[1];
  const logoutForm = path === '/admin' && html.includes('action="/admin/logout"');
  assert.ok(action || logoutForm, 'form rendered on ' + path);
  const body = new FormData();
  if (action) body.set(action, '');
  for (const [k,v] of Object.entries(fields)) body.set(k,v);
  const next = await fetch(site + (logoutForm ? '/admin/logout' : path), { ...options, method: 'POST', body, headers: { ...options.headers, origin: site } });
  for (const cookie of next.headers.getSetCookie()) {
    const [name, ...value] = cookie.split(';')[0].split('=');
    if (value.join('=')) jar.set(name, value.join('=')); else jar.delete(name);
  }
  assert.equal(next.status, 303);
  return new URL(next.headers.get('location'), site).pathname;
}

test('fresh local stack: migrations, Data API, Storage, SSR catalogue and staff session', { timeout: 300000 }, async t => {
  assert.equal(process.env.PONTOCAR_EPHEMERAL_TEST, '1', 'requires a disposable local stack');
  assert.equal(sql('select count(*) from public.vehicles'), '0', 'expected an empty database');
  const status = JSON.parse(execFileSync('npx', ['--yes','supabase@3.4.0','status','-o','json'], { encoding:'utf8', stdio:['ignore','pipe','ignore'] }));
  assert.equal(status.API_URL, api);
  const key = status.PUBLISHABLE_KEY;
  assert.match(key, /^sb_publishable_/);
  const make = k => createClient(api, k, { auth: { persistSession:false, autoRefreshToken:false } });
  const visitor = make(key);
  const authAdmin = make(status.SECRET_KEY || status.SERVICE_ROLE_KEY).auth.admin;
  const users = {};
  for (const role of ['staff','admin']) {
    const email = role + '-' + randomUUID() + '@example.invalid';
    const password = randomBytes(32).toString('hex');
    const { user } = ok(await authAdmin.createUser({ email, password, email_confirm:true }));
    assert.match(user.id, /^[0-9a-f-]{36}$/);
    sql("insert into public.staff_profiles(id,name,role,active) values ('" + user.id + "','" + role + "','" + role + "',true)");
    const client = make(key);
    ok(await client.auth.signInWithPassword({email,password}));
    users[role] = { email, password, client, id:user.id };
  }
  const admin = users.admin.client, staff = users.staff.client;
  const row = { id:randomUUID(), slug:'qa-' + randomUUID(), marca:'QA', modelo:'Fixture', ano:2000, mes:1,
    km:0, preco:0, historico_manutencao:'Resumo técnico QA', cor:'QA', segmento:'QA', portas:2, lugares:2, combustivel:'Gasolina', caixa:'Manual' };
  const archived = { ...row, id:randomUUID(), slug:'qa-' + randomUUID(), publication:'archived' };

  const appEnv = {...process.env, CATALOG_MODE:'supabase', NEXT_PUBLIC_SUPABASE_URL:api, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key};
  execFileSync(process.execPath, ['node_modules/next/dist/bin/next','build'], {env:appEnv,stdio:'inherit'});
  const fs = require('node:fs');
  const secrets = [status.SECRET_KEY,status.SERVICE_ROLE_KEY].filter(Boolean);
  assert.ok(secrets.length);
  for(const file of fs.readdirSync('.next/static',{recursive:true}).filter(p=>p.endsWith('.js'))) {
    const bundle = fs.readFileSync('.next/static/'+file,'utf8');
    assert.ok(!secrets.some(key=>bundle.includes(key)),'privileged credential in public bundle');
  }
  const app = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','-p','3111'], {
    env:appEnv,
    stdio:'ignore', detached:true,
  });
  t.after(() => { try { process.kill(-app.pid); } catch {} });
  let ready = false;
  for (let i=0; i<60; i++) {
    try { ready = (await fetch(site + '/admin/login')).ok; } catch {}
    if (ready) break;
    await new Promise(r=>setTimeout(r,500));
  }
  assert.ok(ready);
  await t.test('empty live home and anonymous admin redirect', async () => {
    const html = await (await fetch(site)).text();
    assert.match(html,/Sem viaturas disponíveis/);
    assert.doesNotMatch(html,/opel-astra-1-6-cdti/);
    assert.equal((await fetch(site + '/admin', { redirect:'manual' })).status,307);
  });
  await t.test('direct reads and writes with three identities', async () => {
    assert.equal(ok(await admin.rpc('is_catalog_admin')), true);
    assert.equal(ok(await staff.rpc('is_catalog_admin')), false);
    for (const client of [visitor,staff,admin]) {
      assert.ok((await client.from('staff_profiles').select('id')).error);
      assert.ok((await client.from('staff_profiles').update({role:'admin'}).eq('id',users.staff.id)).error);
    }
    for (const client of [visitor, staff]) assert.ok((await client.from('vehicles').insert(row)).error);
    assert.ok((await admin.from('vehicles').insert(archived)).error);
    ok(await admin.from('vehicles').insert([row,{...archived,publication:'draft'}],{defaultToNull:false}));
    ok(await admin.from('vehicles').update({publication:'archived'}).eq('id',archived.id));
    assert.ok((await admin.from('vehicles').update({km:-1}).eq('id',row.id)).error);
    for (const client of [visitor, staff]) assert.equal(ok(await client.from('vehicles').select('id')).length,0);
    ok(await admin.from('vehicles').update({publication:'published'}).eq('id',row.id));
    for (const client of [visitor,staff]) {
      assert.deepEqual(ok(await client.from('vehicles').select('id')), [{id:row.id}]);
      for (const q of [client.from('vehicles').update({publication:'archived'}), client.from('vehicles').delete()]) {
        const r = await q.eq('id',row.id).select('id');
        assert.ok(r.error || r.data.length === 0);
      }
    }
    const feature = ok(await admin.from('features').insert({name:'QA'}).select('id').single());
    assert.deepEqual(ok(await visitor.from('features').select('id')),[]);
    ok(await admin.from('vehicle_features').insert({vehicle_id:row.id, feature_id:feature.id}));
    assert.deepEqual(ok(await visitor.from('features').select('id')),[feature]);
    const detail = await fetch(site + '/stock/' + row.slug);
    assert.equal(detail.status, 200, 'published detail');
    const html = await detail.text();
    assert.ok(html.includes('QA Fixture') && html.includes('Resumo técnico QA'), 'published vehicle and maintenance rendered');
    assert.equal((await fetch(site + '/stock/' + archived.slug)).status,404,'archived slug');
  });
  await t.test('private draft bytes and explicit image publication',async () => {
    const id = randomUUID(), path = row.id + '/' + id + '.png';
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Zk8AAAAASUVORK5CYII=', 'base64');
    for (const client of [visitor,staff]) assert.ok((await client.storage.from('vehicle-drafts').upload(path,bytes,{contentType:'image/png'})).error);
    for (const bucket of ['vehicle-drafts','vehicle-published']) ok(await admin.storage.from(bucket).upload(path,bytes,{contentType:'image/png'}));
    for (const bucket of ['vehicle-drafts','vehicle-published']) assert.ok((await visitor.storage.from(bucket).download(path)).error);
    ok(await admin.from('vehicle_images').insert({id,vehicle_id:row.id,object_path:path,alt:'QA'}));
    assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')),[]);
    const jar = new Map();
    assert.equal(await postForm('/admin/login',{email:users.admin.email,password:users.admin.password},jar),'/admin');
    const cookie = [...jar].map(([k,v])=>k+'='+v).join('; ');
    const image = await fetch(site+'/admin/fotos/'+id,{headers:{cookie}});
    assert.equal(image.status,200);
    assert.match(image.headers.get('cache-control'),/no-store/);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes);
    assert.equal((await fetch(site+'/admin/fotos/'+id,{redirect:'manual'})).status,307);
    assert.equal((await fetch(site+'/admin/logout',{method:'POST',headers:{cookie,origin:'https://example.invalid'}})).status,403);
    ok(await admin.from('vehicle_images').update({bucket:'vehicle-published'}).eq('id',id));
    assert.deepEqual(ok(await visitor.from('vehicle_images').select('id')),[{id}]);
    for (const client of [visitor,staff]) assert.ok((await client.storage.from('vehicle-published').createSignedUrl(path,60)).error);
    assert.equal((await fetch(site + '/media/vehicles/' + path)).status,200);
    ok(await admin.from('vehicles').update({publication:'archived'}).eq('id',row.id));
    assert.deepEqual(ok(await visitor.from('features').select('id')),[]);
    assert.equal((await fetch(site + '/media/vehicles/' + path)).status,404);
    for (const bucket of ['vehicle-drafts','vehicle-published']) ok(await admin.storage.from(bucket).remove([path]));
    assert.ok((await admin.from('vehicles').delete().eq('id',row.id)).error); sql("delete from public.vehicles where id='" + row.id + "'");
  });
  if (process.env.PLAYWRIGHT_MODULE) await t.test('admin browser, concurrency and audit', () => require('./admin-browser.cjs')(site,users.admin,admin,staff));

  await t.test('two administrative sessions, monotonic revisions and direct equipment writes',async()=>{
    const other=make(key);
    ok(await other.auth.signInWithPassword({email:users.admin.email,password:users.admin.password}));
    const vehicle={...row,id:randomUUID(),slug:'qa-'+randomUUID()};
    ok(await admin.from('vehicles').insert(vehicle));
    const get=async()=>ok(await admin.from('vehicles').select('*').eq('id',vehicle.id).single());
    let current=await get();
    const args={target:vehicle.id,revision:String(current.revision),fields:current,equipment:[]};
    const results=await Promise.all([admin.rpc('save_vehicle',{...args,fields:{...current,preco:1}}),other.rpc('save_vehicle',{...args,fields:{...current,preco:2}})]);
    assert.equal(results.filter(r=>!r.error).length,1);
    assert.equal(results.filter(r=>r.error?.code==='40001').length,1);
    current=await get();
    const feature=ok(await other.from('features').insert({name:'Concurrent '+randomUUID()}).select('id').single());
    ok(await other.from('vehicle_features').insert({vehicle_id:vehicle.id,feature_id:feature.id}));
    assert.ok((await get()).revision>current.revision);
    assert.equal((await admin.rpc('save_vehicle',{...args,revision:String(current.revision),fields:current})).error?.code,'40001');
    assert.ok((await other.from('features').update({name:'Renamed'}).eq('id',feature.id)).error);
    current=await get();
    sql("begin; update public.vehicles set preco=3 where id='"+vehicle.id+"'; update public.vehicles set preco=4 where id='"+vehicle.id+"'; commit;");
    assert.equal((await get()).revision,current.revision+2);
    const history=ok(await admin.from('vehicle_activity').select('actor,activity_actor_name').eq('vehicle_id',vehicle.id));
    assert.ok(history.some(a=>a.actor===users.admin.id && a.activity_actor_name==='admin'));
    assert.ok(history.some(a=>a.actor===null && a.activity_actor_name==='Sistema / operador da base'));
    assert.ok((await visitor.from('vehicle_activity').select('activity_actor_name')).error);
    assert.deepEqual(ok(await staff.from('vehicle_activity').select('activity_actor_name')),[]);
    assert.ok((await other.from('vehicle_activity').update({actor:users.staff.id}).eq('vehicle_id',vehicle.id)).error);
    assert.ok((await other.from('vehicles').delete().eq('id',vehicle.id)).error);
    sql("delete from public.vehicles where id='"+vehicle.id+"'");
  });
  await t.test('actual login, protected page, logout and immediate revocation', async () => {
    const jar = new Map();
    for (const role of ['staff','admin']) {
      const {email,password} = users[role];
      assert.equal(await postForm('/admin/login',{email,password},jar),role === 'admin' ? '/admin' : '/admin/login');
    }
    assert.ok(jar.size);
    assert.equal(await postForm('/admin',{},jar),'/admin/login');
    assert.equal(await postForm('/admin/login',{email:users.admin.email,password:users.admin.password},jar),'/admin');
    sql("update public.staff_profiles set active = false where id = '" + users.admin.id + "'");
    const cookie = [...jar].map(([k,v]) => k + '=' + v).join('; ');
    assert.equal((await fetch(site + '/admin',{redirect:'manual', headers:{cookie}})).status,307);
    assert.equal(ok(await admin.rpc('is_catalog_admin')),false);
    assert.ok((await admin.from('vehicles').insert(row)).error);
  });
  await t.test('unavailable Data API shows a controlled error without demo inventory', async () => {
    const rest = 'supabase_rest_ponto-car-fase2';
    execFileSync('docker',['stop',rest],{stdio:'ignore'});
    try {
      for (const path of ['/', '/stock', '/stock/' + archived.slug, '/selecionadas']) {
        const html = await (await fetch(site + path)).text();
        assert.ok(html.includes('Catálogo temporariamente indisponível'), 'controlled error on ' + path);
        assert.doesNotMatch(html, /opel-astra-1-6-cdti/);
      }
    } finally { execFileSync('docker',['start',rest],{stdio:'ignore'}); }
  });
});
