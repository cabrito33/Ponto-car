import { createHash, randomUUID } from 'node:crypto';
import { supabaseConfig } from '../supabase/config';
import { PhotoError, type Variant } from './contracts';

export async function readBounded(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const buffer = Buffer.allocUnsafe(limit);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > limit - used) {
        await reader.cancel();
        throw new PhotoError('too_large');
      }
      buffer.set(value, used);
      used += value.byteLength;
    }
    return buffer.subarray(0, used);
  } finally { reader.releaseLock(); }
}

export type StoredBytes = { bytes: Buffer; mime: string };
export type Download = (bucket: string, path: string, limit: number) => Promise<StoredBytes>;

// The SDK's Blob reader buffers the whole response; the stream reader omits Content-Type.
// Use the same private GET endpoint with a hard byte ceiling and the caller's credential.
export function storageReader(token: string | null, signal: AbortSignal): Download {
  const { url, key } = supabaseConfig();
  return async (bucket, path, limit) => {
    const parts = [bucket, ...path.split('/')];
    if (parts.some(part => !/^[a-zA-Z0-9._-]+$/.test(part) || part === '.' || part === '..')) throw new PhotoError('storage_error');
    const response = await fetch(url + '/storage/v1/object/' + parts.join('/') + '?cacheNonce=' + randomUUID(), {
      headers: { apikey: key, ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), redirect: 'error', cache: 'no-store',
    });
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel();
      if (!response.ok) throw new PhotoError([400,403,404].includes(response.status) ? 'source_missing' : 'storage_error');
      throw new PhotoError('too_large');
    }
    return { bytes: await readBounded(response.body, limit), mime: response.headers.get('content-type') ?? '' };
  };
}

export function verifyBytes(input: StoredBytes, expected: Variant) {
  if (input.mime !== 'image/webp' || expected.size !== input.bytes.length ||
    createHash('sha256').update(new Uint8Array(input.bytes)).digest('hex') !== expected.sha256) throw new PhotoError('output_invalid');
  return input.bytes;
}
