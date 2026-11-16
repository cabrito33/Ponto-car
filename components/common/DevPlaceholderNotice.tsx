'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { siteConfig } from '@/config/site-config';

export function DevPlaceholderNotice() {
  const [open, setOpen] = useState(false);

  // Only active in development
  if (process.env.NODE_ENV === 'production') return null;

  return (
    <aside aria-label="Aviso de desenvolvimento" className="fixed bottom-3 right-3 z-50">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 bg-bg-2 text-text border border-line px-3 py-1.5 rounded-full shadow-card text-xs hover:border-brand/50 transition-all backdrop-blur-md"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
          <span className="font-semibold text-text-muted text-[11px]">
            {siteConfig.placeholdersToConfirm.length} dados a confirmar
          </span>
        </button>
      ) : (
        <div className="bg-bg-2 text-text border border-line p-4 rounded-2xl shadow-card max-w-sm text-xs backdrop-blur-md">
          <div className="flex items-center justify-between pb-2 border-b border-line mb-2">
            <span className="font-bold text-brand flex items-center gap-1.5">
              <span>●</span> Dados [A confirmar com o stand]
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-text-muted hover:text-text p-1 transition-colors"
              aria-label="Fechar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-text-muted mb-2 text-[11px]">
            Para garantir rigor total, os seguintes pontos estão assinalados e aguardam validação:
          </p>
          <ul className="space-y-1 text-text-muted list-disc pl-4 text-[11px]">
            {siteConfig.placeholdersToConfirm.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
