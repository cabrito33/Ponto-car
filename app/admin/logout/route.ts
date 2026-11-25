import { NextRequest, NextResponse } from 'next/server';
import { sessionClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const origin = request.headers.get('origin');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host') || !['http:', 'https:'].includes(new URL(origin).protocol)) {
    return new Response('Origem inválida.', { status: 403, headers });
  }
  const client = await sessionClient(true);
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) return new Response('Não foi possível terminar a sessão.', { status: 503, headers });
  return new NextResponse(null, { status: 303, headers: { ...headers, Location: '/admin/login' } });
}
