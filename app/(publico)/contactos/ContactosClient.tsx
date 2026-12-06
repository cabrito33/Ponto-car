'use client';

import { useState } from 'react';
import { whatsappMessageUrl, validateContactForm } from '@/lib/contact';
import { LocationLink } from '@/components/common/LocationLink';
import { WhatsAppFormNotice } from '@/components/common/WhatsAppFormNotice';
import { PublicIntakeForm } from '@/components/crm/PublicIntakeForm';
import { IntakeUnavailableNotice } from '@/components/crm/IntakeUnavailableNotice';
import { MapPin, Phone, MessageCircle, Mail, Clock } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

interface ContactosClientProps {
  demoMode: boolean;
  intakeEnabled: boolean;
}

export function ContactosClient({ demoMode, intakeEnabled }: ContactosClientProps) {
  const [preparedUrl, setPreparedUrl] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Informações gerais');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateContactForm(e.currentTarget)) return;
    const text = `Olá Ponto Car! Mensagem preparada no site:
- Nome: ${name}
- Email: ${email}
- Telefone: ${phone || 'N/A'}
- Assunto: ${subject}
- Mensagem: ${message}`;

    const url = whatsappMessageUrl(text);
    setPreparedUrl(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Header Compacto em --bg-1 */}
      <PageHeader
        title="Contacte o Ponto Car"
        breadcrumbs={[{ label: 'Contactos' }]}
        subtitle="Estamos disponíveis para o atender com rapidez e seriedade. Fale connosco através do canal direto de WhatsApp ou por chamada telefónica."
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="grid md:grid-cols-2 gap-8 items-start mb-16">
          {/* Informações de contacto */}
          <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
            <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Canais Oficiais
            </h2>

            <div className="space-y-6 text-xs font-semibold">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-bg-3 text-brand rounded-xl flex items-center justify-center flex-shrink-0 border border-line">
                  <MapPin className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-bold text-text text-sm">Localização</h3>
                  <p className="text-text-muted mt-0.5">Amadora, Portugal</p>
                  <p className="text-[11px] text-text-muted italic mt-0.5">{siteConfig.location.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-bg-3 text-brand rounded-xl flex items-center justify-center flex-shrink-0 border border-line">
                  <Phone className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-bold text-text text-sm">Telefone Direto</h3>
                  <a
                    href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                    className="text-text font-black hover:text-brand-hot block mt-0.5 text-base tracking-tight"
                  >
                    {siteConfig.contact.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-whatsapp/15 text-whatsapp border border-whatsapp/30 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-5 h-5 text-whatsapp fill-whatsapp" />
                </div>
                <div>
                  <h3 className="font-bold text-text text-sm">WhatsApp Imediato</h3>
                  <a
                    href={siteConfig.whatsapp.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-whatsapp font-bold hover:underline block mt-0.5 text-xs"
                  >
                    Enviar Mensagem no WhatsApp &rarr;
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-bg-3 text-brand rounded-xl flex items-center justify-center flex-shrink-0 border border-line">
                  <Mail className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-bold text-text text-sm">Email de Contacto</h3>
                  <a href={`mailto:${siteConfig.contact.email}`} className="text-text-muted mt-0.5 underline break-all">{siteConfig.contact.email}</a>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-bg-3 text-brand rounded-xl flex items-center justify-center flex-shrink-0 border border-line">
                  <Clock className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-bold text-text text-sm">Horário de Funcionamento</h3>
                  <p className="text-text-muted italic mt-0.5">{siteConfig.location.openingHours}</p>
                </div>
              </div>
            </div>

            {/* Redes sociais */}
            <div className="mt-8 pt-6 border-t border-line">
              <h3 className="font-display font-bold text-text text-xs uppercase tracking-wider mb-3">
                Redes Sociais
              </h3>
              <div className="flex gap-3">
                <a
                  href={siteConfig.social.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-bg-3 hover:border-silver text-text rounded-xl text-xs font-bold transition-colors border border-line shadow-sm"
                >
                  Facebook
                </a>
                <a
                  href={siteConfig.social.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-bg-3 hover:border-silver text-text rounded-xl text-xs font-bold transition-colors border border-line shadow-sm"
                >
                  Instagram
                </a>
              </div>
            </div>
          </div>

          {/* Mapa */}
          <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
            <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Localização em Amadora
            </h2>
            <div className="h-80 sm:h-96 w-full rounded-2xl overflow-hidden shadow-inner border border-line bg-bg-1">
              <LocationLink />
            </div>
          </div>
        </div>

        {/* Formulário de contacto */}
        <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line max-w-3xl mx-auto">
          <h2 className="font-display font-black text-2xl text-text mb-6 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand"></span>
            Envie uma Mensagem
          </h2>

          {demoMode ? (
            <form aria-describedby="whatsapp-form-notice" onInput={(e) => { const field = e.target; if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setCustomValidity(''); setPreparedUrl(''); }} onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="name" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Nome Completo *
                  </label>
                  <input id="name" name="name" autoComplete="name" maxLength={120}
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 placeholder-text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="email" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Email *
                  </label>
                  <input id="email" name="email" autoComplete="email" maxLength={254}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 placeholder-text-muted/50"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="phone" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Telefone
                  </label>
                  <input id="phone" name="phone" autoComplete="tel" maxLength={24}
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 placeholder-text-muted/50"
                  />
                </div>
                <div>
                  <label htmlFor="subject" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                    Assunto
                  </label>
                  <select id="subject" name="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3"
                  >
                    <option value="Informações gerais">Informações gerais</option>
                    <option value="Stock de viaturas">Stock de viaturas</option>
                    <option value="Financiamento">Financiamento</option>
                    <option value="Retoma ou Venda">Retoma ou Venda</option>
                    <option value="Viatura sob encomenda">Viatura sob encomenda</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="message" className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Mensagem *
                </label>
                <textarea id="message" name="message" maxLength={2000}
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3 py-2.5 border border-line rounded-xl font-semibold text-text focus:border-brand outline-none bg-bg-3 placeholder-text-muted/50"
                />
              </div>

              <WhatsAppFormNotice url={preparedUrl} />
              <button
                type="submit"
                className="w-full sm:w-auto px-8 py-3.5 bg-brand hover:bg-brand-hot text-white font-display font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-brand-sm hover:scale-[1.02]"
              >
                Continuar no WhatsApp
              </button>
            </form>
          ) : intakeEnabled ? (
            <PublicIntakeForm kind="general" />
          ) : (
            <IntakeUnavailableNotice />
          )}
        </div>
      </div>
    </div>
  );
}
