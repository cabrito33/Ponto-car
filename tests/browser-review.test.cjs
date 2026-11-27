// Optional review suite: Playwright is provided externally; no application dependency.
// Set PLAYWRIGHT_MODULE to its absolute module path and QA_OUTPUT to an artifact folder.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:3000';
const output = process.env.QA_OUTPUT || path.join(require('node:os').tmpdir(), 'pontocar-browser-results');
const results = { browser: '', origin, checks: [], console: [], pageErrors: [], failedRequests: [] };
const routes = ['/', '/stock', '/stock/mercedes-benz-c200-d-avantgarde-2015', '/stock/bmw-116-d-m-sport-2019', '/selecionadas', '/contactos', '/servicos', '/servicos/compramos-o-seu-carro', '/servicos/viatura-sob-encomenda', '/servicos/financiamento', '/sobre-nos', '/politica-de-privacidade', '/politica-de-cookies', '/termos-de-uso'];
let browser;
before(async () => {
  fs.mkdirSync(output, { recursive: true });
  browser = await chromium.launch({ headless: true });
  results.browser = browser.version();
});
after(async () => {
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
  await browser?.close();
});

async function session(width, run) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-PT', reducedMotion: 'reduce', hasTouch: width <= 390, isMobile: width <= 390 });
  // No external service receives test data, including popup navigations.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue()
    : route.fulfill({ contentType: 'text/html', body: '<p>External navigation intercepted by browser test.</p>' }));
  const page = await context.newPage();
  const errors = [], warnings = [], failed = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (['error', 'warning'].includes(msg.type())) warnings.push(`${msg.type()}: ${msg.text()}`); });
  page.on('requestfailed', req => { if (req.failure()?.errorText !== 'net::ERR_ABORTED') failed.push(`${req.url()}: ${req.failure()?.errorText}`); });
  page.on('response', response => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
  try {
    await run(page, context);
    assert.deepEqual(errors, [], 'uncaught JS / hydration errors');
    assert.deepEqual(warnings, [], 'console warnings/errors');
    assert.deepEqual(failed, [], 'failed resources');
  } finally {
    results.console.push(...warnings.map(message => ({ width, message })));
    results.pageErrors.push(...errors.map(message => ({ width, message })));
    results.failedRequests.push(...failed.map(message => ({ width, message })));
    await context.close();
  }
}

async function open(page, route) {
  const response = await page.goto(origin + route);
  assert.equal(response.status(), 200, route);
  await page.locator('h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
}

async function layout(page, width, name) {
  const size = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
  assert.ok(size.content <= size.viewport, `horizontal page overflow: ${name} ${JSON.stringify(size)}`);
  assert.equal(await page.locator('main').count(), 1);
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.getByRole('complementary', { name: 'Catálogo de demonstração' }).count(), 1);
  results.checks.push({ type: 'layout', width, route: name, ...size });
}

for (const width of [320, 390, 768, 1440]) {
  test(`routes, hydration, images and responsive layout at ${width}px`, async () => session(width, async page => {
    for (const route of routes) {
      await open(page, route);
      await layout(page, width, route);
      // Load lazy images before inspecting their natural size.
      for (const img of await page.locator('main img').all()) {
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(el => el.decode());
      }
      await page.evaluate(() => scrollTo(0, 0));
      const file = route === '/' ? 'home' : route.replaceAll('/', '-').slice(1);
      await page.screenshot({ path: path.join(output, `${width}-${file}.png`), animations: 'disabled' });
      if (['/servicos/viatura-sob-encomenda', '/servicos/financiamento'].includes(route)) {
        const section = page.locator('main .container > .grid').first();
        await section.screenshot({ path: path.join(output, `${width}-${file}-controls.png`), animations: 'disabled' });
      }
    }
  }));

  test(`order form: invalid input, boundaries and manual WhatsApp at ${width}px`, async () => session(width, async (page, context) => {
    await page.addInitScript(() => {
      window.__opened = [];
      const nativeOpen = window.open.bind(window);
      window.open = (...args) => {
        window.__opened.push(args[0]);
        return window.__blockPopup ? null : nativeOpen(...args);
      };
    });
    await open(page, '/servicos/viatura-sob-encomenda');
    const submit = page.getByRole('button', { name: 'Continuar no WhatsApp' });
    const opens = () => page.evaluate(() => window.__opened.length);
    await submit.click();
    assert.equal(await page.locator('#marca').evaluate(el => el.validity.valueMissing), true);
    assert.equal(await opens(), 0);
    for (const [id, value] of Object.entries({ marca: 'Teste', modelo: 'Exemplo', nome: 'Teste técnico', telefone: '000000000' })) await page.locator(`#${id}`).fill(value);
    const yearMax = await page.locator('#anoMin').getAttribute('max');
    const invalid = [['marca', '   '], ['modelo', '   '], ['nome', '   '], ['telefone', 'abc'], ['telefone', '12345678'], ['telefone', '1234567890123456'], ['anoMin', '1885'], ['anoMin', String(Number(yearMax) + 1)], ['anoMin', '2020.5'], ['orcamento', '-1'], ['orcamento', '0'], ['orcamento', '10000001'], ['orcamento', '1.5']];
    for (const [id, value] of invalid) {
      const input = page.locator(`#${id}`);
      const previous = await input.inputValue();
      await input.fill(value);
      await submit.click();
      assert.equal(await input.evaluate(el => el.validity.valid), false, `${id} rejects ${value}`);
      assert.equal(await opens(), 0, 'invalid data must not open WhatsApp');
      await input.fill(previous);
    }
    await page.locator('#anoMin').fill('1886');
    await page.locator('#orcamento').fill('1');
    await page.locator('#observacoes').fill('Ação & teste\nSem envio ao stand.');
    const popupEvent = context.waitForEvent('page');
    await submit.click();
    const popup = await popupEvent;
    await popup.waitForLoadState();
    await popup.close();
    assert.equal(await opens(), 1);
    assert.match(await page.getByRole('status').innerText(), /Não podemos confirmar/);
    const url = new URL(await page.getByRole('link', { name: 'abrir a mensagem preparada' }).getAttribute('href'));
    assert.equal(url.hostname, 'wa.me');
    assert.match(url.searchParams.get('text'), /Ação & teste\nSem envio ao stand\./);
    assert.equal(await page.locator('#nome').inputValue(), 'Teste técnico');
    // Upper bounds and simulated popup blocking must leave a usable fallback link.
    await page.locator('#anoMin').fill(yearMax);
    assert.equal(await page.getByRole('status').innerText(), '');
    await page.locator('#orcamento').fill('10000000');
    await page.locator('#telefone').fill('000000000000000');
    await page.evaluate(() => { window.__blockPopup = true; });
    await submit.click();
    assert.equal(await opens(), 2);
    assert.equal(await page.getByRole('link', { name: 'abrir a mensagem preparada' }).count(), 1);
    await page.locator('#anoMin').fill('');
    await page.locator('#orcamento').fill('');
    await submit.click();
    assert.equal(await opens(), 3, 'optional numeric fields can be empty');
    await layout(page, width, 'order-after-submit');
    results.checks.push({ type: 'order', width, invalidCases: invalid.length + 1, lowerAndUpperBounds: true, realPopupIntercepted: true, blockedPopupFallback: true, valuesPreserved: true });
  }));

  test(`finance: bounds, keyboard, full entry and recalculation at ${width}px`, async () => session(width, async page => {
    await open(page, '/servicos/financiamento');
    const price = page.getByRole('slider', { name: 'Valor da viatura' });
    const entry = page.getByRole('slider', { name: 'Entrada inicial' });
    const rate = page.getByRole('slider', { name: 'Taxa anual hipotética' });
    const capital = page.getByText('Valor a financiar:', { exact: true }).locator('..').locator('strong');
    const payment = page.getByText('Prestação indicativa (capital + juros)', { exact: true }).locator('..').locator('span').nth(1);
    const euro = async locator => Number((await locator.innerText()).replace(/[^0-9-]/g, ''));
    assert.equal(await euro(payment), 214, 'independent reference: 13500 principal, 8.5%, 84 months; display rounds to euros');
    assert.equal(await euro(capital), 13500);
    await entry.press('End');
    assert.equal(await entry.inputValue(), '15000');
    assert.equal(await euro(payment), 0);
    assert.equal(await euro(capital), 0);
    await price.press('Home');
    assert.equal(await price.inputValue(), '3000');
    assert.equal(await entry.inputValue(), '3000', 'entry follows reduced car value');
    assert.equal(await euro(capital), 0);
    await price.press('ArrowLeft');
    assert.equal(await price.inputValue(), '3000');
    await entry.press('Home');
    await entry.press('ArrowLeft');
    assert.equal(await entry.inputValue(), '0');
    for (const months of [24, 48, 84, 120]) {
      const button = page.getByRole('button', { name: `${months} meses`, exact: true });
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('button[aria-pressed="true"]').count(), 1);
      assert.ok(await euro(payment) > 0);
    }
    await price.press('End');
    await price.press('ArrowRight');
    assert.equal(await price.inputValue(), '60000');
    await entry.press('End');
    await entry.press('ArrowRight');
    assert.equal(await entry.inputValue(), '25000');
    assert.equal(await euro(capital), 35000);
    await rate.press('Home');
    await rate.press('ArrowLeft');
    assert.equal(await rate.inputValue(), '4');
    const low = await euro(payment);
    await rate.press('End');
    await rate.press('ArrowRight');
    assert.equal(await rate.inputValue(), '15');
    assert.ok(await euro(payment) > low);
    assert.equal(await page.locator('input:not([type="range"])').count(), 0, 'UI prevents blank, textual and out-of-range numeric input');
    assert.doesNotMatch(await page.locator('main').innerText(), /NaN|Infinity/);
    assert.match(await page.locator('main').innerText(), /O total não é o MTIC e não é calculada a TAEG/);
    const text = new URL(await page.getByRole('link', { name: 'Esclarecer no WhatsApp' }).getAttribute('href')).searchParams.get('text');
    assert.match(text, /Taxa anual hipotética: 15%/);
    assert.match(text, /sem encargos, TAEG ou MTIC/);
    await layout(page, width, 'finance-after-interaction');
    results.checks.push({ type: 'finance', width, fullEntry: true, reducedPriceClamp: true, rangeBounds: true, allTerms: true, indicativeDisclosure: true });
  }));
}

test('catalog search, selection, comparison and detail survive client navigation', async () => session(390, async page => {
  await open(page, '/stock');
  await page.getByLabel('Modelo', {exact:true}).fill('C200');
  const cards = page.locator('article');
  await page.waitForFunction(() => document.querySelectorAll('article').length === 1);
  await cards.getByRole('button',{name:/aos favoritos/}).click();
  await cards.getByRole('button',{name:/^Comparar /}).click();
  await page.getByLabel('Modelo', {exact:true}).fill('Astra');
  await cards.getByRole('button',{name:/^Comparar Opel/}).click();
  await cards.getByRole('link',{name:'Ver favoritos e comparação'}).click();
  await page.getByRole('heading',{name:'Comparação (2/3)'}).waitFor();
  await page.getByRole('heading',{name:'Favoritos (1)'}).waitFor();
  await page.getByRole('table').getByRole('link',{name:/Opel/}).click();
  await page.getByRole('heading',{level:1,name:'Opel Astra'}).waitFor();
}));
test('photo gallery dialog restores focus and handles Escape',async()=>{
 await session(390,async(page)=>{
  await page.goto(origin+'/stock/mercedes-benz-c200-d-avantgarde-2015');
  const open=page.getByRole('button',{name:'Ampliar fotografia'});
  await open.click({timeout:3000});
  await page.getByRole('dialog',{name:'Fotografias da viatura'}).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(),0);
  assert.equal(await open.evaluate(el=>el===document.activeElement),true);
 });
});
