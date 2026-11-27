import sharp from 'sharp';
import { createHash } from 'node:crypto';

export const PHOTO_LIMITS = { bytes: 12 * 1024 * 1024, pixels: 40_000_000, side: 12_000 } as const;
export type PhotoVariant = { bytes: Buffer; width: number; height: number; sha256: string };
const invalid = () => new Error('Fotografia inválida. Utilize JPEG, PNG ou WebP estático, até 12 MiB e 40 megapíxeis.');
// Inspect the container before libwebp can allocate its canvas during metadata().
export function inspectWebpHeader(b: Buffer): { width: number; height: number } {
  if (b.length < 20 || b.readUInt32LE(4) !== b.length - 8) throw invalid();
  let dimensions: { width: number; height: number } | undefined;
  for (let offset = 12; offset < b.length;) {
    if (offset + 8 > b.length) throw invalid();
    const kind = b.toString('latin1', offset, offset + 4), size = b.readUInt32LE(offset + 4), start = offset + 8;
    if (size > b.length - start || kind === 'ANIM' || kind === 'ANMF') throw invalid();
    let width = 0, height = 0;
    if (kind === 'VP8X') {
      if (offset !== 12 || size !== 10 || (b[start] & 2)) throw invalid();
      width = 1 + b.readUIntLE(start + 4, 3); height = 1 + b.readUIntLE(start + 7, 3);
    } else if (kind === 'VP8 ') {
      if (size < 10 || b[start + 3] !== 157 || b[start + 4] !== 1 || b[start + 5] !== 42) throw invalid();
      width = b.readUInt16LE(start + 6) & 16383; height = b.readUInt16LE(start + 8) & 16383;
    } else if (kind === 'VP8L') {
      if (size < 5 || b[start] !== 47) throw invalid();
      const bits = b.readUInt32LE(start + 1);
      width = (bits & 16383) + 1; height = ((bits >>> 14) & 16383) + 1;
    }
    if (width || height) {
      if (!width || !height || width > PHOTO_LIMITS.side || height > PHOTO_LIMITS.side || width * height > PHOTO_LIMITS.pixels) throw invalid();
      dimensions ??= { width, height };
    }
    offset = start + size + (size % 2);
    if (offset > b.length) throw invalid();
  }
  if (!dimensions) throw invalid();
  return dimensions;
}
function signature(b: Buffer): string | undefined {
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpeg';
  if (b.length >= 8 && [137,80,78,71,13,10,26,10].every((value,index) => b[index] === value)) return 'png';
  if (b.length >= 12 && b.toString('latin1',0,4) === 'RIFF' && b.toString('latin1',8,12) === 'WEBP') return 'webp';
}
export async function processPhoto(input: Buffer, declaredMime: string): Promise<{ gallery: PhotoVariant; thumbnail: PhotoVariant; inputBytes: number }> {
  if (!input.length || input.length > PHOTO_LIMITS.bytes) throw invalid();
  const format = signature(input);
  if (!format || declaredMime !== 'image/' + format) throw invalid();
  if (format === 'webp') inspectWebpHeader(input);
  const options = { failOn: 'warning' as const, limitInputPixels: PHOTO_LIMITS.pixels, limitInputChannels: 4 };
  try {
    const meta = await sharp(input, options).metadata();
    if (meta.format !== format || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height || meta.width > PHOTO_LIMITS.side || meta.height > PHOTO_LIMITS.side) throw invalid();
    // APNG is not animated by every decoder: reject its animation control chunk explicitly.
    if (format === 'png') {
      let ended = false;
      for (let offset = 8; offset + 12 <= input.length;) {
        const size = input.readUInt32BE(offset);
        if (size > input.length - offset - 12) throw invalid();
        if (input.toString('latin1',offset+4,offset+8) === 'acTL') throw invalid();
        if (input.toString('latin1',offset+4,offset+8) === 'IEND') {
          if (size !== 0 || offset + 12 !== input.length || input.readUInt32BE(offset+8) !== 0xae426082) throw invalid();
          ended = true;
        }
        offset += size + 12;
      }
      if (!ended) throw invalid();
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


