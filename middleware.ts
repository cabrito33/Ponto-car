import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseConfig } from './src/lib/supabase/config';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (process.env.CATALOG_MODE === 'supabase') {
    try {
      const { url, key } = supabaseConfig();
      const client = createServerClient(url, key, { cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of values) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      } });
      await client.auth.getClaims();
    } catch {
      // The route independently verifies the user and DB permission and fails closed.
    }
  }
  response.headers.set('Cache-Control', 'private, no-store');
  if (request.nextUrl.pathname.startsWith('/admin/crm')) {
    response.headers.set('Referrer-Policy', 'no-referrer');
  }
  return response;
}

export const config = { matcher: ['/admin/:path*'] };
