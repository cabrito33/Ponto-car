const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Use the repository's existing TypeScript compiler; no test runtime dependency.
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(result.outputText, filename);
};
// Queries run on the server in production. Stub Next's import marker in this Node test.
const queryPath = require.resolve('../src/lib/crm/queries.ts');
const queryModule = new module.constructor(queryPath, module);
const requireFromQuery = require('node:module').createRequire(queryPath);
queryModule.require = id => id === 'server-only' ? {} : requireFromQuery(id);
require.extensions['.ts'](queryModule, queryPath);
const { fetchCrmDashboard } = queryModule.exports;
const { createClient } = require('@supabase/supabase-js');

test('a falha parcial da agenda ou do pipeline preserva os resultados independentes', async () => {
  const confirmed = { request_id: 'fixture', status: 'confirmed', scheduled_at: '2040-06-10T10:00:00Z' };
  const fetch = async (path, { method }) => {
    const url = new URL(path);
    const status = url.searchParams.get('status');
    if (status === 'eq.requested' || url.searchParams.get('stage') === 'eq.contacted') {
      return new Response('{"message":"indisponível"}', { status: 400 });
    }
    if (status === 'eq.confirmed') {
      assert.match(url.searchParams.get('scheduled_at'), /^gte\./);
      return Response.json([confirmed], { headers: { 'Content-Range': '0-0/1' } });
    }
    if (method === 'HEAD') return new Response(null, { headers: { 'Content-Range': '*/2' } });
    return Response.json([]);
  };
  const client = createClient('http://127.0.0.1:54321', 'fixture', {
    global: { fetch },
    auth: { persistSession: false },
  });
  const data = await fetchCrmDashboard(client);
  assert.equal(data.error, true);
  assert.equal(data.requestedTestDrivesError, true);
  assert.deepEqual(data.requestedTestDrives, []);
  assert.equal(data.upcomingConfirmedTestDrivesError, false);
  assert.deepEqual(data.upcomingConfirmedTestDrives, [confirmed]);
  assert.equal(data.counts.upcomingTestDrives, 1);
  assert.equal(data.counts.openOpportunities, null);
  assert.equal(data.counts.pendingRequests, 2);
  assert.equal(data.pipeline.new, 2);
});

const { demoCars } = require('../src/lib/catalog/demo.ts');
const { getCars, getSimilarCars, matchesModel, calculateMonthlyPayment } = require('../src/lib/data.ts');
const { toggleSelection } = require('../src/lib/selection.ts');
const { whatsappMessageUrl, validateContactForm } = require('../src/lib/contact.ts');
const { resolveSiteUrl, canIndexSite } = require('../src/lib/seo.ts');

test('available counts exclude reserved and sold cars, including pagination', async () => {
  const fixture = { ...demoCars[0], id: 'test-sold', estado: 'Vendido' };
  demoCars.push(fixture);
  try {
    const all = await getCars(demoCars);
    assert.equal(all.total, 11);
    assert.ok(all.cars.every(car => car.estado === 'Disponível'));
    const page = await getCars(demoCars, { page: 2, limit: 10 });
    assert.equal(page.total, 11);
    assert.equal(page.cars.length, 1);
    assert.equal((await getCars(demoCars, { estado: 'Reservado' })).total, 1);
    assert.equal((await getCars(demoCars, { estado: 'Vendido' })).total, 1);
    assert.ok((await getSimilarCars(demoCars, demoCars[0], 50)).every(car => car.estado === 'Disponível'));
  } finally { demoCars.pop(); }
});

test('model search includes versions, spaces, accents and case', async () => {
  assert.ok(matchesModel(demoCars[2], 'C200'));
  assert.ok(matchesModel(demoCars[2], ' c 200 '));
  assert.ok(matchesModel(demoCars[0], 'DÝNAMIC'));
  assert.equal((await getCars(demoCars, { modelo: 'C200' })).total, 1);
  assert.equal((await getCars(demoCars, { modelo: 'not-a-model' })).total, 0);
});

test('favorites toggle without duplicates or mutation; comparison caps at three and allows removal', () => {
  const original = ['1', '2'];
  assert.deepEqual(toggleSelection(original, '1'), ['2']);
  const full = toggleSelection(original, '3', 3);
  assert.deepEqual(full, ['1', '2', '3']);
  assert.deepEqual(toggleSelection(full, '4', 3), full);
  assert.deepEqual(toggleSelection(full, '2', 3), ['1', '3']);
  assert.deepEqual(original, ['1', '2']);
});

test('amortization handles zero rate and full entry; rejects invalid inputs', () => {
  assert.deepEqual(calculateMonthlyPayment(12000, 0, 12, 0), { monthlyPayment: 1000, totalPayment: 12000, totalInterest: 0 });
  assert.deepEqual(calculateMonthlyPayment(12000, 12000, 84, 8.5), { monthlyPayment: 0, totalPayment: 0, totalInterest: 0 });
  const result = calculateMonthlyPayment(12000, 0, 12, 12);
  assert.equal(result.monthlyPayment, 1066.19);
  assert.equal(result.totalPayment, 12794.23);
  assert.equal(result.totalInterest, 794.23);
  for (const args of [[100, 101, 12, 8], [100, -1, 12, 8], [100, 0, 0, 8], [100, 0, 1.5, 8], [NaN, 0, 12, 8], [100, 0, 12, -1]]) {
    assert.throws(() => calculateMonthlyPayment(...args), RangeError);
  }
});

test('WhatsApp URL preserves Unicode, newlines and delimiters as one text parameter', () => {
  const message = 'Olá!\nNome: Ana & Rui + 1? #teste';
  const url = new URL(whatsappMessageUrl(message));
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/351912339030');
  assert.equal(url.searchParams.get('text'), message);
  assert.equal([...url.searchParams].length, 1);
});

test('form validator rejects whitespace and malformed phones; clears previous custom errors', () => {
  class Input {
    constructor(value, type = 'text', required = true) { Object.assign(this, { value, type, required, error: '' }); }
    setCustomValidity(error) { this.error = error; }
  }
  global.HTMLInputElement = Input;
  global.HTMLTextAreaElement = class extends Input {};
  try {
    const name = new Input('   ');
    const phone = new Input('abc123', 'tel');
    const form = { elements: [name, phone], reportValidity: () => form.elements.every(field => !field.error) };
    assert.equal(validateContactForm(form), false);
    name.value = 'Teste'; phone.value = '+351 912 339 030';
    assert.equal(validateContactForm(form), true);
    phone.required = false; phone.value = '';
    assert.equal(validateContactForm(form), true);
  } finally { delete global.HTMLInputElement; delete global.HTMLTextAreaElement; }
});

test('canonical URL uses public config, Vercel deployment fallback and local-only fallback', () => {
  assert.equal(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://example.test', VERCEL_URL: 'preview.vercel.app' }).origin, 'https://example.test');
  assert.equal(resolveSiteUrl({ VERCEL_URL: 'preview.vercel.app' }).origin, 'https://preview.vercel.app');
  assert.equal(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'prototype.vercel.app' }).origin, 'https://prototype.vercel.app');
  assert.equal(resolveSiteUrl({}).origin, 'http://localhost:3000');
  for (const value of ['javascript:alert(1)', 'https://user:password@example.test', 'https://example.test/path', 'https://example.test?x=1']) {
    assert.throws(() => resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: value }));
  }
  assert.equal(canIndexSite, false, 'demo catalog must never be indexed');
});

test('database adapter orders approved photos and preserves absent warranty, zero price and emissions', () => {
  const { fromRow } = require('../src/lib/catalog/row.ts');
  const row = { id:'v', combustivel:'Elétrico', caixa:'Automática', estado:'Reservado', garantia_meses:null, preco:0, emissoes:0,
    vehicle_images:[{id:'a',position:0,is_primary:false,photo_state:'published',alt:'Lateral'},
      {id:'b',position:3,is_primary:true,photo_state:'published',alt:'Frente'},
      {id:'c',position:1,is_primary:false,photo_state:'legacy',alt:'Antiga'}],vehicle_features:[{features:{name:'QA'}}] };
  const car = fromRow(row);
  assert.deepEqual(car.imagens,['/media/vehicles/v/b.webp','/media/vehicles/v/a.webp']);
  assert.deepEqual(car.fotos.map(f => [f.alt, f.thumbnail]), [
    ['Frente','/media/vehicles/v/b.webp?thumb=1'], ['Lateral','/media/vehicles/v/a.webp?thumb=1'],
  ]);
  assert.equal(car.imagemAlt,'Frente');
  assert.equal(car.garantiaMeses,undefined);
  assert.equal(car.emissoes,0);
  assert.equal(car.preco,0);
  assert.deepEqual(car.equipamento,['QA']);
  assert.throws(() => fromRow({...row,estado:'inválido'}));
});

test('Supabase configuration accepts public keys and local HTTP only on loopback', () => {
  const { supabaseConfig } = require('../src/lib/supabase/config.ts');
  const key = 'sb_publishable_fixture';
  assert.deepEqual(supabaseConfig('http://127.0.0.1:54321/',key),{url:'http://127.0.0.1:54321',key});
  for (const url of ['http://example.test','https://example.test/#fragment','https://user@example.test','https://example.test/rest']) {
    assert.throws(() => supabaseConfig(url,key));
  }
  assert.throws(() => supabaseConfig('https://example.test','private'));
  assert.throws(() => supabaseConfig('https://example.test',''));
});

test('Next rejects a non-publishable credential before compilation without echoing it', () => {
  const fixture = 'invalid-build-credential-for-test';
  const run = require('node:child_process').spawnSync(process.execPath, ['-e', "require('./next.config.js')"], {
    encoding:'utf8', env: { ...process.env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:fixture },
  });
  assert.notEqual(run.status,0);
  assert.match(run.stderr,/exige uma publishable key/);
  assert.ok(!run.stderr.includes(fixture));
});

test('administrative forms validate identifiers, publication, money, technical limits and equipment', () => {
  const {parseVehicle} = require('../src/lib/vehicle-form.ts');
  const form = new FormData();
  const base = {id:'28ca8a93-8826-473e-92c2-45ba5ec4be21',revision:'',marca:'Ensaio',modelo:'Técnico',
    ano:'2000',mes:'12',km:'0',preco:'12.34',cor:'Cinza',segmento:'QA',portas:'2',lugares:'2',combustivel:'Gasolina',caixa:'Manual',estado:'Disponível'};
  for(const [key,value] of Object.entries(base)) form.set(key,value);
  assert.equal(parseVehicle(form).fields.preco,12.34);
  assert.equal(parseVehicle(form).fields.publication,'draft');
  for(const [key,value] of Object.entries({id:'errado',revision:'inválido',publication:'published',preco:'1.234',mes:'13',km:'-1',estado:'invalid',equipment:'x'.repeat(101)})){
    form.set(key,value);assert.throws(()=>parseVehicle(form));form.delete(key);if(key in base)form.set(key,base[key]);
  }
});
