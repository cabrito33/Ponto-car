import Link from 'next/link';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { siteConfig } from '@/config/site-config';

export function IntakeUnavailableNotice({
  showContactPageLink = false,
}: {
  showContactPageLink?: boolean;
}) {
  return (
    <div
      role="status"
      className="rounded-2xl border border-line bg-bg-3 p-5 sm:p-6 space-y-4 text-xs text-text-muted"
    >
      <div className="space-y-1.5">
        <p className="font-display font-bold text-sm text-text">
          Envio online temporariamente indisponível
        </p>
        <p className="leading-relaxed">
          O formulário de receção online não está ativo neste momento. Fale diretamente com a nossa
          equipa através dos canais oficiais abaixo.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hot text-white font-bold uppercase tracking-wider transition-colors shadow-brand-sm"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Ligar {siteConfig.contact.phone}</span>
        </a>

        <a
          href={siteConfig.whatsapp.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-whatsapp hover:brightness-105 text-white font-bold uppercase tracking-wider transition-all shadow-sm"
        >
          <MessageCircle className="w-3.5 h-3.5 fill-white" />
          <span>WhatsApp</span>
        </a>

        <a
          href={`mailto:${siteConfig.contact.email}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-bg-2 hover:border-silver text-text border border-line font-bold transition-colors"
        >
          <Mail className="w-3.5 h-3.5 text-brand" />
          <span>{siteConfig.contact.email}</span>
        </a>
      </div>

      {showContactPageLink && (
        <p>
          Consulte também todos os horários e morada na página de{' '}
          <Link href="/contactos" className="underline text-text hover:text-brand-text">
            Contactos
          </Link>
          .
        </p>
      )}
    </div>
  );
}
