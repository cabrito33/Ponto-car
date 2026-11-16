import React from 'react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

export const metadata = {
  title: 'Política de Privacidade',
  description: 'Política de Privacidade e proteção de dados pessoais do Ponto Car.',
};

export default function PoliticaPrivacidadePage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      <PageHeader
        title="Política de Privacidade"
        breadcrumbs={[{ label: 'Política de Privacidade' }]}
        subtitle="Compromisso de proteção, rigor e conformidade com o RGPD no tratamento dos seus dados pessoais."
      />

      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="bg-bg-2 rounded-3xl shadow-card border border-line p-8 sm:p-10 space-y-6 text-text-muted text-xs sm:text-sm leading-relaxed">
          <p>
            A <strong>{siteConfig.company.legalName}</strong> (designada comercialmente como <strong>{siteConfig.name}</strong>), NIF <strong>{siteConfig.company.nif}</strong>, com sede em <strong>{siteConfig.location.address}</strong>, está empenhada em proteger a privacidade e os dados pessoais dos seus clientes e utilizadores do website, em estrito cumprimento do Regulamento Geral sobre a Proteção de Dados (RGPD - Regulamento (UE) 2016/679) e da Lei n.º 58/2019.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            1. Responsável pelo Tratamento de Dados
          </h2>
          <p>
            O responsável pelo tratamento dos seus dados pessoais é a {siteConfig.company.legalName}. Caso pretenda esclarecer qualquer questão relacionada com esta Política de Privacidade ou exercer os seus direitos, pode contactar-nos através do canal de apoio do stand em Amadora.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            2. Que dados recolhemos e para que finalidades?
          </h2>
          <p>Podemos recolher e tratar as seguintes categorias de dados pessoais:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Identificação e contacto:</strong> Nome, telefone, email e morada (quando submete pedidos de contacto, simulação de financiamento, retoma ou encomenda).</li>
            <li><strong>Dados de viaturas:</strong> Informações sobre a viatura que pretende vender ou adquirir (marca, modelo, matrícula, quilometragem, ano).</li>
            <li><strong>Dados de navegação:</strong> Endereço IP, tipo de navegador e dados de interação com o website (através de cookies técnicos autorizados).</li>
          </ul>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            3. Fundamentos de Licitude
          </h2>
          <p>
            O tratamento dos seus dados fundamenta-se no cumprimento de diligências pré-contratuais a pedido do titular (simulação de crédito, propostas de retoma ou encomenda de viaturas), cumprimento de obrigações jurídicas e legítimo interesse comercial.
          </p>

          <h2 className="font-display font-bold text-base text-text pt-3 border-t border-line">
            4. Os Seus Direitos
          </h2>
          <p>
            Enquanto titular dos dados, tem o direito de solicitar o acesso, retificação, eliminação, limitação do tratamento, oposição e portabilidade dos seus dados pessoais. Pode também contactar a Comissão Nacional de Proteção de Dados (CNPD) em{' '}
            <a href="https://www.cnpd.pt" target="_blank" rel="noopener noreferrer" className="text-brand font-semibold hover:underline">
              www.cnpd.pt
            </a>.
          </p>

          <div className="pt-6 border-t border-line text-xs text-text-muted">
            Última atualização: Novembro de {new Date().getFullYear()} · Ponto Car
          </div>
        </div>
      </div>
    </div>
  );
}
