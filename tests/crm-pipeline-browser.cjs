const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');

module.exports = async function crmPipelineBrowser({
  page,
  site,
  sql,
  staffId,
  make,
  key,
  authAdmin,
  ok,
  codeAt,
  avoidClockEdge,
}) {
  const marker = randomUUID();
  const base = site + '/admin/crm';
  const api = '**/admin/crm/api/operacoes';
  const contactId = randomUUID();
  const oppId = randomUUID();
  const lostOppId = randomUUID();
  const vehicleId = randomUUID();
  const tdReq1 = randomUUID();
  const tdReq2 = randomUUID();
  let secondAdmin;

  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
  const savedStage = (name) => page.getByRole('region', { name: 'Dados guardados' })
    .getByText(name, { exact: true }).waitFor();

  async function expectContactRequired() {
    const response = page.waitForResponse(reply =>
      new URL(reply.url()).pathname === '/admin/crm/api/operacoes' &&
      reply.request().postDataJSON()?.action === 'transition_opportunity');
    await click('Avançar etapa');
    assert.equal((await response).status(), 400);
    await page.getByRole('alert').filter({ hasText: /interação de contacto efetivo/ }).waitFor();
  }

  async function fit(view) {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        view + ' overflow at ' + width + 'px',
      );
    }
  }

  try {
    // 1. Seed synthetic published & available vehicle, contact, open opportunity, and two accepted test-drives
    sql(
      "insert into public.vehicles (id,slug,marca,modelo,ano,mes,km,preco,cor,segmento,portas,lugares,combustivel,caixa,publication,estado)" +
        " values ('" + vehicleId + "','pipeline-" + marker + "','QA','Pipeline',2022,5,1000,15000,'Preto','SUV',5,5,'Híbrido','Automática','draft','Disponível');" +
        "update public.vehicles set publication='published' where id='" + vehicleId + "';" +
        "insert into public.crm_contacts (id,name) values ('" + contactId + "','Cliente Pipeline QA');" +
        "insert into public.crm_contact_points (contact_id,kind,normalized_value) values ('" + contactId + "','email','pipeline-" + marker + "@example.invalid');" +
        "insert into public.crm_opportunities (id,contact_id,vehicle_id,vehicle_label,owner_id,origin,stage) values" +
        " ('" + oppId + "','" + contactId + "','" + vehicleId + "','QA Pipeline 2022','" + staffId + "','site','new')," +
        " ('" + lostOppId + "','" + contactId + "',null,null,'" + staffId + "','phone','new');" +
        "insert into public.crm_requests (id,kind,origin,entry_point,status,opportunity_id,vehicle_id,vehicle_label,reviewed_at,reviewed_by)" +
        " values" +
        " ('" + tdReq1 + "','test_drive','site','vehicle','accepted','" + oppId + "','" + vehicleId + "','QA Pipeline 2022',now(),'" + staffId + "')," +
        " ('" + tdReq2 + "','test_drive','site','vehicle','accepted','" + oppId + "','" + vehicleId + "','QA Pipeline 2022',now(),'" + staffId + "');" +
        "insert into public.crm_test_drives (request_id,request_kind,preferred_from,preferred_until,status) values" +
        " ('" + tdReq1 + "','test_drive','2040-07-15T14:00:00Z','2040-07-15T16:00:00Z','requested')," +
        " ('" + tdReq2 + "','test_drive','2040-07-15T14:00:00Z','2040-07-15T16:00:00Z','requested');",
    );

    await page.goto(base + '/oportunidades/' + oppId);
    await heading('Ficha da oportunidade');
    await fit('Ficha da oportunidade (pipeline)');

    // 2. Refused transition new -> contacted without effective contact
    await expectContactRequired();

    // 3. Attempted interaction (Sem resposta) does not unlock contacted
    const interactionSection = page.getByRole('region', { name: 'Interações' });
    const savedInteraction = (text) => interactionSection.getByRole('listitem')
      .getByText(text, { exact: true }).waitFor();
    await interactionSection.getByLabel('Resultado do contacto').selectOption('attempted');
    await interactionSection.getByLabel('Resumo (opcional)').fill('Não atendeu a chamada.');
    await interactionSection.getByRole('button', { name: 'Registar interação' }).click();
    await savedInteraction('Não atendeu a chamada.');

    await expectContactRequired();

    // 4. Effective interaction with network failure & retry preserves exact operation UUID and occurredAt
    await interactionSection.getByLabel('Resultado do contacto').selectOption('reached');
    await interactionSection.getByLabel('Resumo (opcional)').fill('Cliente confirmou interesse.');
    let originalBody;
    await page.route(
      api,
      async (route) => {
        originalBody = route.request().postDataJSON();
        const committed = await route.fetch();
        assert.equal(committed.status(), 200);
        await route.abort();
      },
      { times: 1 },
    );
    await interactionSection.getByRole('button', { name: 'Registar interação' }).click();
    await interactionSection.getByRole('button', { name: 'Repetir o pedido' }).waitFor();
    const replay = page.waitForRequest((req) => req.url().endsWith('/api/operacoes'));
    await interactionSection.getByRole('button', { name: 'Repetir o pedido' }).click();
    assert.deepEqual((await replay).postDataJSON(), originalBody);
    await savedInteraction('Cliente confirmou interesse.');
    assert.equal(
      sql("select count(*) from public.crm_interactions where opportunity_id='" + oppId + "'"),
      '2',
    );

    // 5. Transition new -> contacted -> proposal -> negotiating -> proposal
    await click('Avançar etapa');
    await savedStage('Contactado');
    await page.getByLabel('Próxima etapa').selectOption('proposal');
    await click('Avançar etapa');
    await savedStage('Proposta apresentada');
    await page.getByLabel('Próxima etapa').selectOption('negotiating');
    await click('Avançar etapa');
    await savedStage('Em negociação');
    await page.getByLabel('Próxima etapa').selectOption('proposal');
    await click('Avançar etapa');
    await savedStage('Proposta apresentada');

    // 6. Tasks: create, edit, complete, cancel, plus open task auto-cancelled on close
    const tasksSection = page.getByRole('region', { name: 'Tarefas' });
    await tasksSection.getByLabel('Título da tarefa').fill('Enviar proposta');
    await tasksSection.getByRole('button', { name: 'Criar tarefa' }).click();
    await tasksSection.getByText('Enviar proposta').waitFor();

    await tasksSection.getByRole('button', { name: 'Editar tarefa' }).first().click();
    await tasksSection.getByLabel('Título da tarefa').nth(1).fill('Enviar proposta revista');
    await tasksSection.getByRole('button', { name: 'Guardar tarefa' }).click();
    await tasksSection.getByText('Enviar proposta revista').waitFor();

    await tasksSection.getByRole('button', { name: 'Concluir tarefa' }).first().click();
    await tasksSection.getByRole('checkbox', { name: /tarefa foi concluída/ }).check();
    await tasksSection.getByRole('button', { name: 'Confirmar conclusão' }).click();
    await tasksSection.getByText('Tarefas resolvidas (1)').waitFor();

    // Create another open task to verify it gets cancelled on won close
    await tasksSection.getByLabel('Título da tarefa').fill('Follow-up fecho');
    await tasksSection.getByRole('button', { name: 'Criar tarefa' }).click();
    await tasksSection.getByText('Follow-up fecho').waitFor();

    // Check /admin/crm/tarefas responsiveness and rendering
    await page.goto(base + '/tarefas');
    await heading('Tarefas');
    await fit('Tarefas');
    await page.getByText('Follow-up fecho').waitFor();

    // 7. Revision conflict on opportunity pipeline transition with second real TOTP admin
    await page.goto(base + '/oportunidades/' + oppId);
    const secondEmail = 'admin-pipe-' + marker + '@example.invalid';
    const password = randomBytes(32).toString('hex');
    const { user } = ok(await authAdmin.createUser({ email: secondEmail, password, email_confirm: true }));
    secondAdmin = user.id;
    sql("insert into public.staff_profiles(id,name,role,active) values ('" + secondAdmin + "','QA Pipeline','admin',true)");
    const second = make(key);
    ok(await second.auth.signInWithPassword({ email: secondEmail, password }));
    ok(await second.rpc('crm_mfa_attempt', { p_operation: 'enroll' }));
    const enroll = ok(await second.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Ponto Car CRM' }));
    ok(await second.rpc('crm_mfa_attempt', { p_operation: 'verify' }));
    await avoidClockEdge();
    const code = codeAt(enroll.totp.secret, Math.floor(Date.now() / 30000));
    ok(await second.auth.mfa.challengeAndVerify({ factorId: enroll.id, code }));
    assert.equal(ok(await second.rpc('crm_mfa_finish')), true);

    const oppRev = Number(sql("select revision from public.crm_opportunities where id='" + oppId + "'"));
    ok(await second.rpc('crm_edit_opportunity', {
      p_opportunity_id: oppId,
      p_expected_revision: oppRev,
      p_vehicle_id: vehicleId,
      p_owner_id: secondAdmin,
    }));

    await page.getByLabel('Próxima etapa').selectOption('won');
    await page.getByRole('checkbox', { name: /negócio ganho/ }).check();
    await click('Avançar etapa');
    await page.getByText(/Outro utilizador alterou/).waitFor();
    await click('Atualizar dados guardados');
    await click('Usar a revisão atual e manter o rascunho');
    await click('Avançar etapa');

    // Terminal state cannot be reopened, open task cancelled, vehicle inventory unchanged
    await page.getByText(/Estado terminal/).waitFor();
    assert.equal(
      sql("select status from public.crm_tasks where opportunity_id='" + oppId + "' and title='Follow-up fecho'"),
      'cancelled',
    );
    assert.equal(
      sql("select estado from public.vehicles where id='" + vehicleId + "'"),
      'Disponível',
    );

    // Interaction still allowed after close
    await interactionSection.getByLabel('Tipo de interação').selectOption('note');
    await interactionSection.getByLabel('Conteúdo da nota').fill('Nota pós-fecho.');
    await interactionSection.getByRole('button', { name: 'Registar interação' }).click();
    await savedInteraction('Nota pós-fecho.');

    // Lost transition on second opportunity
    await page.goto(base + '/oportunidades/' + lostOppId);
    await page.getByLabel('Próxima etapa').selectOption('lost');
    await page.getByLabel('Motivo da perda').selectOption('price');
    await click('Avançar etapa');
    await page.getByText(/Estado terminal/).waitFor();

    // 8. Test-drives on /admin/crm/agenda: confirm, overlap 23P01, DST, unavailable vehicle warning, cancel
    const openTdOpp = randomUUID();
    sql(
      "insert into public.crm_opportunities (id,contact_id,vehicle_id,vehicle_label,owner_id,origin,stage) values" +
        " ('" + openTdOpp + "','" + contactId + "','" + vehicleId + "','QA Pipeline 2022','" + staffId + "','site','new');" +
        "update public.crm_requests set opportunity_id='" + openTdOpp + "' where id in ('" + tdReq1 + "','" + tdReq2 + "');",
    );

    await page.goto(base + '/agenda');
    await heading('Agenda');
    await fit('Agenda');
    await page.getByText(/Cada marcação ocupa 30 minutos/).waitFor();

    // Confirm first test-drive at 2040-07-15T15:00 Europe/Lisbon (summer UTC+1 -> 14:00Z)
    const firstDrive = page.locator('[data-request-id="' + tdReq1 + '"]');
    const secondDrive = page.locator('[data-request-id="' + tdReq2 + '"]');
    await firstDrive.getByRole('button', { name: 'Confirmar horário' }).click();
    await firstDrive.getByLabel(/Horário do test-drive/).fill('2040-07-15T15:00');
    await firstDrive.getByRole('button', { name: 'Confirmar test-drive' }).click();
    await firstDrive.getByRole('button', { name: 'Reagendar' }).waitFor();
    assert.equal(
      sql("select scheduled_at at time zone 'UTC' from public.crm_test_drives where request_id='" + tdReq1 + "'"),
      '2040-07-15 14:00:00',
    );

    // Attempt overlapping confirmation on second test-drive (15:15 -> 23P01)
    await secondDrive.getByRole('button', { name: 'Confirmar horário' }).click();
    await secondDrive.getByLabel(/Horário do test-drive/).fill('2040-07-15T15:15');
    await secondDrive.getByRole('button', { name: 'Confirmar test-drive' }).click();
    await secondDrive.getByText(/sobrepõe-se a outro test-drive/).waitFor();

    // Test DST fall-back repeated hour (2040-10-28T01:30) disambiguation
    await secondDrive.getByLabel(/Horário do test-drive/).fill('2040-10-28T01:30');
    await secondDrive.getByRole('button', { name: 'Confirmar test-drive' }).click();
    await secondDrive.getByLabel('Desambiguação de mudança da hora').selectOption('+00:00');
    await secondDrive.getByRole('button', { name: 'Confirmar test-drive' }).click();
    await secondDrive.getByRole('button', { name: 'Reagendar' }).waitFor();
    assert.equal(
      sql("select scheduled_at at time zone 'UTC' from public.crm_test_drives where request_id='" + tdReq2 + "'"),
      '2040-10-28 01:30:00',
    );

    // Mark vehicle unavailable in DB -> agenda flags it without auto-cancelling
    sql("update public.vehicles set estado='Reservado' where id='" + vehicleId + "'");
    await page.reload();
    await page.getByText(/Viatura indisponível no inventário/).first().waitFor();
    assert.equal(
      sql("select status from public.crm_test_drives where request_id='" + tdReq1 + "'"),
      'confirmed',
    );

    // Cancel first test-drive explicitly
    await firstDrive.getByRole('button', { name: 'Cancelar marcação' }).click();
    await firstDrive.getByRole('checkbox', { name: /cancelamento desta marcação/ }).check();
    await firstDrive.getByRole('button', { name: 'Confirmar cancelamento' }).click();
    await firstDrive.getByText('Cancelado', { exact: true }).waitFor();
    assert.equal(
      sql("select status from public.crm_test_drives where request_id='" + tdReq1 + "'"),
      'cancelled',
    );
  } finally {
    sql(
      "delete from public.crm_contacts where id='" + contactId + "';" +
        "delete from public.vehicles where id='" + vehicleId + "';",
    );
    if (secondAdmin) {
      await authAdmin.deleteUser(secondAdmin);
    }
  }
};
