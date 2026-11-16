import Link from 'next/link';
import { ShieldCheck, CreditCard, RotateCcw, Handshake, ArrowRight } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { PageHeader } from '@/components/layout/PageHeader';

export const metadata = {
  title: 'Sobre Nós',
  description: 'Conheça o stand Ponto Car em Amadora: viaturas revistas, garantia até 36 meses, financiamento flexível e retoma na hora.',
};

export default function SobreNosPage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Header Compacto em --bg-1 */}
      <PageHeader
        title="Sobre o Ponto Car"
        breadcrumbs={[{ label: 'Sobre Nós' }]}
        subtitle="Comércio de viaturas selecionadas em Amadora, com compromisso de transparência e foco na satisfação de quem procura o melhor automóvel."
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="space-y-8 mb-16">
          {/* Apresentação */}
          <div className="bg-bg-2 rounded-3xl p-8 sm:p-10 shadow-card border border-line">
            <h2 className="font-display font-black text-[clamp(22px,2.2vw,32px)] text-text mb-4 flex items-center gap-2 [text-wrap:balance]">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              O Stand
            </h2>
            <p className="text-text-muted leading-relaxed text-sm mb-4">
              O <strong>{siteConfig.name}</strong> ({siteConfig.company.legalName}) é um stand dedicado à compra, venda e intermediação de viaturas em <strong>Amadora</strong>. Focamo-nos em disponibilizar viaturas de qualidade comprovada, garantindo que encontra o carro certo com as melhores condições de financiamento e retoma.
            </p>
            <p className="text-text-muted text-xs italic bg-bg-3 p-3.5 rounded-xl border border-line">
              Histórico institucional e ano de fundação oficial: {siteConfig.company.founded}.
            </p>
          </div>

          {/* Pilares Reais */}
          <div className="bg-bg-2 rounded-3xl p-8 sm:p-10 shadow-card border border-line">
            <h2 className="font-display font-black text-2xl text-text mb-6 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              Os Nossos Compromissos
            </h2>

            <div className="grid sm:grid-cols-2 gap-6 text-xs text-text">
              <div className="p-5 rounded-2xl bg-bg-3 border border-line">
                <div className="w-10 h-10 rounded-xl bg-bg-2 flex items-center justify-center text-brand border border-line mb-3">
                  <ShieldCheck className="w-5 h-5 text-brand" />
                </div>
                <strong className="text-text font-bold block mb-1 text-sm">{siteConfig.warranty}</strong>
                <p className="text-text-muted leading-relaxed">
                  Todas as nossas viaturas são entregues com garantia para total segurança na sua condução diária.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-bg-3 border border-line">
                <div className="w-10 h-10 rounded-xl bg-bg-2 flex items-center justify-center text-brand border border-line mb-3">
                  <CreditCard className="w-5 h-5 text-brand" />
                </div>
                <strong className="text-text font-bold block mb-1 text-sm">{siteConfig.financing.maxTerm}</strong>
                <p className="text-text-muted leading-relaxed">
                  Trabalhamos com entidades parceiras de crédito automóvel credenciadas para oferecer soluções ajustadas ao seu orçamento.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-bg-3 border border-line">
                <div className="w-10 h-10 rounded-xl bg-bg-2 flex items-center justify-center text-brand border border-line mb-3">
                  <RotateCcw className="w-5 h-5 text-brand" />
                </div>
                <strong className="text-text font-bold block mb-1 text-sm">Retoma na Hora</strong>
                <p className="text-text-muted leading-relaxed">
                  Avaliamos o seu veículo atual de forma transparente e rápida, deduzindo o valor na aquisição da sua nova viatura.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-bg-3 border border-line">
                <div className="w-10 h-10 rounded-xl bg-bg-2 flex items-center justify-center text-brand border border-line mb-3">
                  <Handshake className="w-5 h-5 text-brand" />
                </div>
                <strong className="text-text font-bold block mb-1 text-sm">Apoio Pós-Venda</strong>
                <p className="text-text-muted leading-relaxed">
                  Acompanhamento contínuo e proximidade após a entrega em Amadora para qualquer questão técnica ou documental.
                </p>
              </div>
            </div>
          </div>

          {/* Equipa */}
          <div className="bg-bg-2 text-text rounded-3xl p-8 sm:p-10 shadow-card border border-line">
            <h2 className="font-display font-black text-2xl mb-3 flex items-center gap-2 text-text">
              <span className="w-2 h-2 rounded-full bg-brand"></span>
              A Nossa Equipa
            </h2>
            <p className="text-text-muted text-xs mb-6 leading-relaxed">
              Consulte diretamente os nossos profissionais dedicados ao comércio e aconselhamento automóvel em Amadora.
            </p>
            <div className="p-4 rounded-2xl bg-bg-3 border border-line text-xs text-text-muted">
              <p className="italic">
                Nomes e contactos diretos da equipa: [A confirmar com o stand]. Contacte o atendimento via WhatsApp para falar com o consultor responsável.
              </p>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center">
          <Link
            href="/stock"
            className="inline-flex items-center gap-2 px-8 py-4 bg-brand hover:bg-brand-hot text-white font-display font-bold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-brand-sm hover:scale-105"
          >
            <span>Ver Viaturas em Stock</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
