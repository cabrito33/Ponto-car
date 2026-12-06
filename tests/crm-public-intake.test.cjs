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
