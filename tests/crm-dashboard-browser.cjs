const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async function crmDashboardBrowser(page, site, client, sql, staffId) {
  const special = 'Ana %_\\ "Especial"';
  const suffix = randomUUID();
  const email = 'search-' + suffix + '@example.invalid';
  const batch = 'Paginação ' + suffix;
  const [pending, past, future, requested, lost] = Array.from({ length: 5 }, () => randomUUID());
  const fixture = await client.rpc('crm_create_manual', {
    p_operation_id: randomUUID(), p_name: special, p_email: email,
    p_phone: '+351912341234', p_origin: 'site', p_vehicle_id: null, p_allow_shared: false,
  });
  assert.ifError(fixture.error);
  const { contact_id: contact, opportunity_id: opportunity } = fixture.data;
  assert.match(contact, /^[a-f0-9-]{36}$/);
  assert.match(opportunity, /^[a-f0-9-]{36}$/);

  const search = async (term, expected) => {
    const input = page.getByRole('searchbox');
    await input.fill(term);
    await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
    await page.getByText(expected, { exact: true }).waitFor();
    assert.ok(!decodeURIComponent(page.url()).includes(term));
  };
  const nav = () => page.getByRole('navigation', { name: 'CRM', exact: true });
  const expectWidth = async (view) => {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        view + ' overflow at ' + width + 'px');
    }
  };

  try {
    sql("insert into public.crm_contacts(name) select '" + batch + " ' || i from generate_series(1,207) i;" +
      "update public.crm_opportunities set vehicle_label='Viatura QA Azul' where id='" + opportunity + "';" +
      "insert into public.crm_opportunities(id,contact_id,origin,stage,vehicle_label,closed_at,loss_reason) values" +
      " ('" + lost + "','" + contact + "','phone','lost','Viatura QA Perdida',now(),'no_interest');" +
      "insert into public.crm_requests(id,kind,origin,entry_point,submitted_name,submitted_email,vehicle_label) values" +
      " ('" + pending + "','vehicle_info','site','vehicle','Pessoa QA Pedido','" + email + "','Viatura QA Verde');" +
      "insert into public.crm_requests(id,kind,origin,entry_point,status,reviewed_at,opportunity_id,vehicle_label)" +
      " select id,'test_drive','site','vehicle','accepted',now(),'" + opportunity + "','Viatura QA Azul'" +
      " from unnest(array['" + past + "','" + future + "','" + requested + "']::uuid[]) as t(id);" +
      "insert into public.crm_test_drives(request_id,status,scheduled_at,preferred_from,preferred_until) values" +
      " ('" + past + "','confirmed','2020-06-10T10:00Z',null,null)," +
      " ('" + future + "','confirmed','2040-06-10T10:00Z',null,null)," +
      " ('" + requested + "','requested',null,'2040-06-11T09:00Z','2040-06-11T10:00Z');" +
      "insert into public.crm_tasks(opportunity_id,kind,title,due_at) values" +
      " ('" + opportunity + "','follow_up','Seguimento QA vencido','2020-06-10T10:00Z')," +
      " ('" + opportunity + "','follow_up','Seguimento QA futuro','2040-06-10T10:00Z');");

    await page.goto(site + '/admin/crm');
    await page.getByRole('heading', { name: 'CRM Ponto Car' }).waitFor();
    await page.getByText('Distribuição do pipeline comercial').waitFor();
    await expectWidth('Dashboard');
    const kpi = label => page.getByRole('link', { name: new RegExp(label) });
    assert.equal(await kpi('Pedidos pendentes').locator('strong').innerText(), '1');
    assert.equal(await kpi('Tarefas vencidas').locator('strong').innerText(), '1');
    assert.equal(await kpi('Test-drives confirmados futuros').locator('strong').innerText(), '1');
    const open = sql("select count(*) from public.crm_opportunities where stage in ('new','contacted','negotiating','proposal');");
    assert.equal(await kpi('Oportunidades abertas').locator('strong').innerText(), open);
    const upcoming = page.getByRole('region', { name: 'Próximas tarefas e marcações' });
    await upcoming.getByText(/10\/06\/40/).first().waitFor();
    assert.equal(await upcoming.getByText(/10\/06\/20/).count(), 1); // only the overdue task

    sql("insert into private.crm_contact_holds(contact_id,case_ref,review_at) values ('" + contact + "','QA',now())");
    try {
      await page.reload();
      assert.equal(await kpi('Pedidos pendentes').locator('strong').innerText(), '0');
      assert.equal(await kpi('Oportunidades abertas').locator('strong').innerText(), String(Number(open) - 1));
      assert.equal(await kpi('Tarefas vencidas').locator('strong').innerText(), '0');
      assert.equal(await kpi('Test-drives confirmados futuros').locator('strong').innerText(), '0');
      const candidates = await client.rpc('crm_find_contacts', { p_email: email, p_phone: null });
      assert.ifError(candidates.error);
      assert.deepEqual(candidates.data, []);
      for (const drive of [past, future, requested]) {
        const detail = await client.from('crm_test_drives').select('request_id').eq('request_id', drive);
        assert.ifError(detail.error);
        assert.deepEqual(detail.data, []);
      }
    } finally {
      sql("delete from private.crm_contact_holds where contact_id='" + contact + "'");
    }
    await page.reload();

    await kpi('Test-drives confirmados futuros').click();
    await page.getByRole('heading', { name: 'Agenda' }).waitFor();
    assert.match(page.url(), /status=confirmed&upcoming=1/);
    await page.getByText(/10\/06\/40/).waitFor();
    assert.equal(await page.getByText(/10\/06\/20/).count(), 0);
    await expectWidth('Agenda');

    await nav().getByRole('link', { name: 'Contactos' }).click();
    await page.getByRole('heading', { name: 'Contactos' }).waitFor();
    await search(batch, 'Total: 207 contacto(s)');
    await page.getByRole('searchbox').fill('Rascunho ainda não aplicado');
    await page.getByRole('button', { name: 'Seguinte' }).click();
    await page.getByText('Página 2 de 9 (207 registos)', { exact: true }).waitFor();
    await search(special, special);
    await search(email, special);
    await search('(912) 341-234', special);
    assert.equal(new URL(page.url()).search, '');
    await expectWidth('Contactos');

    await nav().getByRole('link', { name: 'Pedidos' }).click();
    await page.getByRole('heading', { name: 'Pedidos' }).waitFor();
    await search('Pessoa QA Pedido', 'Pessoa QA Pedido');
    await search('Viatura QA Verde', 'Pessoa QA Pedido');
    await expectWidth('Pedidos');

    await nav().getByRole('link', { name: 'Oportunidades' }).click();
    await page.getByRole('heading', { name: 'Oportunidades' }).waitFor();
    await search(special, 'Viatura QA Azul · Site');
    await search('Viatura QA Perdida', 'Viatura QA Perdida · Telefone');
    await expectWidth('Oportunidades');

    await page.goto(site + '/admin/crm/tarefas?overdue=1');
    await page.getByText('Seguimento QA vencido', { exact: true }).waitFor();
    assert.equal(await page.getByText('Seguimento QA futuro', { exact: true }).count(), 0);
    await expectWidth('Tarefas');

    await nav().getByRole('link', { name: 'Contactos' }).click();
    await page.getByRole('heading', { name: 'Contactos' }).waitFor();
    await search(email, special);
    const api = '**/admin/crm/api';
    await page.route(api, route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await page.getByRole('searchbox').fill('Falha simulada');
    await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
    const error = page.getByText('Não foi possível consultar os contactos.', { exact: true });
    await error.waitFor();
    assert.equal(await page.getByText(special, { exact: true }).count(), 0);
    await search(email, special);

    sql("update public.staff_profiles set active=false where id='" + staffId + "';");
    await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
    await error.waitFor();
    assert.equal(await page.getByRole('searchbox').inputValue(), '');
    assert.equal(await page.getByText(special, { exact: true }).count(), 0);
  } finally {
    sql("update public.staff_profiles set active=true where id='" + staffId + "';" +
      "delete from public.crm_requests where id='" + pending + "';" +
      "delete from public.crm_contacts where id='" + contact + "' or name like '" + batch + " %';");
  }
};
