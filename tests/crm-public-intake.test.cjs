const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(outputText, filename);
};

const { decodeIntakeJson, intakeNetwork, parseIntake } = require('../src/lib/crm/public-intake.ts');
const { validateIntakePayload, mapIntakeHttpResponse, MAX_INTAKE_BYTES } = require('../src/lib/crm/public-intake-client.ts');

const contact = { name: '  Cliente Fictício  ', email: ' QA+teste@EXAMPLE.INVALID ', phone: '+351 910 000 000' };
const parse = (input) => parseIntake(input, Date.parse('2026-12-06T12:00:00Z'));

test('normaliza contactos e valida os quatro tipos de pedido', () => {
  const vehicleId = randomUUID();
  const general = parse({ kind: 'general', ...contact });
  assert.equal(general.request.name, 'Cliente Fictício');
  assert.equal(general.request.email, 'QA+teste@example.invalid');
  assert.equal(general.request.phone, '+351910000000');
  assert.equal(parse({ kind: 'vehicle_info', vehicleId, ...contact }).request.vehicle_id, vehicleId);
  const tradeIn = { make: 'QA', model: 'Fixture', year: 2000, mileageKm: 12000 };
  assert.equal(parse({ kind: 'trade_in', tradeIn, ...contact }).request.trade_mileage_km, 12000);
  const window = { from: '2027-07-01T10:00', until: '2027-07-01T12:00' };
  assert.equal(parse({ kind: 'test_drive', vehicleId, preferredWindow: window, ...contact })
    .request.preferred_from, '2027-07-01T09:00:00.000Z');
  assert.equal(parse({ kind: 'general', website: 'preenchido', ...contact }).trap, true);
});

test('rejeita campos extra, combinações inválidas, dados excessivos e instantes ambíguos', () => {
  const vehicleId = randomUUID();
  for (const body of [
    { kind: 'general', ...contact, consent: true },
    { kind: 'general', ...contact, vehicleId },
    { kind: 'general', name: 'QA', email: 'teste@exemplo' },
    { kind: 'general', ...contact, message: 'x'.repeat(2001) },
    { kind: 'general', ...contact, message: '<b>Mensagem</b>' },
    { kind: 'general', ...contact, name: '\ud800' },
    { kind: 'vehicle_info', ...contact },
    { kind: 'trade_in', ...contact, tradeIn: { make: 'QA', model: 'Fixture', year: 2028, mileageKm: 0 } },
    { kind: 'trade_in', ...contact, tradeIn: { make: 'QA', model: 'Fixture', year: 2000, mileageKm: 0, plate: 'QA' } },
    { kind: 'test_drive', vehicleId, ...contact, preferredWindow: { from: '2027-10-31T01:15', until: '2027-10-31T02:30' } },
    { kind: 'test_drive', vehicleId, ...contact, preferredWindow: { from: '2026-12-05T10:00', until: '2026-12-05T11:00' } },
  ]) assert.equal(parse(body), null, JSON.stringify(body).slice(0, 100));
});

test('rejeita UTF-8 inválido e chaves JSON repetidas, incluindo chaves escapadas', () => {
  assert.throws(() => decodeIntakeJson(Buffer.from([0x22, 0xc3, 0x22])));
  assert.throws(() => decodeIntakeJson(Buffer.from('{"kind":1,"\\u006bind":2}')));
  assert.throws(() => decodeIntakeJson(Buffer.from('{"data":{"a":1,"a":2}}')));
  assert.deepEqual(decodeIntakeJson(Buffer.from('{"a":"texto : {[x]}","b":{"a":1}}')),
    { a: 'texto : {[x]}', b: { a: 1 } });
});

test('agrupa IPv6 por /64, unifica endereços mapeados e rejeita listas', () => {
  assert.equal(intakeNetwork('2001:0DB8:0:1:0:0:0:7'), intakeNetwork('2001:db8:0:1::9999'));
  assert.notEqual(intakeNetwork('2001:db8:0:1::7'), intakeNetwork('2001:db8:0:2::7'));
  assert.equal(intakeNetwork('::ffff:203.0.113.1'), intakeNetwork('203.0.113.1'));
  assert.equal(intakeNetwork('203.0.113.1, 203.0.113.2'), null);
  assert.equal(intakeNetwork('fe80::1%12'), null);
});

const baseForm = (overrides = {}) => ({
  kind: 'general',
  name: '  Cliente Fictício  ',
  email: ' QA+form@EXAMPLE.INVALID ',
  phone: '',
  message: '   ',
  vehicleId: '',
  tradeMake: '',
  tradeModel: '',
  tradeYear: '',
  tradeMileageKm: '',
  preferredFrom: '',
  preferredFromOffset: '',
  preferredUntil: '',
  preferredUntilOffset: '',
  website: '',
  ...overrides,
});

test('cliente omite campos opcionais vazios e produz JSON aceite pelo servidor para os 4 tipos', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const vehicleId = randomUUID();

  const general = validateIntakePayload(baseForm(), now);
  assert.equal(general.ok, true);
  const generalParsed = JSON.parse(general.json);
  assert.deepEqual(Object.keys(generalParsed).sort(), ['email', 'kind', 'name']);
  assert.ok(parseIntake(generalParsed, now));

  const info = validateIntakePayload(baseForm({ kind: 'vehicle_info', vehicleId, email: '', phone: '912 345 678', message: 'Pedido de ficha' }), now);
  assert.equal(info.ok, true);
  assert.equal(JSON.parse(info.json).phone, '+351912345678');
  assert.ok(parseIntake(JSON.parse(info.json), now));

  const trade = validateIntakePayload(baseForm({
    kind: 'trade_in',
    vehicleId,
    tradeMake: 'Marca QA',
    tradeModel: 'Modelo QA',
    tradeYear: '2018',
    tradeMileageKm: '125000',
  }), now);
  assert.equal(trade.ok, true);
  assert.equal(JSON.parse(trade.json).tradeIn.mileageKm, 125000);
  assert.ok(parseIntake(JSON.parse(trade.json), now));

  const drive = validateIntakePayload(baseForm({
    kind: 'test_drive',
    vehicleId,
    preferredFrom: '2027-07-01T10:00',
    preferredUntil: '2027-07-01T11:30',
  }), now);
  assert.equal(drive.ok, true);
  assert.ok(parseIntake(JSON.parse(drive.json), now));
});

test('cliente valida canal obrigatório, limite de 8 KiB e mudança da hora Europe/Lisbon', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const vehicleId = randomUUID();

  const noContact = validateIntakePayload(baseForm({ email: '', phone: '' }), now);
  assert.equal(noContact.ok, false);
  assert.ok(noContact.errors.contact);

  const tooBig = validateIntakePayload(baseForm({ message: 'a'.repeat(MAX_INTAKE_BYTES) }), now);
  assert.equal(tooBig.ok, false);
  assert.ok(tooBig.errors.message);

  // Hora inexistente na primavera (2027-03-28 01:30 Europe/Lisbon)
  const nonexistent = validateIntakePayload(baseForm({
    kind: 'test_drive',
    vehicleId,
    preferredFrom: '2027-03-28T01:30',
    preferredUntil: '2027-03-28T02:30',
  }), now);
  assert.equal(nonexistent.ok, false);
  assert.match(nonexistent.errors.preferredFrom, /não existe/i);

  // Hora ambígua no outono (2027-10-31 01:30 Europe/Lisbon)
  const ambiguous = validateIntakePayload(baseForm({
    kind: 'test_drive',
    vehicleId,
    preferredFrom: '2027-10-31T01:30',
    preferredUntil: '2027-10-31T02:30',
  }), now);
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.preferred.fromAmbiguous.length, 2);

  // Desambiguada com +01:00 e +00:00
  const resolved = validateIntakePayload(baseForm({
    kind: 'test_drive',
    vehicleId,
    preferredFrom: '2027-10-31T01:30',
    preferredFromOffset: '+01:00',
    preferredUntil: '2027-10-31T02:30',
  }), now);
  assert.equal(resolved.ok, true);
  assert.ok(parseIntake(JSON.parse(resolved.json), now));
});

test('mapIntakeHttpResponse trata todos os códigos HTTP documentados sem prometer marcação', () => {
  const okDrive = mapIntakeHttpResponse(202, 'test_drive', null);
  assert.equal(okDrive.ok, true);
  assert.match(okDrive.message, /não constitui uma marcação confirmada/i);

  for (const status of [400, 403, 404, 409, 413, 415, 422, 503]) {
    const res = mapIntakeHttpResponse(status, 'general', null);
    assert.equal(res.ok, false);
    assert.ok(res.message.length > 0);
  }
  const limited = mapIntakeHttpResponse(429, 'general', '45');
  assert.equal(limited.ok, false);
  assert.equal(limited.retryAfterSeconds, 45);
  assert.match(limited.message, /45 segundos/);
});
