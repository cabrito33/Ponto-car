import { publicClient } from '@/lib/supabase/public';

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const validPath = new RegExp('^' + uuid + '/' + uuid + '\\.(jpg|jpeg|webp|png)$');

export async function GET(_: Request, { params }: { params: Promise<{ vehicle: string; file: string }> }) {
  const { vehicle, file } = await params;
  const path = vehicle + '/' + file;
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (process.env.CATALOG_MODE !== 'supabase' || !validPath.test(path)) return new Response(null, { status: 404, headers });
  try {
    const { data, error } = await publicClient().storage.from('vehicle-published').download(path);
    if (error || !data) return new Response(null, { status: 404, headers });
    return new Response(data, { headers: { ...headers, 'Content-Type': data.type } });
  } catch { return new Response(null, { status: 503, headers }); }
}
