import { isDemoCatalog, pageMetadata } from '@/lib/seo';
import React from 'react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

export const metadata = pageMetadata('Termos de Uso', '/termos-de-uso', 'Termos de Uso do protótipo Ponto Car. Informação sujeita a confirmação.');

export default function TermosDeUsoPage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      <PageHeader
        title="Termos de Uso"
        breadcrumbs={[{ label: 'Termos de Uso' }]}
        subtitle="Termos sujeitos a validação do proprietário e revisão jurídica."
      />

      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-8 sm:p-10 space-y-6 text-text-muted text-xs sm:text-sm leading-relaxed">
          <h2 className="font-display font-bold text-base text-text">1. Identificação do Titular</h2>
          <p>
            O presente website é propriedade da sociedade <strong>{siteConfig.company.legalName}</strong> (marca comercial <strong>{siteConfig.name}</strong>), com NIF <strong>{siteConfig.company.nif}</strong>, com atividade em Amadora, Portugal.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            2. Informação sobre Viaturas e Preços
          </h2>
          <p>
            {isDemoCatalog ? "O catálogo contém exemplos de demonstração: viaturas, preços, imagens, equipamentos e disponibilidade não representam stock real nem constituem ofertas comerciais. Confirme os dados com o proprietário antes de qualquer utilização comercial." : "Confirme com o stand os dados da viatura e as condições aplicáveis."}
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            3. Simulações de Financiamento
          </h2>
          <p>
            Os valores resultantes do simulador de financiamento têm natureza meramente ilustrativa e não constituem uma proposta contratual vinculativa. O cálculo inclui apenas capital e juros e não corresponde ao MTIC nem calcula TAEG. Entidades, condições e informação pré-contratual carecem de confirmação.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            4. Lei Aplicável e Foro
          </h2>
          <p>
            A informação sobre lei aplicável, resolução alternativa de litígios e demais obrigações legais deve ser validada por revisão jurídica antes da publicação comercial.
          </p>

          <div className="pt-6 border-t border-line text-xs text-text-muted">
            Última atualização: 18 de novembro de 2026 · Ponto Car
          </div>
        </div>
      </div>
    </div>
  );
}
