'use client';

import { Phone, MessageCircle } from 'lucide-react';
import { siteConfig } from '@/config/site-config';

export function MobileActionBar() {
  return (
    <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-bg-1/95 backdrop-blur-md border-t border-line px-4 py-2.5 flex items-center gap-3 shadow-card">
      <a
        href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
        className="flex-1 py-2.5 px-3 bg-bg-2 hover:bg-bg-3 border border-line text-text rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
      >
        <Phone className="w-3.5 h-3.5 text-brand" />
        <span>Ligar</span>
      </a>

      <a
        href={siteConfig.whatsapp.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex-1 py-2.5 px-3 bg-whatsapp hover:brightness-105 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm"
      >
        <MessageCircle className="w-4 h-4 fill-white" />
        <span>WhatsApp</span>
      </a>
    </div>
  );
}
