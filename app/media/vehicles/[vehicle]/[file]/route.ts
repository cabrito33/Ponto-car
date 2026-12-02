import { NextRequest } from 'next/server';
import { publicClient } from '@/lib/supabase/public';
import { uuid } from '@/lib/admin-ui';
import { storageReader, verifyBytes } from '@/lib/photos/bytes';
import { manifest, mediaHeaders, PhotoError } from '@/lib/photos/contracts';

const uuidPart = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const validFile = new RegExp(`^(${uuidPart})(-miniatura)?\\.webp$`, 'i');

export async function GET(request: NextRequest, { params }: { params: Promise<{ vehicle: string; file: string }> }) {
  const { vehicle, file } = await params;
  const match = validFile.exec(file);
  if (process.env.CATALOG_MODE !== 'supabase' || !uuid.test(vehicle) || !match) {
    return new Response(null, { status: 404, headers: mediaHeaders });
  }
  const imageId = match[1].toLowerCase();
  const isThumbnail = Boolean(match[2]) || request.nextUrl.searchParams.get('thumb') === '1' || request.nextUrl.searchParams.get('variante') === 'miniatura';
  try {
    const client = publicClient();
    // Consult current RLS before fetching bytes that an upstream cache might hold.
    const image = await client
      .from('vehicle_images')
      .select('id,bucket,object_path,thumbnail_path,photo_state,manifest')
      .eq('vehicle_id', vehicle)
      .eq('id', imageId)
      .eq('bucket', 'vehicle-published')
      .eq('photo_state', 'published')
      .maybeSingle();
    if (image.error) return new Response(null, { status: 503, headers: mediaHeaders });
    if (!image.data) return new Response(null, { status: 404, headers: mediaHeaders });

    const proof = manifest(image.data.manifest);
    const targetPath = isThumbnail ? image.data.thumbnail_path : image.data.object_path;
    const expected = isThumbnail ? proof.thumbnail : proof.gallery;
    if (!targetPath) return new Response(null, { status: 404, headers: mediaHeaders });

    const download = storageReader(null, request.signal);
    const downloaded = await download(image.data.bucket, targetPath, expected.size);
    const verified = verifyBytes(downloaded, expected);
    return new Response(new Uint8Array(verified), {
      headers: { ...mediaHeaders, 'Content-Type': 'image/webp' },
    });
  } catch (error) {
    if (error instanceof PhotoError && ['source_missing', 'output_invalid', 'too_large'].includes(error.code)) {
      return new Response(null, { status: 404, headers: mediaHeaders });
    }
    return new Response(null, { status: 503, headers: mediaHeaders });
  }
}
