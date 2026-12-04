import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseConfig } from './src/lib/supabase/config';
import type { Database } from './src/lib/supabase/database.types';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  const crmPage = path === '/admin/crm' || path === '/admin/crm/mfa';
  let destination: string | null = crmPage ? '/admin/login' : null;
  if (process.env.CATALOG_MODE === 'supabase') {
    try {
      const { url, key } = supabaseConfig();
      const client = createServerClient<Database>(url, key, { cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of values) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      } });
      await client.auth.getClaims();
      if (crmPage) {
        const { data: { user }, error } = await client.auth.getUser();
        if (!error && user) {
          const permission = await client.rpc('crm_mfa_status');
          const status = permission.data;
          if (!permission.error && status && typeof status === 'object' && !Array.isArray(status)) {
            if (status.state === 'ready') destination = path === '/admin/crm' ? null : '/admin/crm';
            else if (['enroll', 'challenge', 'bind', 'recovery'].some(state => state === status.state)) {
              destination = path === '/admin/crm/mfa' ? null : '/admin/crm/mfa';
            }
          }
        }
      }
    } catch {
      // The route independently verifies the user and DB permission and fails closed.
    }
  }
  if (destination) {
    const redirect = new NextResponse(null, { status: 307, headers: { Location: destination } });
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    response = redirect;
  }
  response.headers.set('Cache-Control', 'private, no-store');
  if (path === '/admin/crm' || path.startsWith('/admin/crm/')) {
    response.headers.set('Referrer-Policy', 'no-referrer');
  }
  return response;
}

export const config = { matcher: ['/admin/:path*'] };
