const assert = require('node:assert/strict');
const { checkLayout } = require('./photo-gallery-browser.cjs');

module.exports = async function reconcileBrowser(page, site) {
  await page.goto(site + '/admin/reconciliacao');
  const refresh = page.getByRole('button', { name: /Atualizar simulação/ });
  await refresh.click();
  await page.getByText('Simulação (dry-run) atualizada.', { exact: false }).waitFor();

  // Exercise pagination and a failed post-cleanup refresh with fabricated diagnostics.
  // Only the real dry-run above reaches the service.
  const api = '**/admin/reconciliacao/api*';
  const candidates = Array.from({ length: 51 }, (_, i) => ({
    cursor: 'cursor-' + i, bucket: 'vehicle-staging', path: 'teste/' + 'x'.repeat(128) + '/' + i,
  }));
  const next = { candidates: 'cursor-49', cleanup: null, missing: null, operations: null };
  let submitted;
  await page.route(api, async route => {
    if (route.request().method() === 'POST') {
      submitted = route.request().postDataJSON();
      return route.fulfill({ json: {
        outcomes: submitted.items.map(item => ({ ...item, status: 'completed' })),
        report: null, reportError: 'Atualização do diagnóstico indisponível no ensaio.',
      } });
    }
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    if (cursor) assert.deepEqual(JSON.parse(cursor), next);
    await route.fulfill({ json: {
      candidates: cursor ? candidates.slice(50) : candidates.slice(0, 50),
      cleanup: [], operations: [], missing: [], truncated: !cursor, next: cursor ? null : next,
    } });
  });
  await refresh.click();
  await page.getByRole('button', { name: 'Carregar página seguinte' }).click();
  await page.getByText('Objetos órfãos elegíveis (51)').waitFor();
  await page.getByRole('button', { name: /Selecionar elegíveis/ }).click();
  const boxes = page.locator('.admin-reconcile').getByRole('checkbox');
  assert.ok(await boxes.last().isDisabled());
  await boxes.first().uncheck();
  await boxes.last().check();
  await page.getByText('Atingiu o limite de 50 objetos por limpeza.').waitFor();
  await page.getByRole('button', { name: 'Limpar selecionados (50)' }).click();
  await page.getByRole('button', { name: 'Confirmar eliminação controlada' }).click();
  await page.getByRole('alert').filter({ hasText: 'Atualização do diagnóstico indisponível no ensaio.' }).waitFor();
  assert.equal(submitted.confirm, true);
  assert.deepEqual(submitted.items.map(item => item.path), candidates.slice(1).map(item => item.path));
  assert.equal(await page.getByText('Eliminado pela Storage API', { exact: true }).count(), 50);
  assert.equal(await boxes.count(), 1);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await checkLayout(page);
  }
  await page.unroute(api);
};
