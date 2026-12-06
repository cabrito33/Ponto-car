const { test } = require('node:test');
const assert = require('node:assert/strict');
const { demoCars } = require('../src/lib/catalog/demo.ts');

const origin = process.env.TEST_ORIGIN || 'http://localhost:3000';
test('public CRM intake is disabled in demo mode', async () => {
  const response = await fetch(new URL('/api/crm/pedidos', origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'general', name: 'QA', email: 'demo@example.invalid' }),
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).code, 'disabled');
  assert.match(response.headers.get('cache-control'), /no-store/);
});
const routes = ['/', '/stock', '/contactos', '/servicos', '/servicos/financiamento', '/servicos/compramos-o-seu-carro', '/servicos/viatura-sob-encomenda', '/sobre-nos', '/termos-de-uso', '/politica-de-privacidade', '/politica-de-cookies', '/selecionadas', '/stock/bmw-116-d-m-sport-2019'];
routes.push(...demoCars.map(car => '/stock/' + car.slug).filter(route => !routes.includes(route)));

test('built pages: status, noindex, canonical, semantic landmarks, internal links and images', async () => {
  const assets = new Set();
  const links = new Set();
  for (const path of routes) {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /name="robots" content="noindex, nofollow"/, path);
    assert.match(html, /rel="canonical"/, path);
    assert.match(html, /property="og:image"/, path);
    assert.equal((html.match(/<main[\s>]/g) || []).length, 1, path);
    assert.equal((html.match(/<aside aria-label="Catálogo de demonstração"/g) || []).length, 1, `single demo notice: ${path}`);
    if (path === '/') {
      assert.match(html, /catálogo de demonstração/);
      assert.ok(!/Em stock em Amadora|Recém-chegados ao Stand|quilometragem autênticos|Garantia incluída/.test(html));
    }
    // useSearchParams renders the stock heading after hydration (tested in-browser).
    if (path === '/stock') assert.match(html, /A carregar stock de viaturas/, path);
    else assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, path);
    assert.ok(!html.includes('<iframe'), path);
    for (const match of html.matchAll(/<a[^>]+href="(\/[^"#]*)"/g)) links.add(match[1].replaceAll('&amp;', '&'));
    for (const match of html.matchAll(/<img[^>]+src="([^"]+)"/g)) assets.add(match[1].replaceAll('&amp;', '&'));
  }
  for (const path of [...links, ...assets]) {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 200, path);
    await response.arrayBuffer();
  }
});

test('crawler routes exclude fictional inventory; generated OG image and 404 work', async () => {
  const robots = await fetch(new URL('/robots.txt', origin));
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Allow: \//);
  const sitemap = await fetch(new URL('/sitemap.xml', origin));
  assert.equal(sitemap.status, 200);
  assert.ok(!(await sitemap.text()).includes('<loc>'));
  const image = await fetch(new URL('/opengraph.png', origin));
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type'), /image\/png/);
  assert.equal((await fetch(new URL('/stock/does-not-exist', origin))).status, 404);
});
