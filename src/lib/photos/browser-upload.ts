'use client';

import { browserClient } from '../supabase/browser';
import { supabaseConfig } from '../supabase/config';

export class StagingUploadError extends Error {
  constructor(
    message: string,
    readonly aborted = false,
  ) {
    super(message);
  }
}

export async function uploadStagingFile(
  bucket: string,
  path: string,
  file: File,
  {
    onProgress,
    signal,
  }: {
    onProgress: (percent: number) => void;
    signal: AbortSignal;
  },
): Promise<void> {
  if (signal.aborted) {
    throw new StagingUploadError('Transferência cancelada.', true);
  }

  const client = browserClient();
  const { data: sessionData, error } = await client.auth.getSession();
  if (signal.aborted) throw new StagingUploadError('Transferência cancelada.', true);
  const token = sessionData.session?.access_token;
  if (error || !token) {
    throw new StagingUploadError('Sessão expirada ou sem autorização para transferir.');
  }

  const { url, key } = supabaseConfig();
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const endpoint = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      fn();
    };

    const onAbort = () => {
      xhr.abort();
      finish(() => reject(new StagingUploadError('Transferência cancelada.', true)));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    xhr.open('POST', endpoint, true);
    xhr.timeout = 180_000;
    xhr.ontimeout = () => finish(() => reject(new StagingUploadError('A transferência excedeu o tempo disponível. Repita para verificar a reserva.')));
    xhr.setRequestHeader('apikey', key);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        finish(resolve);
        return;
      }
      if (xhr.status === 413) {
        finish(() => reject(new StagingUploadError('A fotografia excede o limite de 12 MiB.')));
        return;
      }
      if (xhr.status === 415) {
        finish(() => reject(new StagingUploadError('Formato não autorizado. Utilize JPEG, PNG ou WebP.')));
        return;
      }
      if (xhr.status === 401 || xhr.status === 403) {
        finish(() => reject(new StagingUploadError('A sessão não tem autorização para carregar nesta reserva.')));
        return;
      }
      if (xhr.status === 409) {
        finish(() => reject(new StagingUploadError('A reserva já recebeu um original. Repita para retomar o processamento.')));
        return;
      }
      finish(() => reject(new StagingUploadError('Não foi possível transferir a fotografia para o armazenamento.')));
    };

    xhr.onerror = () => {
      finish(() => reject(new StagingUploadError('Falha de rede durante o carregamento da fotografia.')));
    };

    xhr.onabort = () => {
      finish(() => reject(new StagingUploadError('Transferência cancelada.', true)));
    };

    const formData = new FormData();
    formData.append('cacheControl', '0');
    formData.append('', file, file.name);
    xhr.send(formData);
  });
}
