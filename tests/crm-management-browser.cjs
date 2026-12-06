const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');

module.exports = async function crmManagementBrowser({ page, site, sql, staffId, make, key, authAdmin, ok, codeAt, avoidClockEdge }) {
  const marker = randomUUID();
  const email = 'gestao-' + marker + '@example.invalid';
  const base = site + '/admin/crm';
  const api = '**/admin/crm/api/operacoes';
  const [accept, acceptNew, reject] = Array.from({ length: 3 }, () => randomUUID());
  let secondAdmin;
  const fixtureVehicle = randomUUID();
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
  const request = id => base + '/pedidos/' + id;
  const newLabel = 'Cliente QA';
  async function fit(view) {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        view + ' overflow at ' + width + 'px');
    }
  }

  try {
    sql("insert into public.vehicles (id,slug,marca,modelo,ano,mes,km,preco,cor,segmento,portas,lugares,combustivel,caixa)" +
      " values ('" + fixtureVehicle + "','gestao-" + marker + "','QA','Gestão',2020,1,100,100,'Branco','QA',2,2,'Gasolina','Manual');");
    await page.goto(base + '/contactos/novo');
    await heading('Novo cliente');
    await fit('Novo cliente');
    const name = page.getByRole('textbox', { name: 'Nome', exact: true });
    const check = page.getByRole('button', { name: 'Pesquisar duplicados', exact: true });
    await name.focus();
    await page.keyboard.type(newLabel);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.type), 'email');
    await page.keyboard.type(email);
    await check.focus();
    await page.keyboard.press('Enter');
    await page.getByText('Nenhum canal coincidente encontrado.', { exact: true }).waitFor();
    assert.ok(!decodeURIComponent(page.url()).includes(email));
    const create = 'Criar cliente e oportunidade';
    let originalBody;
    await page.route(api, async route => {
      originalBody = route.request().postDataJSON();
      const committed = await route.fetch();
      assert.equal(committed.status(), 200);
      await route.abort();
    }, { times: 1 });
    await click(create);
    await page.getByRole('button', { name: 'Repetir o pedido' }).waitFor();
    assert.ok(await page.getByRole('button', { name: create }).isDisabled());
    const replay = page.waitForRequest(req => req.url().endsWith('/api/operacoes'));
    await click('Repetir o pedido');
    assert.deepEqual((await replay).postDataJSON(), originalBody);
    await heading('Ficha do cliente');
    const contactUrl = page.url();
    const contact = new URL(contactUrl).pathname.split('/').at(-1);
    assert.match(contact, /^[0-9a-f-]{36}$/);
    assert.equal(sql("select count(*) from public.crm_contact_points where normalized_value='" + email + "'"), '1');
    await fit('Ficha do cliente');

    await page.goto(base + '/contactos/novo');
    await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Cliente QA partilhado');
    await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email);
    await click('Pesquisar duplicados');
    await page.getByText('Possíveis duplicados', { exact: true }).waitFor();
    assert.ok(await page.getByRole('button', { name: create }).isDisabled());
    await page.getByRole('checkbox', { name: /partilhar o canal/ }).check();
    await click(create);
    await heading('Ficha do cliente');
    assert.equal(sql("select count(*) from public.crm_contact_points where normalized_value='" + email + "'"), '2');

    await page.goto(contactUrl);
    const edit = page.getByRole('region', { name: 'Dados guardados' });
    await edit.getByRole('heading', { name: newLabel }).waitFor();
    await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Rascunho QA');
    await page.getByRole('textbox', { name: 'Telefone', exact: true }).fill('+351912347890');

    const secondEmail = 'admin-gestao-' + marker + '@example.invalid';
    const password = randomBytes(32).toString('hex');
    const { user } = ok(await authAdmin.createUser({ email: secondEmail, password, email_confirm: true }));
    secondAdmin = user.id;
    assert.match(secondAdmin, /^[0-9a-f-]{36}$/);
    sql("insert into public.staff_profiles(id,name,role,active) values ('" + secondAdmin + "','QA Gestão','admin',true)");
    const second = make(key);
    ok(await second.auth.signInWithPassword({ email: secondEmail, password }));
    ok(await second.rpc('crm_mfa_attempt', { p_operation: 'enroll' }));
    const enroll = ok(await second.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Ponto Car CRM' }));
    ok(await second.rpc('crm_mfa_attempt', { p_operation: 'verify' }));
    await avoidClockEdge();
    const code = codeAt(enroll.totp.secret, Math.floor(Date.now() / 30000));
    const verification = await second.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
    assert.ok(!verification.error, 'second real TOTP verification');
    assert.equal(ok(await second.rpc('crm_mfa_finish')), true);
    assert.equal(ok(await second.rpc('crm_mfa_status')).state, 'ready');
    const baseRevision = Number(sql("select revision from public.crm_contacts where id='" + contact + "'"));
    ok(await second.rpc('crm_edit_contact', {
      p_contact_id: contact, p_expected_revision: baseRevision, p_name: 'Outra sessão QA',
      p_email: email, p_phone: null, p_allow_shared: false,
    }));

    await click('Guardar cliente');
    await page.getByText(/Outro utilizador alterou/).waitFor();
    await click('Atualizar dados guardados');
    await edit.getByRole('heading', { name: 'Outra sessão QA' }).waitFor();
    assert.equal(await page.getByRole('textbox', { name: 'Nome', exact: true }).inputValue(), 'Rascunho QA');
    await click('Usar a revisão atual e manter o rascunho');
    await click('Guardar cliente');
    await edit.getByRole('heading', { name: 'Rascunho QA' }).waitFor();
    await edit.getByText('+351912347890', { exact: true }).waitFor();

    await click('Criar oportunidade');
    await page.getByText(/Já existe uma oportunidade aberta equivalente/).waitFor();
    await page.getByRole('checkbox', { name: /outra oportunidade equivalente/ }).check();
    await click('Criar oportunidade');
    await heading('Ficha da oportunidade');
    const opportunity = new URL(page.url()).pathname.split('/').at(-1);
    assert.match(opportunity, /^[0-9a-f-]{36}$/);
    await heading('Editar oportunidade');
    const vehicleField = page.getByRole('combobox', { name: 'Viatura', exact: true });
    await vehicleField.selectOption(fixtureVehicle);
    await page.getByLabel('Responsável', { exact: true }).selectOption('self');
    await click('Guardar oportunidade');
    await page.getByRole('region', { name: 'Dados guardados' }).getByText('Fixture TOTP', { exact: true }).waitFor();
    assert.equal(sql("select owner_id from public.crm_opportunities where id='" + opportunity + "'"), staffId);
    assert.equal(sql("select vehicle_id from public.crm_opportunities where id='" + opportunity + "'"), fixtureVehicle);
    await fit('Ficha da oportunidade');

    await page.getByLabel('Responsável', { exact: true }).first().selectOption('other');
    const assignee = page.getByLabel('Administrador elegível', { exact: true });
    await assignee.selectOption({ label: 'QA Gestão' });
    assert.equal(await assignee.locator('option[value="' + secondAdmin + '"]').count(), 1);
    await click('Guardar oportunidade');
    await page.getByRole('region', { name: 'Dados guardados' }).getByText('QA Gestão', { exact: true }).waitFor();
    assert.equal(sql("select owner_id from public.crm_opportunities where id='" + opportunity + "'"), secondAdmin);
    sql("update public.staff_profiles set active=false where id='" + secondAdmin + "'");
    await page.reload();
    await page.getByText('Responsável já não elegível', { exact: true }).waitFor();
    await click('Guardar oportunidade');
    await page.getByText(/O responsável escolhido já não está elegível/).waitFor();
    sql("update public.staff_profiles set active=true where id='" + secondAdmin + "'");

    const task = 'Tarefa com responsável QA';
    const tasks = page.getByRole('region', { name: 'Tarefas', exact: true });
    await tasks.getByLabel('Título da tarefa', { exact: true }).fill(task);
    await tasks.getByLabel('Responsável', { exact: true }).selectOption('other');
    await tasks.getByLabel('Administrador elegível', { exact: true }).selectOption({ label: 'QA Gestão' });
    await click('Criar tarefa');
    const card = tasks.getByRole('listitem').filter({ hasText: task });
    await card.getByText(/Responsável: QA Gestão/).waitFor();
    await card.getByRole('button', { name: 'Editar tarefa', exact: true }).click();
    await card.getByLabel('Responsável', { exact: true }).selectOption('other');
    await card.getByLabel('Administrador elegível', { exact: true }).selectOption({ label: 'Fixture TOTP' });
    await card.getByRole('button', { name: 'Guardar tarefa', exact: true }).click();
    await card.getByText(/Responsável: Fixture TOTP/).waitFor();

    const newRequestEmail = 'pedido-novo-' + marker + '@example.invalid';
    sql("insert into public.crm_requests(id,kind,origin,entry_point,submitted_name,submitted_email,message) values" +
      " ('" + accept + "','general','site','contact','Pedido QA associado','" + email + "','Mensagem QA')," +
      " ('" + reject + "','trade_in','site','trade_in','Pedido QA a rejeitar','" + email + "','Mensagem QA rejeitar');" +
      "insert into public.crm_requests(id,kind,origin,entry_point,vehicle_id,vehicle_label,submitted_name,submitted_email) values" +
      " ('" + acceptNew + "','test_drive','site','vehicle','" + fixtureVehicle + "','Viatura QA','Pedido QA novo','" + newRequestEmail + "');" +
      "insert into public.crm_trade_ins(request_id,make,model,year,mileage_km) values ('" + reject + "','Marca QA','Modelo QA',2020,61000);" +
      "insert into public.crm_test_drives(request_id,preferred_from,preferred_until) values ('" + acceptNew + "','2040-06-11T09:00Z','2040-06-11T10:00Z');");

    await page.goto(request(accept));
    await heading('Ficha do pedido');
    await page.getByText('Mensagem QA', { exact: true }).waitFor();
    await fit('Ficha do pedido');
    assert.ok(await page.getByRole('button', { name: 'Aceitar pedido' }).isDisabled());
    await page.getByLabel('Cliente', { exact: true }).selectOption(contact);
    await page.getByLabel('Oportunidade', { exact: true }).selectOption(opportunity);
    await click('Aceitar pedido');
    await page.getByRole('link', { name: 'Consultar oportunidade associada' }).waitFor();
    assert.equal(await page.getByText('Mensagem QA', { exact: true }).count(), 0);
    assert.equal(sql("select opportunity_id from public.crm_requests where id='" + accept + "'"), opportunity);

    await page.goto(request(acceptNew));
    await heading('Preferência para o test-drive');
    await click('Aceitar pedido');
    await page.getByRole('link', { name: 'Consultar oportunidade associada' }).waitFor();
    assert.equal(sql("select count(*) from public.crm_contact_points where normalized_value='" + newRequestEmail + "'"), '1');

    await page.goto(request(reject));
    await heading('Dados da retoma');
    await page.getByLabel('Decisão', { exact: true }).selectOption('reject');
    assert.ok(await page.getByRole('button', { name: 'Rejeitar pedido' }).isDisabled());
    await page.getByRole('checkbox', { name: /Confirmo a rejeição/ }).check();
    await click('Rejeitar pedido');
    await page.getByText('Rejeitado', { exact: true }).waitFor();
    assert.equal(sql("select count(*) from public.crm_trade_ins where request_id='" + reject + "'"), '0');

    sql("insert into private.crm_request_holds (request_id,case_ref,review_at) values ('" + accept + "','QA',now())");
    try {
      assert.deepEqual(ok(await second.from('crm_requests').select('id').eq('id', accept)), []);
      assert.deepEqual(ok(await second.from('crm_opportunities').select('id').eq('id', opportunity)), []);
      assert.deepEqual(ok(await second.from('crm_interactions').select('id').eq('opportunity_id', opportunity)), []);
      assert.deepEqual(ok(await second.from('crm_tasks').select('id').eq('opportunity_id', opportunity)), []);
      assert.deepEqual(ok(await second.from('crm_events').select('id').eq('opportunity_id', opportunity)), []);
      assert.equal((await second.rpc('crm_accept_request', {
        p_request_id: accept, p_contact_id: contact, p_opportunity_id: opportunity, p_allow_shared: false,
      })).error?.code, '55000');
      await page.goto(request(accept));
      assert.equal(await page.getByRole('heading', { name: 'Ficha do pedido', exact: true }).count(), 0);
      await page.goto(base + '/oportunidades/' + opportunity);
      assert.equal(await page.getByRole('heading', { name: 'Ficha da oportunidade', exact: true }).count(), 0);
    } finally {
      sql("delete from private.crm_request_holds where request_id='" + accept + "'");
    }

    await page.goto(contactUrl);
    await heading('Ficha do cliente');
    const csrf = await page.context().request.post(base + '/api/operacoes', {
      headers: { origin: 'https://outro.example.invalid' },
      data: { action: 'find', email, phone: '' },
    });
    assert.equal(csrf.status(), 403);
    sql("update public.staff_profiles set active=false where id='" + staffId + "';");
    await click('Guardar cliente');
    await page.getByText(/O acesso ao CRM foi recusado/).waitFor();
    assert.equal(await page.getByText(email, { exact: true }).count(), 0);
    assert.equal(await page.getByRole('textbox', { name: 'Email', exact: true }).count(), 0);
  } finally {
    sql("update public.staff_profiles set active=true where id='" + staffId + "';" +
      "delete from public.crm_requests where id in ('" + accept + "','" + acceptNew + "','" + reject + "');" +
      "delete from public.crm_contacts where id in (select contact_id from public.crm_contact_points where normalized_value in ('" +
      email + "','pedido-novo-" + marker + "@example.invalid'));" +
      "delete from public.vehicles where id='" + fixtureVehicle + "';");
    if (secondAdmin) ok(await authAdmin.deleteUser(secondAdmin));
  }
};
