import Link from 'next/link';
import { ShieldCheck, Compass, Car, ArrowRight, Phone } from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { PageCover } from '@/components/layout/PageCover';
import { BrandSurface } from '@/components/ui/BrandSurface';
import { Button } from '@/components/ui/Button';

export const metadata = {
  title: 'Serviços Automóveis',
  description: 'Descubra os serviços do stand Ponto Car em Amadora: Financiamento até 120 meses, Viatura sob encomenda e Retoma de veículos.',
};

export default function ServicosPage() {
  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Cover Compacto em --bg-0 com Imagem de Detalhe Automotivo */}
      <PageCover
        variant="compact"
        image="/covers/servicos.webp"
        eyebrow="SERVIÇOS"
        title="Soluções Automóveis"
        breadcrumbs={[{ label: 'Serviços' }]}
        subtitle="Apoio rigoroso e transparente em todas as fases da compra, financiamento ou venda da sua viatura em Amadora."
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(56px,8vh,96px)] flex-1 max-w-[1320px]">
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {/* Card 01 - Financiamento */}
          <div className="bg-bg-2 rounded-3xl p-8 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="font-display font-black text-4xl text-silver-stroke group-hover:text-brand transition-colors">
                  01
                </span>
                <div className="w-12 h-12 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line">
                  <ShieldCheck className="w-6 h-6 text-brand" />
                </div>
              </div>
              <h2 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                Financiamento Automóvel
              </h2>
              <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                Soluções flexíveis até 120 meses com intermediação de crédito junto das principais financeiras credenciadas. [A confirmar]
              </p>
            </div>
            <Link
              href="/servicos/financiamento"
              className="inline-flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-text group-hover:text-brand-text transition-colors pt-4 border-t border-line"
            >
              <span>Simular Financiamento</span>
              <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center text-xs group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>

          {/* Card 02 - Viatura sob Encomenda */}
          <div className="bg-bg-2 rounded-3xl p-8 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="font-display font-black text-4xl text-silver-stroke group-hover:text-brand transition-colors">
                  02
                </span>
                <div className="w-12 h-12 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line">
                  <Compass className="w-6 h-6 text-brand" />
                </div>
              </div>
              <h2 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                Viatura sob Encomenda
              </h2>
              <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                Procura uma viatura específica? Localizamos, vistoriamos e entregamos o carro exatamente como deseja com garantia total.
              </p>
            </div>
            <Link
              href="/servicos/viatura-sob-encomenda"
              className="inline-flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-text group-hover:text-brand-text transition-colors pt-4 border-t border-line"
            >
              <span>Fazer Pedido de Procura</span>
              <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center text-xs group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>

          {/* Card 03 - Retoma */}
          <div className="bg-bg-2 rounded-3xl p-8 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="font-display font-black text-4xl text-silver-stroke group-hover:text-brand transition-colors">
                  03
                </span>
                <div className="w-12 h-12 rounded-2xl bg-bg-3 flex items-center justify-center text-brand border border-line">
                  <Car className="w-6 h-6 text-brand" />
                </div>
              </div>
              <h2 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                Compramos o Seu Carro
              </h2>
              <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                Avaliação presencial ou online sem compromisso. Processo transparente com acompanhamento rigoroso em toda a documentação. [A confirmar]
              </p>
            </div>
            <Link
              href="/servicos/compramos-o-seu-carro"
              className="inline-flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-text group-hover:text-brand-text transition-colors pt-4 border-t border-line"
            >
              <span>Pedir Avaliação Gratuita</span>
              <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center text-xs group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </div>

        {/* Faixa Vermelha Única da Página (Redesenhada com BrandSurface) */}
        <BrandSurface
          as="div"
          className="bg-brand text-white rounded-3xl p-8 sm:p-10 lg:p-12 relative overflow-hidden shadow-brand-glow"
        >
          {/* Anel vazado decorativo (igual à faixa de retoma) */}
          <div className="absolute -right-20 -top-20 w-[380px] h-[380px] border-[32px] border-white/10 rounded-full pointer-events-none"></div>

          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8 text-center lg:text-left">
            <div className="max-w-xl">
              <span className="inline-block py-1 px-3 rounded-full bg-bg-0/30 text-white text-[10px] font-bold uppercase tracking-widest mb-3 backdrop-blur-sm">
                Aconselhamento Dedicado
              </span>
              <h2 className="font-display font-black text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight leading-tight mb-3">
                Tem dúvidas sobre qual o melhor plano para si?
              </h2>
              <p className="text-white/90 text-xs sm:text-sm leading-relaxed font-normal">
                A nossa equipa em Amadora está pronta para o esclarecer e apresentar uma proposta adaptada às suas necessidades, com total transparência.
              </p>
            </div>

            {/* 2 Botões à direita: WhatsApp em preto e Chamada em contorno branco */}
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto flex-shrink-0">
              <Button
                href={siteConfig.whatsapp.url}
                variant="whatsapp"
                size="md"
                className="w-full sm:w-auto"
              >
                Falar no WhatsApp
              </Button>
              <Button
                href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                variant="secondary"
                size="md"
                icon={<Phone className="w-4 h-4 text-white" />}
                className="w-full sm:w-auto"
              >
                Ligar {siteConfig.contact.phone}
              </Button>
            </div>
          </div>
        </BrandSurface>
      </div>
    </div>
  );
}
