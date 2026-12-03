'use client';
import Image from 'next/image';
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { CarPhotoPlaceholder } from './CarPhotoPlaceholder';
import type { CarPhoto } from '@/lib/types';

export type GalleryPhoto = CarPhoto;

function Photo({ photo, priority = false }: { photo: GalleryPhoto; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <CarPhotoPlaceholder label="Fotografia indisponível" />
  ) : (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      unoptimized={photo.src.startsWith('/media/')}
      priority={priority}
      sizes="(max-width: 1024px) 100vw, 66vw"
      className="object-contain"
      onError={() => setFailed(true)}
    />
  );
}

export function CarGallery({ photos }: { photos: GalleryPhoto[] }) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const index = Math.min(selected, Math.max(0, photos.length - 1));
  const step = (direction: number) => setSelected((index + direction + photos.length) % photos.length);

  useEffect(() => {
    if (!expanded) return;
    const el = dialog.current;
    const trigger = opener.current;
    el?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      el?.close();
      document.body.style.overflow = previous;
      trigger?.focus();
    };
  }, [expanded]);

  if (!photos.length) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-line bg-bg-2">
        <CarPhotoPlaceholder label="Fotografias por disponibilizar" />
      </div>
    );
  }

  const swipe = {
    onTouchStart(event: TouchEvent) {
      const first = event.touches[0];
      touch.current = event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
    },
    onTouchEnd(event: TouchEvent) {
      const start = touch.current;
      touch.current = null;
      if (!start || photos.length < 2) return;
      const dx = event.changedTouches[0].clientX - start.x;
      const dy = event.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    },
    onTouchCancel() { touch.current = null; },
  };

  const navigation = (
    <div className="flex justify-between items-center gap-3 py-3">
      <button
        type="button"
        disabled={photos.length < 2}
        onClick={() => step(-1)}
        aria-label="Fotografia anterior"
        className="min-w-[44px] min-h-[44px] px-4 py-2 bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/50 rounded-lg disabled:opacity-40 transition-colors"
      >
        ←
      </button>
      <span aria-live="polite" className="text-sm font-semibold tabular-nums text-text-muted">
        {index + 1} / {photos.length}
      </span>
      <button
        type="button"
        disabled={photos.length < 2}
        onClick={() => step(1)}
        aria-label="Fotografia seguinte"
        className="min-w-[44px] min-h-[44px] px-4 py-2 bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/50 rounded-lg disabled:opacity-40 transition-colors"
      >
        →
      </button>
    </div>
  );

  return (
    <section aria-label="Galeria de fotografias">
      <button
        ref={opener}
        {...swipe}
        type="button"
        aria-label={`Ampliar fotografia · ${photos[index].alt}`}
        onClick={() => setExpanded(true)}
        className="relative block aspect-[4/3] w-full rounded-2xl overflow-hidden shadow-card bg-bg-2 border border-line hover:border-brand/50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
      >
        <Photo key={photos[index].src} photo={photos[index]} priority />
        <span className="absolute bottom-3 right-3 bg-bg-0/85 text-text border border-line rounded-lg px-3 py-2 text-xs font-semibold backdrop-blur-sm">
          Ampliar · {index + 1}/{photos.length}
        </span>
      </button>
      {navigation}
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Miniaturas">
          {photos.map((p, i) => (
            <button
              key={p.src}
              type="button"
              onClick={() => setSelected(i)}
              aria-label={`Selecionar fotografia ${i + 1} de ${photos.length}`}
              aria-pressed={index === i}
              className={`relative shrink-0 w-24 h-20 rounded-lg overflow-hidden border-2 transition-colors ${
                index === i ? 'border-brand' : 'border-line hover:border-silver/50'
              }`}
            >
              <Photo photo={{ ...p, src: p.thumbnail ?? p.src, alt: '' }} />
            </button>
          ))}
        </div>
      )}
      {expanded && (
        <dialog
          ref={dialog}
          aria-label="Fotografias da viatura"
          onCancel={(e) => {
            e.preventDefault();
            setExpanded(false);
          }}
          onKeyDown={(e) => {
            if (photos.length > 1 && e.key === 'ArrowLeft') {
              e.preventDefault();
              step(-1);
            }
            if (photos.length > 1 && e.key === 'ArrowRight') {
              e.preventDefault();
              step(1);
            }
          }}
          className="fixed m-auto w-[95vw] max-w-6xl max-h-[95dvh] bg-bg-0 text-text border border-line rounded-2xl p-4 backdrop:bg-black/90"
        >
          <div className="flex justify-between items-center gap-3 pb-3">
            <span className="text-xs sm:text-sm text-text-muted truncate">{photos[index].alt}</span>
            <button
              autoFocus
              type="button"
              onClick={() => setExpanded(false)}
              className="min-w-[44px] min-h-[44px] px-4 py-2 bg-bg-2 hover:bg-bg-3 border border-line rounded-lg text-sm font-semibold shrink-0"
            >
              Fechar
            </button>
          </div>
          <div {...swipe} className="relative h-[65dvh] bg-bg-2 rounded-xl overflow-hidden border border-line">
            <Photo key={photos[index].src + '-dialog'} photo={photos[index]} />
          </div>
          {navigation}
        </dialog>
      )}
    </section>
  );
}
