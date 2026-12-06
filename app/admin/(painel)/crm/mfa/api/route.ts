import { type NextRequest, NextResponse } from 'next/server';
import { crmAccess } from '@/lib/supabase/crm-auth';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store', Pragma: 'no-cache', 'Referrer-Policy': 'no-referrer' };
const friendlyName = 'Ponto Car CRM';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function reply(status: number) {
  return new NextResponse(null, { status, headers });
}

async function smallJson(request: NextRequest): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 1024) { await reader.cancel(); return null; }
      chunks.push(chunk.value);
    }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  const host = request.headers.get('host');
  if (!host || !origin || origin !== request.nextUrl.protocol + '//' + host ||
      (fetchSite !== null && fetchSite !== 'same-origin')) return reply(403);
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415);
  const input = await smallJson(request);
  if (!input || typeof input.action !== 'string' || !['enroll', 'verify', 'bind'].includes(input.action)) return reply(400);

  const access = await crmAccess(true);
  if (!access) return reply(401);
  const { client, user, state } = access;
  try {
    if (input.action === 'bind') {
      if (state !== 'bind') return reply(409);
      const result = await client.rpc('crm_mfa_finish');
      return reply(!result.error && result.data ? 204 : 409);
    }
    if (input.action === 'enroll') {
      if (state !== 'enroll') return reply(409);
      const attempt = await client.rpc('crm_mfa_attempt', { p_operation: 'enroll' });
      if (attempt.error) return reply(503);
      if (!attempt.data) return reply(429);
      for (const factor of user.factors ?? []) {
        if (factor.factor_type === 'totp' && factor.status === 'unverified' && factor.friendly_name === friendlyName) {
          const removed = await client.auth.mfa.unenroll({ factorId: factor.id });
          if (removed.error) return reply(503);
        }
      }
      const result = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName, issuer: 'Ponto Car' });
      if (result.error) return reply(result.error.status === 429 ? 429 : 503);
      const prefix = 'data:image/svg+xml;utf-8,';
      const code = result.data.totp.qr_code;
      if (!code.startsWith(prefix) || !/^[A-Z2-7]+=*$/i.test(result.data.totp.secret)) return reply(503);
      const qr = 'data:image/svg+xml;base64,' + Buffer.from(code.slice(prefix.length)).toString('base64');
      return NextResponse.json({ factorId: result.data.id, qr, secret: result.data.totp.secret }, { headers });
    }
    if (state !== 'challenge' && state !== 'enroll') return reply(409);
    if (typeof input.code !== 'string' || !/^\d{6}$/.test(input.code)) return reply(400);
    const factorId = state === 'challenge' ? access.factorId : input.factorId;
    if (typeof factorId !== 'string' || !uuid.test(factorId) || !user.factors?.some(factor =>
      factor.id === factorId && factor.factor_type === 'totp' &&
      (state === 'challenge' ? factor.status === 'verified'
        : factor.status === 'unverified' && factor.friendly_name === friendlyName))) return reply(409);
    const attempt = await client.rpc('crm_mfa_attempt', { p_operation: 'verify' });
    if (attempt.error) return reply(503);
    if (!attempt.data) return reply(429);
    const verified = await client.auth.mfa.challengeAndVerify({ factorId, code: input.code });
    if (verified.error) return reply(verified.error.status === 429 ? 429 : (verified.error.status ?? 500) >= 500 ? 503 : 400);
    const finished = await client.rpc('crm_mfa_finish');
    return reply(!finished.error && finished.data ? 204 : 409);
  } catch {
    return reply(503);
  }
}
