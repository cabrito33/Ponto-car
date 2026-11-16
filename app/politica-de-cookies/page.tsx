import React from 'react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

export const metadata = {
  title: 'Política de Cookies',
  description: 'Informação sobre o uso de cookies no website do Ponto Car.',
};

export default function PoliticaCookiesPage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      <PageHeader
        title="Política de Cookies"
        breadcrumbs={[{ label: 'Política de Cookies' }]}
        subtitle="Informação transparente sobre os ficheiros de suporte técnico e de preferências utilizados no website."
      />

      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-8 sm:p-10 space-y-6 text-text-muted text-xs sm:text-sm leading-relaxed">
          <h2 className="font-display font-bold text-base text-text">1. O que são cookies?</h2>
          <p>
            Cookies são ficheiros de texto simples que são armazenados no seu navegador ou dispositivo móvel quando acede a websites. Permitem reconhecer o seu dispositivo e memorizar preferências básicas de navegação para proporcionar uma experiência fluida.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            2. Tipos de cookies utilizados pelo {siteConfig.name}
          </h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Cookies estritamente necessários:</strong> Essenciais para o funcionamento técnico do site, navegação e segurança. Não requerem consentimento prévio.
            </li>
            <li>
              <strong>Cookies de funcionalidade e preferências:</strong> Guardam parâmetros como preferências de visualização do catálogo ou filtros de pesquisa ativos.
            </li>
          </ul>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            3. Como gerir os cookies?
          </h2>
          <p>
            Pode em qualquer altura configurar o seu navegador para recusar, bloquear ou eliminar cookies instalados. Note que a desativação de cookies estritamente necessários pode condicionar o correto funcionamento de certas funcionalidades do catálogo de viaturas.
          </p>

          <div className="pt-6 border-t border-line text-xs text-text-muted">
            Última atualização: {new Date().getFullYear()} · Ponto Car
          </div>
        </div>
      </div>
    </div>
  );
}
