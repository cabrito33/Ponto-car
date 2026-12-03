const assert = require('node:assert/strict');
const fs = require('node:fs');
const sharp = require('sharp');
const { galleryBrowser, checkLayout } = require('./photo-gallery-browser.cjs');

const staging = '**/storage/v1/object/vehicle-staging/**';
const operations = '**/fotos/operacoes';

async function bounded(promise, description) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo excedido para ' + description)), 20_000);
  });
  try { return await Promise.race([promise, timeout]); }
  finally { clearTimeout(timer); }
}

async function fixture(name, color) {
  const buffer = await sharp({ create: { width: 900, height: 600, channels: 3, background: color } }).jpeg().toBuffer();
  return { name: name + '.jpg', mimeType: 'image/jpeg', buffer };
}

function watch(page, expectedNetworkErrors) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => {
    if (message.type() !== 'error' && !/hydrat/i.test(message.text())) return;
    const url = message.location().url;
    if (/^Failed to load resource/.test(message.text()) && expectedNetworkErrors.delete(url)) return;
    errors.push(message.text());
  });
  return errors;
}

module.exports = async function photoManagerBrowser({ browser, owner, site, account, id, slug }) {
  const edit = site + '/admin/viaturas/' + id + '/editar';
  const api = site + '/admin/viaturas/' + id + '/fotos';
  const context = await browser.newContext({ locale: 'pt-PT', reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const expectedNetworkErrors = new Set();
  const errors = watch(page, expectedNetworkErrors);
  const visitor = await browser.newPage({ locale: 'pt-PT', reducedMotion: 'reduce' });
  const publicErrors = watch(visitor, new Set());
  const fileInput = page.getByLabel('Selecionar fotografias para carregar');
  const cards = page.locator('.admin-photo-card');
  const queueRow = file => page.locator('.admin-queue-list li').filter({ hasText: file.name });
  const expectDone = file => queueRow(file).getByText('Concluída', { exact: true }).waitFor({ timeout: 60_000 });
  const snapshot = async () => {
    const result = await page.request.get(api);
    assert.ok(result.ok());
    return result.json();
  };
  const request = async body => {
    const result = await page.request.post(api + '/operacoes', { data: body, headers: { Origin: site } });
    assert.ok(result.ok(), 'Consulta do estado da operação');
    return result.json();
  };
  try {
    await page.goto(site + '/admin/login');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Palavra-passe').fill(account.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(site + '/admin');
    await page.goto(edit);
    await page.getByRole('button', { name: 'Guardar alterações' }).waitFor();
    await page.locator('[name=cor]').fill('Cor local por guardar');
    const before = await snapshot();
    const files = await Promise.all(['#334155', '#94a3b8', '#be123c'].map((color, i) => fixture('vista-' + i, color)));

    // Two distinct selections share the same two transfer lanes.
    const release = Promise.withResolvers();
    const inFlight = Promise.withResolvers();
    let active = 0, maximum = 0;
    const paths = [];
    await page.route(staging, async route => {
      if (route.request().method() !== 'POST') return route.continue();
      active++;
      maximum = Math.max(maximum, active);
      paths.push(route.request().url());
      if (active === 2) inFlight.resolve();
      try {
        await release.promise;
        const response = await route.fetch();
        await route.fulfill({ response });
      } finally { active--; }
    });
    try {
      await fileInput.setInputFiles(files.slice(0, 2));
      await fileInput.setInputFiles(files.slice(2));
      await page.getByText('3 / 30 fotografias', { exact: true }).waitFor();
      await page.waitForFunction(() => document.querySelectorAll('.admin-queue-list progress').length === 2);
      await bounded(inFlight.promise, 'duas transferências simultâneas');
    } finally { release.resolve(); }
    await Promise.all(files.map(expectDone));
    await page.unroute(staging);
    assert.equal(maximum, 2);
    assert.equal(new Set(paths).size, 3);
    const added = await snapshot();
    assert.equal(added.images.length, 3);
    assert.ok(added.revision > before.revision);
    assert.equal(await page.locator('[name=revision]').inputValue(), String(added.revision));
    assert.equal(await page.locator('[name=cor]').inputValue(), 'Cor local por guardar');

    // Cancel after the server reserved the path but before the reserve reply arrives.
    const cancelFile = await fixture('cancelar-na-reserva', '#eab308');
    const reserveStarted = Promise.withResolvers(), returnReserve = Promise.withResolvers();
    await page.route(operations, async route => {
      const body = route.request().postDataJSON();
      if (body.action !== 'reserve') return route.continue();
      const response = await route.fetch();
      reserveStarted.resolve(body.operationId);
      await returnReserve.promise;
      await route.fulfill({ response });
    });
    await fileInput.setInputFiles(cancelFile);
    const cancelId = await bounded(reserveStarted.promise, 'reserva pendente');
    try {
      await queueRow(cancelFile).getByRole('button', { name: 'Cancelar' }).click();
      await queueRow(cancelFile).getByText('A confirmar cancelamento…').waitFor();
    } finally { returnReserve.resolve(); }
    await queueRow(cancelFile).getByText('Cancelada', { exact: true }).waitFor();
    assert.equal((await request({ action: 'status', operationId: cancelId })).operation.state, 'cancelled');
    await page.unroute(operations);

    // Storage stores the bytes but the browser loses the HTTP response.
    const lost = await fixture('resposta-perdida', '#4d7c0f');
    const lostPaths = [];
    await page.route(staging, async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const result = await route.fetch();
      assert.ok(result.ok(), 'O original chegou ao Storage antes da falha de ligação');
      lostPaths.push(route.request().url());
      expectedNetworkErrors.add(route.request().url());
      await route.abort('failed');
    });
    await fileInput.setInputFiles(lost);
    await queueRow(lost).getByRole('button', { name: 'Tentar novamente' }).click();
    await expectDone(lost);
    assert.equal(lostPaths.length, 1, 'A retoma processa o objeto reservado sem reenviar bytes');
    const lostId = new URL(lostPaths[0]).pathname.split('/').at(-2);
    assert.equal((await request({ action: 'status', operationId: lostId })).operation.state, 'ready');
    await page.unroute(staging);

    // Reload between the successful upload and the first POST to process.
    const resumed = await fixture('retomar-apos-recarga', '#155e75');
    let interruptedId;
    await page.route(operations, async route => {
      const body = route.request().postDataJSON();
      if (body.action !== 'process') return route.continue();
      interruptedId = body.operationId;
      expectedNetworkErrors.add(route.request().url());
      await route.abort('failed');
    });
    await fileInput.setInputFiles(resumed);
    await queueRow(resumed).getByRole('alert').waitFor();
    await page.unroute(operations);
    assert.equal((await request({ action: 'status', operationId: interruptedId })).operation.state, 'reserved');
    await page.reload();
    await page.getByRole('button', { name: 'Retomar processamento' }).click();
    await page.getByText('Operação pendente concluída.', { exact: true }).waitFor();
    assert.equal((await request({ action: 'status', operationId: interruptedId })).operation.state, 'ready');
    assert.equal((await snapshot()).images.length, 5);

    const second = cards.nth(1);
    const coverId = (await second.locator('.admin-photo-img').getAttribute('src')).split('/').at(-1).split('?')[0];
    const coverAlt = 'Vista dianteira · ensaio do catálogo';
    await second.getByRole('textbox').fill(coverAlt);
    await second.getByRole('button', { name: 'Principal', exact: true }).click();
    await second.getByRole('button', { name: /para trás/ }).press('Enter');
    assert.equal(await cards.first().getByRole('textbox').inputValue(), coverAlt);
    assert.ok(await cards.first().getByRole('button', { name: /^Remover/ }).isDisabled());
    assert.ok(await fileInput.isDisabled());
    await page.getByRole('button', { name: 'Guardar ordem, principal e legendas' }).click();
    await page.getByText('Ordem, capa e textos alternativos guardados.').waitFor();
    const ordered = await snapshot();
    assert.equal(ordered.images[0].id, coverId);
    assert.equal(ordered.images[0].is_primary, true);
    assert.equal(ordered.images[0].alt, coverAlt);
    await page.getByRole('button', { name: 'Publicar prontas (5)' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.admin-gallery-grid .state-published').length === 5, null, { timeout: 90_000 });
    assert.ok((await snapshot()).images.every(image => image.photo_state === 'published'));

    fs.mkdirSync('admin-capturas', { recursive: true });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await fileInput.focus();
      // Enter via Tab so :focus-visible uses keyboard modality.
      await fileInput.press('Shift+Tab');
      await page.keyboard.press('Tab');
      assert.ok(await fileInput.evaluate(el => el === document.activeElement && getComputedStyle(el.nextElementSibling).outlineStyle !== 'none'));
      await checkLayout(page);
      await page.locator('.admin-dropzone').scrollIntoViewIfNeeded();
      await page.screenshot({ path: 'admin-capturas/' + width + '-gestor-fotografias.png' });
      const open = cards.first().getByRole('button', { name: 'Ampliar' });
      await open.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Pré-visualização da fotografia' });
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(el => el.matches(':modal') && el.contains(document.activeElement)));
      await dialog.locator('img').evaluate(el => el.decode());
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.ok(await open.evaluate(el => document.activeElement === el));
    }
    await galleryBrowser(visitor, site + '/stock/' + slug, 5, 'admin-capturas', coverAlt);
    await visitor.goto(site + '/stock');
    const card = visitor.getByRole('article').filter({ has: visitor.getByRole('link', { name: 'Ver viatura', exact: true }).and(visitor.locator('[href="/stock/' + slug + '"]')) });
    const expectedThumb = site + '/media/vehicles/' + id + '/' + coverId + '.webp?thumb=1';
    assert.equal(await card.getByAltText(coverAlt).getAttribute('src'), expectedThumb);
    await card.getByRole('button', { name: /^Comparar/ }).click();
    await card.getByRole('button', { name: /aos favoritos/ }).click();
    await card.getByRole('link', { name: 'Ver favoritos e comparação' }).click();
    await visitor.waitForURL(site + '/selecionadas');
    assert.equal(await visitor.locator('thead').getByAltText(coverAlt).getAttribute('src'), expectedThumb);
    assert.equal(await visitor.getByRole('article').getByAltText(coverAlt).getAttribute('src'), expectedThumb);

    // The other signed-in session commits a vehicle field while this gallery has a draft.
    await page.locator('[name=cor]').fill('Cor da sessão desatualizada');
    await cards.first().getByRole('textbox').fill('Legenda local por guardar');
    const base = await page.locator('[name=revision]').inputValue();
    await owner.reload();
    await owner.locator('[name=cor]').fill('Verde confirmado');
    await Promise.all([owner.waitForEvent('load'), owner.getByRole('button', { name: 'Guardar alterações' }).click()]);
    expectedNetworkErrors.add(api + '/operacoes');
    await page.getByRole('button', { name: 'Guardar ordem, principal e legendas' }).click();
    await page.getByText(/A viatura foi alterada noutra sessão/).waitFor();
    assert.equal(await cards.first().getByRole('textbox').inputValue(), 'Legenda local por guardar');
    assert.ok(await page.getByRole('button', { name: /Atualizar apenas fotografias/ }).isDisabled());
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Descartar alterações da galeria' }).click();
    await Promise.all([page.waitForResponse(r => r.url() === api && r.status() === 200), page.getByRole('button', { name: /Atualizar apenas fotografias/ }).click()]);
    assert.equal(await page.locator('[name=cor]').inputValue(), 'Cor da sessão desatualizada');
    assert.equal(await page.locator('[name=revision]').inputValue(), base);
    assert.ok(await page.getByRole('button', { name: 'Guardar alterações' }).isDisabled());
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Recarregar ficha completa' }).click()]);
    assert.equal(await page.locator('[name=cor]').inputValue(), 'Verde confirmado');

    // Reproduce a concurrent vehicle save between the gallery commit and its read-back.
    const previous = await page.locator('[name=revision]').inputValue();
    await page.locator('[name=cor]').fill('Cor local ainda pendente');
    await cards.first().getByRole('textbox').fill('Legenda gravada antes da edição concorrente');
    await page.route(operations, async route => {
      if (route.request().postDataJSON().action !== 'edit_gallery') return route.continue();
      const result = await route.fetch();
      const mutation = await result.json();
      assert.equal(mutation.revision, mutation.mutationRevision);
      await owner.reload();
      await owner.locator('[name=cor]').fill('Azul confirmado');
      await Promise.all([owner.waitForEvent('load'), owner.getByRole('button', { name: 'Guardar alterações' }).click()]);
      const later = await snapshot();
      assert.ok(later.revision > mutation.mutationRevision);
      await route.fulfill({ response: result, json: { ...mutation, ...later } });
    });
    await page.getByRole('button', { name: 'Guardar ordem, principal e legendas' }).click();
    await page.getByText(/A viatura foi alterada noutra sessão/).waitFor();
    await page.unroute(operations);
    assert.equal(await page.locator('[name=cor]').inputValue(), 'Cor local ainda pendente');
    assert.equal(await page.locator('[name=revision]').inputValue(), previous);
    assert.ok(await page.getByRole('button', { name: 'Guardar alterações' }).isDisabled());
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Recarregar ficha completa' }).click()]);
    assert.equal(await page.locator('[name=cor]').inputValue(), 'Azul confirmado');

    const last = cards.last();
    await last.getByRole('button', { name: 'Retirar publicação' }).click();
    await last.getByText('Rascunho validado', { exact: true }).waitFor();
    await last.getByRole('button', { name: /^Remover/ }).click();
    await last.getByRole('button', { name: 'Cancelar' }).click();
    assert.equal(await cards.count(), 5);
    await last.getByRole('button', { name: /^Remover/ }).click();
    await last.getByRole('button', { name: 'Confirmar remoção' }).click();
    await page.getByText('Fotografia removida da ficha.').waitFor();
    assert.equal((await snapshot()).images.length, 4);
    await require('./photo-reconcile-browser.cjs')(page, site);
    assert.deepEqual(errors, []);
    assert.deepEqual(publicErrors, []);
    await owner.reload();
  } finally {
    await context.close();
    await visitor.close();
  }
};
