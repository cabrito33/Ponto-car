import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';
import { uuid } from '@/lib/admin-ui';
import { storageReader, verifyBytes } from '@/lib/photos/bytes';
import { manifest, mediaHeaders, PhotoError } from '@/lib/photos/contracts';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const db = await requireAdmin();
  const { id } = await params;
  if (!uuid.test(id)) return new Response(null, { status: 404, headers: mediaHeaders });
  try {
    const { data, error } = await db.from('vehicle_images')
      .select('bucket,object_path,thumbnail_path,manifest')
      .eq('id', id).in('photo_state', ['ready','published']).maybeSingle();
    if (error) throw new PhotoError('unavailable');
    if (!data) throw new PhotoError('not_found');
    const proof = manifest(data.manifest);
    const gallery = request.nextUrl.searchParams.get('variante') === 'galeria';
    const path = gallery ? data.object_path : data.thumbnail_path;
    if (!path) throw new PhotoError('not_found');
    // requireAdmin() already authenticated this caller. Reuse its token solely
    // for the Storage GET under the same RLS principal.
    const session = await db.auth.getSession();
    const token = session.data.session?.access_token;
    if (session.error || !token) throw new PhotoError('forbidden');
    const expected = gallery ? proof.gallery : proof.thumbnail;
    const download = storageReader(token, request.signal);
    const bytes = verifyBytes(await download(data.bucket, path, expected.size), expected);
    return new Response(new Uint8Array(bytes), { headers: { ...mediaHeaders, 'Content-Type': 'image/webp' } });
  } catch (error) {
    const missing = error instanceof PhotoError && ['source_missing','output_invalid','not_found','too_large','forbidden'].includes(error.code);
    return new Response(null, { status: missing ? 404 : 503, headers: mediaHeaders });
  }
}
