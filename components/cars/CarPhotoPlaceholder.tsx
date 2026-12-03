'use client';

import { CameraOff } from 'lucide-react';

export function CarPhotoPlaceholder({ label = 'Sem fotografia disponível' }: { label?: string }) {
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg-3 text-text-muted px-4 text-center select-none"
      role="img"
      aria-label={label}
    >
      <CameraOff className="w-8 h-8 text-silver-dark/70" aria-hidden="true" />
      <span className="text-xs font-semibold tracking-wide text-text-muted">{label}</span>
    </div>
  );
}
