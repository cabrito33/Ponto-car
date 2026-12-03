'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadStagingFile, StagingUploadError } from '@/lib/photos/browser-upload';
import type { PublicOperation } from '@/lib/photos/contracts';
import type { AdminPhotoItem, VehiclePhotosState } from '@/lib/photos/server-ops';

const MAX_PHOTOS = 30;
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_UPLOAD_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_CONCURRENT_UPLOADS = 2;

type QueueItem = {
  operationId: string;
  file: File;
  previewUrl: string;
  status: 'queued' | 'reserving' | 'uploading' | 'uploaded' | 'processing' | 'done' | 'failed' | 'cancelled' | 'invalid' | 'withdrawn' | 'cancelling';
  progress: number;
  occupiesSlot: boolean;
  error: string | null;
};

type GalleryDraftItem = {
  id: string;
  alt: string;
  is_primary: boolean;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function stateBadge(state: AdminPhotoItem['photo_state']) {
  if (state === 'published') return 'Publicada';
  if (state === 'ready') return 'Rascunho validado';
  return 'Original legado (privado)';
}

function opStateLabel(state: PublicOperation['state']) {
  switch (state) {
    case 'reserved': return 'Reserva pendente';
    case 'uploaded': return 'Pronta para processar';
    case 'processing': return 'A processar no servidor';
    case 'failed': return 'Falhada';
    case 'cancelled': return 'Cancelada';
    case 'ready': return 'Concluída';
  }
}

const toDraft = (image: AdminPhotoItem): GalleryDraftItem => ({ id: image.id, alt: image.alt, is_primary: image.is_primary });
type PhotoReply = Partial<VehiclePhotosState> & { mutationRevision?: number; operation?: PublicOperation };
function isSnapshot(reply: PhotoReply): reply is VehiclePhotosState & PhotoReply {
  return !!reply && Number.isSafeInteger(reply.revision) && typeof reply.publication === 'string'
    && Array.isArray(reply.images) && Array.isArray(reply.operations);
}
class PhotoClientError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}
function messageOf(error: unknown) {
  return error instanceof PhotoClientError || error instanceof StagingUploadError
    ? error.message : 'Não foi possível contactar o serviço. Verifique a ligação e tente novamente.';
}

export function PhotoManager({
  vehicleId,
  vehicleTitle,
  initialState,
  vehicleDirty,
  onRevisionChange, onLockChange, onConflict, savingVehicle, stale,
}: {
  vehicleId: string;
  vehicleTitle: string;
  initialState: VehiclePhotosState;
  vehicleDirty: boolean;
  onRevisionChange: (base: number, next: number) => void;
  onLockChange: (locked: boolean) => void;
  onConflict: () => void;
  savingVehicle: boolean;
  stale: boolean;
}) {
  const revisionRef = useRef(initialState.revision);
  const conflictRef = useRef(stale);
  const [images, setImages] = useState(initialState.images);
  const [publication, setPublication] = useState(initialState.publication);
  const [serverOps, setServerOps] = useState(initialState.operations);
  const [galleryDraft, setGalleryDraft] = useState(() => initialState.images.map(toDraft));
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [draggingOver, setDraggingOver] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<AdminPhotoItem | null>(null);
  const [bustTokens, setBustTokens] = useState<Record<string, number>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lightbox = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const abortsRef = useRef(new Map<string, AbortController>());
  const previewUrlsRef = useRef(new Set<string>());
  const attempted = useRef(new Set<string>());
  const jobs = useRef(new Map<string, Promise<void>>());
  const waiting = useRef<Array<() => void>>([]);
  const active = useRef(0);
  const operationChain = useRef<Promise<void>>(Promise.resolve());
  const transitionIds = useRef(new Map<string, string>());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    const aborts = abortsRef.current;
    return () => {
      for (const ctrl of aborts.values()) ctrl.abort();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    if (!lightboxImage) return;
    const dialog = lightbox.current;
    dialog?.showModal();
    const trigger = opener.current;
    return () => { dialog?.close(); trigger?.focus(); };
  }, [lightboxImage]);

  const galleryDirty = galleryDraft.some((draft, index) => {
    const image = images[index];
    return !image || draft.id !== image.id || draft.alt !== image.alt || draft.is_primary !== image.is_primary;
  }) || galleryDraft.length !== images.length;
  const queueBusy = queue.some(q => !['done', 'failed', 'invalid', 'cancelled', 'withdrawn'].includes(q.status));
  const editBlocked = actionBusy || queueBusy || savingVehicle || stale || publication === 'archived';
  const actionsBlocked = editBlocked || galleryDirty;
  const uploadBlocked = actionBusy || savingVehicle || stale || publication === 'archived' || galleryDirty;
  useEffect(() => { onLockChange(actionBusy || queueBusy || galleryDirty); }, [actionBusy, queueBusy, galleryDirty, onLockChange]);

  const remoteOnly = serverOps.filter(op => !queue.some(q => q.operationId === op.id));
  const localReservations = queue.filter(item => item.occupiesSlot && !['done', 'cancelled', 'withdrawn'].includes(item.status));
  const usedSlots = images.length + remoteOnly.filter(op => op.kind === 'upload').length + localReservations.length;
  const readyImages = images.filter(i => i.photo_state === 'ready');

  function markConflict() {
    conflictRef.current = true;
    onConflict();
  }

  function syncState(state: VehiclePhotosState, base?: number, mutationRevision?: number) {
    const previous = revisionRef.current;
    if (state.revision < previous) return;
    if (state.revision !== previous) {
      if (!conflictRef.current && base === previous && mutationRevision === state.revision) {
        onRevisionChange(base, state.revision);
      } else {
        markConflict();
        // An intervening write may have replaced the gallery that was just saved.
        // Keep the editable copy until the operator explicitly refreshes it.
        if (base !== undefined) return;
      }
    }
    revisionRef.current = state.revision;
    setPublication(state.publication);
    setImages(state.images);
    setServerOps(state.operations);
    setGalleryDraft(state.images.map(toDraft));
  }

  async function post(payload: Record<string, unknown>): Promise<PhotoReply> {
    const res = await fetch(`/admin/viaturas/${vehicleId}/fotos/operacoes`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data || typeof data !== 'object') throw new PhotoClientError('Resposta inválida do serviço de fotografias.');
    if (!res.ok) {
      if (data.code === 'revision_conflict') markConflict();
      throw new PhotoClientError(data.error || 'Não foi possível concluir o pedido.', data.code);
    }
    return data;
  }

  function applyReply(data: PhotoReply, base?: number) {
    if (!isSnapshot(data)) throw new PhotoClientError('A resposta da galeria está incompleta. Atualize as fotografias.');
    syncState(data, base, data.mutationRevision);
  }

  async function refreshFromServer() {
    const res = await fetch(`/admin/viaturas/${vehicleId}/fotos`, { cache: 'no-store' });
    if (!res.ok) throw new PhotoClientError('Não foi possível atualizar o estado das fotografias.');
    applyReply(await res.json());
  }

  async function runAction(fn: () => Promise<void>) {
    setActionBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try { await fn(); }
    catch (error) { setErrorMessage(messageOf(error)); }
    finally { setActionBusy(false); }
  }

  function serialized<T>(fn: () => Promise<T>): Promise<T> {
    const run = operationChain.current.then(fn);
    operationChain.current = run.then(() => undefined, () => undefined);
    return run;
  }

  function updateQueueItem(id: string, patch: Partial<QueueItem>) {
    setQueue(prev => prev.map(item => item.operationId === id ? { ...item, ...patch } : item));
  }

  function currentRevision() {
    if (conflictRef.current) throw new PhotoClientError('Recarregue a ficha para resolver o conflito de revisão.');
    return revisionRef.current;
  }

  async function processOperation(id: string, signal?: AbortSignal) {
    await serialized(async () => {
      for (let attempt = 0; ; attempt++) {
        signal?.throwIfAborted();
        if (signal) updateQueueItem(id, { status: 'processing' });
        const base = currentRevision();
        try {
          const result = await post({ action: 'process', operationId: id, revision: base });
          signal?.throwIfAborted();
          if (result.operation?.state !== 'ready') throw new PhotoClientError('Conclusão por confirmar. Consulte a operação.');
          // A single photo_finish writes one image and advances the vehicle once.
          // A replay can prove that step only if it immediately follows this base.
          applyReply(result, result.mutationRevision === base + 1 ? base : undefined);
          const imageId = result.operation.image;
          setBustTokens(prev => ({ ...prev, [imageId]: Date.now() }));
          return;
        } catch (error) {
          if (!(error instanceof PhotoClientError) || error.code !== 'busy' || attempt >= 3) throw error;
          await new Promise(resolve => setTimeout(resolve, 1200 * (attempt + 1)));
        }
      }
    });
  }

  async function runUpload(item: QueueItem, signal: AbortSignal, retry: boolean) {
    const id = item.operationId;
    try {
      const op = await serialized(async () => {
        signal.throwIfAborted();
        const base = currentRevision();
        attempted.current.add(id);
        updateQueueItem(id, { status: 'reserving' });
        try {
          return (await post({ action: 'reserve', kind: 'upload', operationId: id, revision: base })).operation;
        } catch (error) {
          if (error instanceof PhotoClientError && ['capacity', 'revision_conflict'].includes(error.code ?? '')) {
            attempted.current.delete(id);
            updateQueueItem(id, { occupiesSlot: false });
          }
          throw error;
        }
      });
      signal.throwIfAborted();
      if (!op) throw new PhotoClientError('A reserva não devolveu a operação esperada.');
      if (op.state === 'cancelled') {
        updateQueueItem(id, { status: 'cancelled', error: null });
        return;
      }
      let needsUpload = op.state === 'reserved';
      if (needsUpload && retry) {
        // A resposta do Storage pode ter-se perdido depois de o original ficar guardado.
        await serialized(async () => {
          signal.throwIfAborted();
          try {
            await post({ action: 'start', operationId: id, revision: currentRevision() });
            needsUpload = false;
          } catch (error) {
            if (!(error instanceof PhotoClientError) || error.code !== 'source_missing') throw error;
          }
        });
      }
      signal.throwIfAborted();
      if (needsUpload) {
        if (!op.upload) throw new PhotoClientError('A reserva não devolveu um destino de transferência.');
        updateQueueItem(id, { status: 'uploading', progress: 0 });
        await uploadStagingFile(op.upload.bucket, op.upload.path, item.file, {
          signal,
          onProgress: progress => updateQueueItem(id, { progress }),
        });
      }
      signal.throwIfAborted();
      updateQueueItem(id, { status: 'uploaded', progress: 100 });
      await processOperation(id, signal);
      signal.throwIfAborted();
      updateQueueItem(id, { status: 'done', error: null });
      setStatusMessage('Fotografia validada e otimizada.');
    } catch (error) {
      if (!signal.aborted) updateQueueItem(id, { status: 'failed', error: messageOf(error) });
    }
  }

  function schedule(item: QueueItem, retry = false) {
    const id = item.operationId;
    if (jobs.current.has(id)) return;
    const ctrl = new AbortController();
    abortsRef.current.set(id, ctrl);
    updateQueueItem(id, { status: 'queued', occupiesSlot: true, error: null });
    const job = new Promise<void>(resolve => {
      const start = () => {
        active.current++;
        void runUpload(item, ctrl.signal, retry).finally(() => {
          active.current--;
          jobs.current.delete(id);
          waiting.current.shift()?.();
          resolve();
        });
      };
      if (active.current < MAX_CONCURRENT_UPLOADS) start();
      else waiting.current.push(start);
    });
    jobs.current.set(id, job);
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || uploadBlocked || usedSlots >= MAX_PHOTOS) return;
    const files = Array.from(fileList);
    const created: QueueItem[] = [];
    let free = MAX_PHOTOS - usedSlots;
    for (const file of files) {
      const invalid = !file.size ? 'O ficheiro está vazio.'
        : file.size > MAX_UPLOAD_BYTES ? 'A fotografia excede o limite de 12 MiB.'
        : !ALLOWED_UPLOAD_MIMES.has(file.type) ? 'Formato não autorizado. Utilize JPEG, PNG ou WebP estático.'
        : free === 0 ? 'A viatura atingiu o limite de 30 fotografias e reservas.' : null;
      const previewUrl = invalid ? '' : URL.createObjectURL(file);
      if (previewUrl) previewUrlsRef.current.add(previewUrl);
      if (!invalid) free--;
      created.push({ operationId: crypto.randomUUID(), file, previewUrl, status: invalid ? 'invalid' : 'queued',
        progress: 0, occupiesSlot: !invalid, error: invalid });
    }
    setQueue(prev => [...created, ...prev]);
    setErrorMessage('');
    for (const item of created) if (!item.error) schedule(item);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function cancelOperation(id: string) {
    let op: PublicOperation | undefined;
    try {
      op = (await post({ action: 'cancel', operationId: id })).operation;
    } catch (error) {
      if (error instanceof PhotoClientError && error.code === 'not_found' && attempted.current.has(id)) {
        // Ordenar a libertação após uma reserva cuja resposta se perdeu.
        await post({ action: 'reserve', kind: 'upload', revision: currentRevision(), operationId: id });
        op = (await post({ action: 'cancel', operationId: id })).operation;
      } else {
        op = (await post({ action: 'status', operationId: id })).operation;
        if (!op || !['ready', 'cancelled'].includes(op.state)) throw error;
      }
    }
    if (op?.state === 'ready') {
      try { await refreshFromServer(); }
      catch (error) { setErrorMessage(messageOf(error)); markConflict(); }
      setStatusMessage('A fotografia já estava concluída. Pode removê-la na galeria.');
      return 'done';
    }
    if (op?.state !== 'cancelled') throw new PhotoClientError('O servidor ainda não confirmou o cancelamento.');
    setServerOps(prev => prev.filter(o => o.id !== id));
    return 'cancelled';
  }

  async function cancelQueueItem(item: QueueItem) {
    const id = item.operationId;
    abortsRef.current.get(id)?.abort();
    if (!attempted.current.has(id)) {
      updateQueueItem(id, { status: 'withdrawn', error: null });
      return;
    }
    updateQueueItem(id, { status: 'cancelling', error: null });
    try {
      if (item.status === 'reserving' || item.status === 'queued') await jobs.current.get(id);
      if (!attempted.current.has(id)) {
        updateQueueItem(id, { status: 'withdrawn', error: null });
        return;
      }
      updateQueueItem(id, { status: await cancelOperation(id), error: null });
    } catch (error) { updateQueueItem(id, { status: 'failed', error: messageOf(error) }); }
  }

  function retryServerOp(op: PublicOperation) {
    return runAction(async () => {
      await processOperation(op.id);
      setStatusMessage('Operação pendente concluída.');
    });
  }

  function cancelServerOp(op: PublicOperation) {
    return runAction(async () => {
      if (await cancelOperation(op.id) === 'cancelled') setStatusMessage('Operação pendente cancelada.');
    });
  }

  function moveGalleryItem(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= galleryDraft.length || fromIndex === toIndex) return;
    setGalleryDraft((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setStatusMessage(`Fotografia movida para a posição ${toIndex + 1} de ${galleryDraft.length}. Guarde a galeria para aplicar.`);
  }

  function setPrimaryImage(targetId: string) {
    setGalleryDraft((prev) => prev.map((d) => ({ ...d, is_primary: d.id === targetId })));
    setStatusMessage('Fotografia principal selecionada. Guarde a galeria para aplicar.');
  }

  function updateAltText(targetId: string, alt: string) {
    setGalleryDraft((prev) => prev.map((d) => (d.id === targetId ? { ...d, alt } : d)));
  }

  function handleSaveGallery() {
    return runAction(async () => {
      if (galleryDraft.some(item => !item.alt.trim() || item.alt.trim().length > 240)) {
        throw new PhotoClientError('Cada fotografia requer texto alternativo entre 1 e 240 caracteres.');
      }
      const base = currentRevision();
      const result = await post({ action: 'edit_gallery', revision: base, items: galleryDraft.map(d => ({ ...d, alt: d.alt.trim() })) });
      applyReply(result, base);
      setStatusMessage('Ordem, capa e textos alternativos guardados.');
    });
  }

  async function transition(imageId: string, kind: 'publish' | 'reprocess') {
    const key = kind + imageId;
    const existing = transitionIds.current.get(key);
    const id = existing ?? crypto.randomUUID();
    transitionIds.current.set(key, id);
    await post({ action: 'reserve', kind, imageId, operationId: id, revision: currentRevision() });
    await processOperation(id);
    transitionIds.current.delete(key);
    setStatusMessage(kind === 'publish' ? 'Fotografia publicada.' : 'Fotografia reprocessada.');
  }
  function handlePublishAllReady() {
    return runAction(async () => {
      for (const img of readyImages) await transition(img.id, 'publish');
    });
  }
  function executeRemove(imageId: string, mode: 'unpublish' | 'remove') {
    return runAction(async () => {
      const base = currentRevision();
      applyReply(await post({ action: 'remove', imageId, mode, revision: base }), base);
      setConfirmRemoveId(null);
      setStatusMessage(mode === 'remove' ? 'Fotografia removida da ficha.' : 'Publicação retirada. A fotografia está em rascunho privado.');
    });
  }

  const imagesById = useMemo(() => new Map(images.map((i) => [i.id, i])), [images]);

  return (
    <section aria-labelledby="gestor-fotos-titulo" className="admin-photo-section">
      <div className="admin-photo-header">
        <div>
          <h2 id="gestor-fotos-titulo">Fotografias de {vehicleTitle}</h2>
          <p className="admin-muted">
            JPEG, PNG ou WebP estáticos até 12 MiB e 40 MP. Originais carregados diretamente para área privada e convertidos para WebP sem metadados EXIF/GPS.
          </p>
        </div>
        <div className="admin-photo-counter" aria-live="polite">
          <strong>{usedSlots} / {MAX_PHOTOS} fotografias</strong>
          {readyImages.length > 0 && (
            <button
              type="button"
              disabled={actionsBlocked}
              onClick={handlePublishAllReady}
              className="admin-cta"
              title={galleryDirty ? 'Guarde as alterações da galeria antes de publicar.' : undefined}
            >
              {`Publicar prontas (${readyImages.length})`}
            </button>
          )}
        </div>
      </div>

      {publication !== 'published' && (
        <p className="admin-note">
          Nota: esta viatura está atualmente em <strong>{publication === 'archived' ? 'Arquivado' : 'Rascunho'}</strong>. Mesmo que publique fotografias, estas só ficam visíveis ao público quando o estado de publicação da viatura for <strong>Publicado</strong>.
        </p>
      )}

      {vehicleDirty && (
        <p className="admin-note" role="status">
          Tem alterações por guardar no formulário acima; operações na galeria mantêm os campos preenchidos sem os apagar.
        </p>
      )}

      {stale && (
        <div role="alert" className="message admin-conflict-box">
          <p>
            A viatura foi alterada noutra sessão (revisão desatualizada).
            A gravação da ficha exige recarregamento.
            {vehicleDirty ? ' Existem campos editados no formulário acima que ainda não foram guardados.' : ''}
          </p>
          <div className="admin-actions-row">
            {galleryDirty && <button type="button" onClick={() => { if (window.confirm("Descartar as alterações locais da galeria?")) setGalleryDraft(images.map(toDraft)); }}>Descartar alterações da galeria</button>}
            <button type="button" disabled={actionBusy || queueBusy || galleryDirty} onClick={() => runAction(refreshFromServer)}>
              Atualizar apenas fotografias (mantém formulário)
            </button>
            <button type="button" disabled={queueBusy || actionBusy} onClick={() => { if ((!vehicleDirty && !galleryDirty) || window.confirm("Recarregar e descartar as alterações locais da ficha e da galeria?")) window.location.reload(); }}>
              Recarregar ficha completa
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="message">
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <p role="status" className="message">
          {statusMessage}
        </p>
      )}

      {/* Dropzone & accessible multiple upload */}
      <div
        className={`admin-dropzone ${draggingOver ? 'is-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingOver(!uploadBlocked && usedSlots < MAX_PHOTOS);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingOver(false);
          handleFilesSelected(e.dataTransfer.files);
        }}
      >
        <Upload aria-hidden="true" />
        <div>
          <strong>Arraste fotografias para aqui ou escolha ficheiros</strong>
          <p className="admin-muted">
            Seleção individual ou múltipla (máximo {MAX_PHOTOS} fotografias por viatura).
          </p>
        </div>
        <label className="admin-upload-trigger">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            aria-label="Selecionar fotografias para carregar"
            disabled={usedSlots >= MAX_PHOTOS || uploadBlocked}
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="sr-only"
          />
          <span className="admin-cta">Selecionar fotografias</span>
        </label>
      </div>

      {/* Upload & processing queue */}
      {queue.length > 0 && (
        <div className="admin-card">
          <div className="admin-photo-header">
            <h3>Fila de carregamento ({queue.length})</h3>
            <button
              type="button"
              onClick={() =>
                setQueue((prev) =>
                  prev.filter((q) => {
                    const keep = !['done', 'cancelled', 'invalid', 'withdrawn'].includes(q.status);
                    if (!keep) {
                      if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
                      abortsRef.current.delete(q.operationId);
                      attempted.current.delete(q.operationId);
                      previewUrlsRef.current.delete(q.previewUrl);
                    }
                    return keep;
                  }),
                )
              }
            >
              Limpar concluídos
            </button>
          </div>
          <ul className="admin-queue-list">
            {queue.map((item) => (
              <li key={item.operationId} className="admin-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {item.previewUrl && <img src={item.previewUrl} alt="" width={72} height={54} className="admin-thumb" />}
                <div className="flex-1 min-w-0">
                  <strong className="admin-filename">{item.file.name}</strong>
                  <p className="admin-muted">{formatBytes(item.file.size)}</p>
                  {item.status === 'uploading' && (
                    <div className="admin-progress-wrap">
                      <progress max={100} value={item.progress} aria-label={`Progresso de ${item.file.name}`} />
                      <span>A transferir · {item.progress}%</span>
                    </div>
                  )}
                  {(item.status === 'queued' || item.status === 'reserving') && <span>Na fila · aguarda envio…</span>}
                  {item.status === 'uploaded' && <span>Transferido · aguarda validação no servidor…</span>}
                  {item.status === 'processing' && <span>A validar bytes e a gerar WebP…</span>}
                  {item.status === 'done' && (
                    <span className="admin-ok">
                      <CheckCircle2 aria-hidden="true" /> Concluída
                    </span>
                  )}
                  {item.status === 'withdrawn' && <span>Retirada da fila antes da reserva.</span>}
                  {item.status === 'cancelling' && <span>A confirmar cancelamento…</span>}
                  {item.status === 'cancelled' && <span>Cancelada</span>}
                  {(item.status === 'failed' || item.status === 'invalid') && (
                    <span role="alert" className="admin-error-text">
                      Falhou · {item.error}
                    </span>
                  )}
                </div>
                <div className="admin-actions-row">
                  {item.status === 'failed' && (
                    <button type="button" disabled={uploadBlocked || (!item.occupiesSlot && usedSlots >= MAX_PHOTOS)} onClick={() => schedule(item, true)}>
                      <RefreshCw aria-hidden="true" /> Tentar novamente
                    </button>
                  )}
                  {['queued', 'reserving', 'uploading', 'uploaded', 'processing', 'failed'].includes(item.status) && (
                    <button type="button" disabled={actionBusy || savingVehicle || galleryDirty} onClick={() => cancelQueueItem(item)}>
                      <X aria-hidden="true" /> Cancelar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pending / failed server operations recoverable across reloads */}
      {remoteOnly.length > 0 && (
        <div className="admin-card">
          <h3>Operações pendentes na base de dados ({remoteOnly.length})</h3>
          {remoteOnly.map((op) => (
            <div className="admin-row" key={op.id}>
              <div className="flex-1 min-w-0">
                <strong>{op.kind === 'publish' ? 'Publicação' : op.kind === 'reprocess' ? 'Reprocessamento' : 'Carregamento'} · {opStateLabel(op.state)}</strong>
                {op.failure && <p className="admin-error-text">Motivo: {op.failure}</p>}
              </div>
              <div className="admin-actions-row">
                {(op.state !== 'ready' && op.state !== 'cancelled') && (
                  <button type="button" disabled={actionsBlocked} onClick={() => retryServerOp(op)}>
                    Retomar processamento
                  </button>
                )}
                {op.state !== 'ready' && (
                  <button type="button" disabled={actionsBlocked} onClick={() => cancelServerOp(op)}>
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Existing gallery */}
      {galleryDraft.length > 0 ? (
        <div className="admin-card">
          <div className="admin-photo-header">
            <div>
              <h3>Galeria guardada ({galleryDraft.length})</h3>
              <p className="admin-muted">
                Arraste para reordenar ou utilize os botões de posição. Defina a fotografia principal e o texto alternativo.
              </p>
            </div>
            <button
              type="button"
              disabled={!galleryDirty || editBlocked}
              onClick={handleSaveGallery}
              className={galleryDirty ? 'admin-cta' : undefined}
            >
              {actionBusy && galleryDirty ? 'A guardar galeria…' : 'Guardar ordem, principal e legendas'}
            </button>
          </div>

          <ul className="admin-gallery-grid">
            {galleryDraft.map((draft, index) => {
              const img = imagesById.get(draft.id);
              if (!img) return null;
              const isBusy = editBlocked;
              const token = bustTokens[img.id] ? `?t=${bustTokens[img.id]}` : '';
              return (
                <li
                  key={img.id}
                  draggable={!isBusy}
                  onDragStart={() => setDraggedId(img.id)}
                  onDragOver={(e) => {
                    if (draggedId && draggedId !== img.id) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (editBlocked || !draggedId || draggedId === img.id) return;
                    const fromIdx = galleryDraft.findIndex((g) => g.id === draggedId);
                    moveGalleryItem(fromIdx, index);
                    setDraggedId(null);
                  }}
                  onDragEnd={() => setDraggedId(null)}
                  className={`admin-photo-card ${draggedId === img.id ? 'is-dragging' : ''}`}
                >
                  <div className="admin-photo-preview-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/admin/fotos/${img.id}${token}`}
                      alt={draft.alt}
                      className="admin-photo-img"
                    />
                    <span className={`admin-badge state-${img.photo_state}`}>
                      {stateBadge(img.photo_state)}
                    </span>
                    {draft.is_primary && <span className="admin-badge is-primary">Principal</span>}
                  </div>

                  <div className="admin-photo-meta">
                    <span className="admin-muted">
                      Posição {index + 1} de {galleryDraft.length}
                      {img.manifest ? ` · ${img.manifest.gallery.width}×${img.manifest.gallery.height} px` : ''}
                    </span>

                    <label>
                      Texto alternativo
                      <input
                        type="text"
                        value={draft.alt}
                        disabled={isBusy}
                        maxLength={240}
                        required
                        aria-label={`Texto alternativo da fotografia ${index + 1}`}
                        onChange={(e) => updateAltText(img.id, e.target.value)}
                      />
                    </label>

                    <div className="admin-actions-row">
                      <button
                        type="button"
                        disabled={index === 0 || isBusy}
                        aria-label={`Mover fotografia ${index + 1} para trás`}
                        onClick={() => moveGalleryItem(index, index - 1)}
                      >
                        <ArrowUp aria-hidden="true" /> Trás
                      </button>
                      <button
                        type="button"
                        disabled={index === galleryDraft.length - 1 || isBusy}
                        aria-label={`Mover fotografia ${index + 1} para a frente`}
                        onClick={() => moveGalleryItem(index, index + 1)}
                      >
                        <ArrowDown aria-hidden="true" /> Frente
                      </button>
                      {!draft.is_primary && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPrimaryImage(img.id)}
                        >
                          <Star aria-hidden="true" /> Principal
                        </button>
                      )}
                      <button type="button" onClick={e => { opener.current = e.currentTarget; setLightboxImage(img); }}>
                        <Eye aria-hidden="true" /> Ampliar
                      </button>
                    </div>

                    <div className="admin-actions-row">
                      {img.photo_state === 'legacy' && (
                        <button
                          type="button"
                          disabled={isBusy || galleryDirty}
                          onClick={() => runAction(() => transition(img.id, 'reprocess'))}
                        >
                          Reprocessar WebP
                        </button>
                      )}
                      {img.photo_state === 'ready' && (
                        <button
                          type="button"
                          disabled={isBusy || galleryDirty || publication === 'archived'}
                          onClick={() => runAction(() => transition(img.id, 'publish'))}
                          className="admin-cta"
                        >
                          Publicar
                        </button>
                      )}
                      {img.photo_state === 'published' && (
                        <button
                          type="button"
                          disabled={isBusy || galleryDirty}
                          onClick={() => executeRemove(img.id, 'unpublish')}
                        >
                          Retirar publicação
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionsBlocked}
                        aria-label={`Remover fotografia ${index + 1}`}
                        onClick={() => setConfirmRemoveId(img.id)}
                      >
                        <Trash2 aria-hidden="true" /> Remover
                      </button>
                    </div>

                    {confirmRemoveId === img.id && (
                      <div role="group" aria-label="Confirmar eliminação da fotografia" className="admin-confirm-box">
                        <p>
                          Confirmar remoção desta fotografia?
                          {img.photo_state === 'published'
                            ? ' Será retirada de imediato do catálogo público.'
                            : ' Será eliminada da ficha.'}
                        </p>
                        <div className="admin-actions-row">
                          <button
                            type="button"
                            disabled={actionsBlocked}
                            className="admin-cta"
                            onClick={() => executeRemove(img.id, 'remove')}
                          >
                            Confirmar remoção
                          </button>
                          <button type="button" onClick={() => setConfirmRemoveId(null)}>
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="admin-card admin-muted">Ainda não existem fotografias associadas a esta viatura.</p>
      )}

      {lightboxImage && (
        <dialog
          ref={lightbox}
          onCancel={e => { e.preventDefault(); setLightboxImage(null); }}
          aria-label="Pré-visualização da fotografia"
          className="admin-lightbox"
        >
          <div className="admin-photo-header">
            <strong>{lightboxImage.alt}</strong>
            <button type="button" onClick={() => setLightboxImage(null)}>
              Fechar
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/admin/fotos/${lightboxImage.id}?variante=galeria${bustTokens[lightboxImage.id] ? `&t=${bustTokens[lightboxImage.id]}` : ''}`}
            alt={lightboxImage.alt}
            className="admin-lightbox-img"
          />
        </dialog>
      )}
    </section>
  );
}
