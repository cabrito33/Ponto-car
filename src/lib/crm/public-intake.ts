import { isIP } from 'node:net';
import { lisbonInputToUtc } from './lisbon-time';
import { REQUEST_KINDS } from './labels';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const intakeIdempotencyKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
type RequestKind = typeof REQUEST_KINDS[number];
type Fields = Record<string, unknown>;

function fields(value: unknown, allowed: readonly string[]): Fields | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return Object.keys(value).every(key => allowed.includes(key)) ? value as Fields : null;
}

function text(value: unknown, limit: number, multiline = false): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  const checked = multiline ? clean.replace(/[\n\t]/g, '') : clean;
  if (!clean || Array.from(clean).length > limit || /[<>\p{Cc}\p{Cs}]/u.test(checked)) return null;
  return clean;
}

function emailAddress(value: unknown): string | null {
  const clean = text(value, 254);
  if (!clean) return null;
  const [local, domain, extra] = clean.split('@');
  if (!domain || extra !== undefined || local.length > 64 ||
      !/^[a-z0-9!#$%&'*+/=?^_{|}~\x60-]+(?:\.[a-z0-9!#$%&'*+/=?^_{|}~\x60-]+)*$/i.test(local) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)) return null;
  return local + '@' + domain.toLowerCase();
}

function phoneNumber(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[+0-9 .()-]{7,40}$/.test(value)) return null;
  const clean = value.replace(/[ .()-]/g, '');
  const international = /^[1-9]\d{8}$/.test(clean) ? '+351' + clean : clean;
  return /^\+[1-9]\d{6,14}$/.test(international) ? international : null;
}

function integer(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function preferredInstant(value: unknown, offset: unknown): string | null {
  if (typeof value !== 'string' || (offset !== undefined && offset !== '+00:00' && offset !== '+01:00')) return null;
  const result = lisbonInputToUtc(value, offset);
  return result.ok && (offset === undefined || result.offset === offset) ? result.iso : null;
}

export function decodeIntakeJson(bytes: Uint8Array): unknown {
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const result: unknown = JSON.parse(source);
  // JSON.parse collapses repeated keys, including keys with different escape sequences.
  const objects: Array<Set<string> | null> = [];
  for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}[\]]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (token.endsWith(':')) {
      const keys = objects.at(-1);
      const key: string = JSON.parse(token.slice(0, -1));
      if (keys?.has(key)) throw new SyntaxError('Duplicate JSON key');
      keys?.add(key);
    }
  }
  return result;
}

export function intakeNetwork(address: string | null): string | null {
  if (!address || address.includes('%')) return null;
  if (isIP(address) === 4) return address;
  if (isIP(address) !== 6) return null;
  const [left, right] = new URL('http://[' + address + ']').hostname.slice(1, -1).split('::');
  const head = left ? left.split(':') : [];
  const tail = right ? right.split(':') : [];
  const groups = [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail];
  if (groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    const high = Number.parseInt(groups[6], 16);
    const low = Number.parseInt(groups[7], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
  }
  return groups.slice(0, 4).join(':') + '::/64';
}

export function parseIntake(value: unknown, now = Date.now()) {
  const data = fields(value, ['kind', 'name', 'email', 'phone', 'message', 'vehicleId', 'tradeIn', 'preferredWindow', 'website']);
  if (!data || !REQUEST_KINDS.some(kind => kind === data.kind)) return null;
  const kind = data.kind as RequestKind;
  const name = text(data.name, 120);
  const email = emailAddress(data.email);
  const phone = phoneNumber(data.phone);
  const message = text(data.message, 2000, true);
  if (!name || (!email && !phone) || (data.email !== undefined && !email) ||
      (data.phone !== undefined && !phone) || (data.message !== undefined && !message) ||
      (data.website !== undefined && (typeof data.website !== 'string' || data.website.length > 2000))) return null;

  const vehicleId = typeof data.vehicleId === 'string' && uuid.test(data.vehicleId) ? data.vehicleId.toLowerCase() : null;
  if ((data.vehicleId !== undefined && (!vehicleId || kind === 'general')) ||
      ((kind === 'vehicle_info' || kind === 'test_drive') && !vehicleId)) return null;

  let tradeMake = null, tradeModel = null, tradeYear = null, tradeMileage = null;
  if (kind === 'trade_in') {
    const trade = fields(data.tradeIn, ['make', 'model', 'year', 'mileageKm']);
    if (!trade) return null;
    const lisbonYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Lisbon', year: 'numeric' }).format(now));
    tradeMake = text(trade.make, 80);
    tradeModel = text(trade.model, 80);
    tradeYear = integer(trade.year, 1886, Math.min(2200, lisbonYear + 1));
    tradeMileage = integer(trade.mileageKm, 0, 2_000_000);
    if (!tradeMake || !tradeModel || tradeYear === null || tradeMileage === null) return null;
  } else if (data.tradeIn !== undefined) return null;

  let from = null, until = null;
  if (data.preferredWindow !== undefined) {
    const window = fields(data.preferredWindow, ['from', 'until', 'fromOffset', 'untilOffset']);
    if (kind !== 'test_drive' || !window) return null;
    from = preferredInstant(window.from, window.fromOffset);
    until = preferredInstant(window.until, window.untilOffset);
    if (!from || !until || Date.parse(from) <= now || Date.parse(until) <= Date.parse(from)) return null;
  }

  return {
    trap: typeof data.website === 'string' && data.website.trim() !== '',
    request: {
      kind, name, email, phone, message, vehicle_id: vehicleId,
      trade_make: tradeMake, trade_model: tradeModel, trade_year: tradeYear, trade_mileage_km: tradeMileage,
      preferred_from: from, preferred_until: until,
    },
  };
}

export type IntakeRequest = NonNullable<ReturnType<typeof parseIntake>>['request'];
