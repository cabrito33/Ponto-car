import { readBounded } from '@/lib/photos/bytes';
import { PhotoError } from '@/lib/photos/contracts';
import { decodeIntakeJson, intakeIdempotencyKey, intakeNetwork, parseIntake } from '@/lib/crm/public-intake';
import { intakeConfig, submitIntake } from '@/lib/crm/public-intake-db';

export const runtime = 'nodejs';
export const maxDuration = 10;

const limit = 8 * 1024;
const received = { code: 'received', message: 'Receção processada.' };
const invalid = { code: 'invalid', message: 'Reveja os dados do pedido.' };
const unavailable = { code: 'unavailable', message: 'O serviço está temporariamente indisponível.' };

function reply(status: number, data: typeof invalid, retryAfter?: number) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  if (retryAfter) headers.set('Retry-After', String(retryAfter));
  return Response.json({ ...data, contactUrl: '/contactos' }, { status, headers });
}

export async function POST(request: Request) {
  if (process.env.CATALOG_MODE !== 'supabase' || process.env.CRM_PUBLIC_INTAKE_ENABLED !== 'true') {
    return reply(404, { code: 'disabled', message: 'Serviço indisponível.' });
  }
  try {
    const config = intakeConfig();
    if (!config) return reply(503, unavailable);
    const fetchSite = request.headers.get('sec-fetch-site');
    const network = intakeNetwork(request.headers.get('x-vercel-forwarded-for'));
    if (!network || request.headers.get('origin') !== config.site.origin ||
        request.headers.get('host') !== config.site.host || (fetchSite !== null && fetchSite !== 'same-origin')) {
      return reply(403, { code: 'forbidden', message: 'Origem do pedido recusada.' });
    }

    const type = request.headers.get('content-type') ?? '';
    const encoding = request.headers.get('content-encoding');
    if (!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(type) ||
        (encoding !== null && encoding.toLowerCase() !== 'identity')) {
      return reply(415, { code: 'unsupported', message: 'Formato de pedido inválido.' });
    }
    const key = request.headers.get('idempotency-key');
    if (!key || !intakeIdempotencyKey.test(key)) return reply(400, invalid);

    const declared = request.headers.get('content-length');
    if (declared !== null && !/^\d+$/.test(declared)) return reply(400, invalid);
    const tooLarge = { code: 'too_large', message: 'O pedido excede o tamanho permitido.' };
    if (declared !== null && Number(declared) > limit) return reply(413, tooLarge);
    if (!request.body) return reply(400, invalid);
    let data: unknown;
    try {
      data = decodeIntakeJson(new Uint8Array(await readBounded(request.body, limit)));
    } catch (error) {
      return error instanceof PhotoError && error.code === 'too_large' ? reply(413, tooLarge) : reply(400, invalid);
    }
    const parsed = parseIntake(data);
    if (!parsed) return reply(400, invalid);
    if (parsed.trap) return reply(202, received);

    const result = await submitIntake(config, key, network, parsed.request);
    switch (result?.outcome) {
      case 'received': return reply(202, received);
      case 'conflict': return reply(409, { code: 'conflict', message: 'Esta chave já foi utilizada com outros dados.' });
      case 'invalid_vehicle': return reply(422, { code: 'invalid_vehicle', message: 'A viatura não está disponível para este pedido.' });
      case 'limited': return reply(429, { code: 'limited', message: 'Limite de pedidos atingido. Tente mais tarde.' }, result.retry_after ?? 60);
      default: return reply(503, unavailable);
    }
  } catch {
    return reply(503, unavailable);
  }
}
