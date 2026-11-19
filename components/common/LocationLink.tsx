import { MapPin } from 'lucide-react';
import { siteConfig } from '@/config/site-config';

export function LocationLink() {
  return <div className="h-full flex flex-col items-center justify-center gap-5 p-6 text-center">
    <MapPin className="w-10 h-10 text-brand" />
    <p className="text-sm">{siteConfig.location.address}</p>
    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(siteConfig.location.address)}`} target="_blank" rel="noopener noreferrer" className="bg-brand text-white rounded-xl px-5 py-3 text-sm font-bold">Abrir no Google Maps</a>
    <p className="text-xs text-text-muted">Serviço externo. O mapa só é aberto por sua iniciativa.</p>
  </div>;
}
