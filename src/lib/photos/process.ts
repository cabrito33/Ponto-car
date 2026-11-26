import sharp from 'sharp';
import { createHash } from 'node:crypto';

export const PHOTO_LIMITS = { bytes: 12 * 1024 * 1024, pixels: 40_000_000, side: 12_000 } as const;
export type PhotoVariant = { bytes: Buffer; width: number; height: number; sha256: string };
const invalid = () => new Error('Fotografia inválida. Utilize JPEG, PNG ou WebP estático, até 12 MiB e 40 megapíxeis.');
function signature(b: Buffer): string | undefined {
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpeg';
  if (b.length >= 8 && [137,80,78,71,13,10,26,10].every((value,index) => b[index] === value)) return 'png';
  if (b.length >= 12 && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') return 'webp';
}
export async function processPhoto(input: Buffer, declaredMime: string): Promise<{ gallery: PhotoVariant; thumbnail: PhotoVariant; inputBytes: number }> {
  if (!input.length || input.length > PHOTO_LIMITS.bytes) throw invalid();
  const format = signature(input);
  if (!format || declaredMime !== 'image/' + format) throw invalid();
  const options = { failOn: 'warning' as const, limitInputPixels: PHOTO_LIMITS.pixels, limitInputChannels: 4 };
  try {
    const meta = await sharp(input, options).metadata();
    if (meta.format !== format || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height || meta.width > PHOTO_LIMITS.side || meta.height > PHOTO_LIMITS.side) throw invalid();
    // APNG is not animated by every decoder: reject its animation control chunk explicitly.
    if (format === 'png') {
      for (let offset = 8; offset + 12 <= input.length;) {
        const size = input.readUInt32BE(offset);
        if (size > input.length - offset - 12) throw invalid();
        if (input.toString('ascii',offset+4,offset+8) === 'acTL') throw invalid();
        offset += size + 12;
      }
    }
    const variant = async (side: number, quality: number, maxBytes: number): Promise<PhotoVariant> => {
      // Sharp strips metadata by default; never call keepMetadata/withMetadata here.
      const {data,info} = await sharp(input, options).autoOrient()
        .resize(side,side,{fit:'inside',withoutEnlargement:true}).webp({quality})
        .timeout({seconds:20}).toBuffer({resolveWithObject:true});
      if (data.length > maxBytes) throw invalid();
      return {bytes:data,width:info.width,height:info.height,sha256:createHash('sha256').update(data).digest('hex')};
    };
    const gallery = await variant(1920,82,4*1024*1024);
    const thumbnail = await variant(640,80,1024*1024);
    return {gallery,thumbnail,inputBytes:input.length};
  } catch { throw invalid(); }
}

