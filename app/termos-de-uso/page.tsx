import React from 'react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

export const metadata = {
  title: 'Termos de Uso',
  description: 'Termos e condições gerais de utilização do website Ponto Car.',
};

export default function TermosDeUsoPage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      <PageHeader
        title="Termos de Uso"
        breadcrumbs={[{ label: 'Termos de Uso' }]}
        subtitle="Condições gerais de navegação, consulta de stock e utilização dos serviços online da Ponto Car."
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
            As viaturas apresentadas no catálogo online correspondem ao stock disponível ou recente do stand. Os preços indicados incluem IVA nos termos legais aplicáveis. Apesar do empenho constante na exatidão dos dados, as especificações técnicas, equipamentos e disponibilidade devem ser sempre confirmados presencialmente ou por contacto direto com a equipa comercial antes de qualquer decisão vinculativa.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            3. Simulações de Financiamento
          </h2>
          <p>
            Os valores resultantes do simulador de financiamento têm natureza meramente ilustrativa e não constituem uma proposta contratual vinculativa. A concessão definitiva de crédito está sujeita à aprovação casuística pelas instituições financeiras parceiras legalmente autorizadas.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            4. Lei Aplicável e Foro
          </h2>
          <p>
            Os presentes Termos de Utilização regem-se pela lei portuguesa. Para a resolução de eventuais litígios emergentes da interpretação ou aplicação dos mesmos, são competentes os tribunais da comarca de Amadora.
          </p>

          <div className="pt-6 border-t border-line text-xs text-text-muted">
            Última atualização: {new Date().getFullYear()} · Ponto Car
          </div>
        </div>
      </div>
    </div>
  );
}
