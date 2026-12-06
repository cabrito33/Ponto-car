import { pageMetadata } from '@/lib/seo';
import { notFound } from 'next/navigation';
import { CarGallery } from '@/components/cars/CarGallery';
import Link from 'next/link';
import {
  Calendar,
  Gauge,
  Fuel,
  Cog,
  ShieldCheck,
  Check,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { loadCatalog, similarCars as loadSimilar, demoMode } from '@/lib/catalog/server';
import { isPublicIntakeEnabled } from '@/lib/crm/public-intake-db';
import { CatalogUnavailable } from '@/components/cars/CatalogUnavailable';
import { VehicleInquiryPanel } from '@/components/crm/VehicleInquiryPanel';
import { IntakeUnavailableNotice } from '@/components/crm/IntakeUnavailableNotice';
import { formatPrice, formatKm } from '@/lib/data';
import { CarCard } from '@/components/cars/CarCard';
import { PageHeader } from '@/components/layout/PageHeader';

interface Props {
  params: Promise<{ slug: string }>;
}

// Slugs may be published or archived between builds.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const result = await loadCatalog('slug', slug);
  if (!result.ok) return { title: 'Catálogo temporariamente indisponível' };
  const car = result.cars[0];
  if (!car) {
    return {
      title: 'Viatura não encontrada',
    };
  }
  if (!demoMode) return pageMetadata(car.marca + ' ' + car.modelo, '/stock/' + slug, car.descricao);
  return pageMetadata(`${car.marca} ${car.modelo} — demonstração`, `/stock/${car.slug}`, 'Ficha ilustrativa: viatura, preço, fotografia e características de demonstração. Não constitui uma oferta comercial.');
}

export default async function CarDetailPage({ params }: Props) {
  const { slug } = await params;
  const result = await loadCatalog('slug', slug);
  if (!result.ok) return <CatalogUnavailable />;
  const car = result.cars[0];

  if (!car) {
    notFound();
  }

  const similarCars = await loadSimilar(car);
  const intakeEnabled = !demoMode && isPublicIntakeEnabled();
  const vehicleLabel = `${car.marca} ${car.modelo}${car.versao ? ` ${car.versao}` : ''} (${car.ano})`;

  return (
    <div className="min-h-screen bg-bg-0 text-text flex flex-col">
      {/* 1. Page Header Compacto em --bg-1 */}
      <PageHeader
        title={`${car.marca} ${car.modelo}`}
        badge={demoMode ? "Viatura de demonstração" : car.estado}
        breadcrumbs={[
          { label: 'Stock', href: '/stock' },
          { label: `${car.marca} ${car.modelo}` },
        ]}
        subtitle={`${car.versao} · ${car.ano} · ${formatKm(car.km)} · ${car.combustivel}`}
        actions={
          <div className="text-right">
            <span className="text-xs text-text-muted block mb-0.5 text-[10px] uppercase tracking-wider">
              {demoMode ? 'Preço ilustrativo:' : 'Preço'}
            </span>
            <span className="font-display font-black text-3xl sm:text-4xl text-text tabular-nums tracking-tight whitespace-nowrap">
              {formatPrice(car.preco)}
            </span>
          </div>
        }
      />

      {/* 2. Conteúdo em --bg-0 com Cartões em --bg-2 (1320px) */}
      <div className="container mx-auto px-6 sm:px-8 py-[clamp(40px,6vh,72px)] flex-1 max-w-[1320px]">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16">
          {/* Main Gallery & Specs (Colunas 1 & 2) */}
          <div className="min-w-0 lg:col-span-2 space-y-8">
            <CarGallery photos={car.fotos ?? car.imagens.map((src) => ({ src, alt: car.imagemAlt || `${car.marca} ${car.modelo} — fotografia` }))} />

            {/* Ficha Técnica Rápida */}
            <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
              <h2 className="font-display font-bold text-lg text-text mb-6 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand"></span>
                Ficha Técnica
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-semibold">
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Ano / Mês</span>
                  <strong className="text-text text-sm flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-brand" />
                    <span>{car.ano} / {car.mes}</span>
                  </strong>
                </div>
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Quilómetros</span>
                  <strong className="text-text text-sm flex items-center gap-1.5 tabular-nums">
                    <Gauge className="w-4 h-4 text-brand" />
                    <span>{formatKm(car.km)}</span>
                  </strong>
                </div>
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Combustível</span>
                  <strong className="text-text text-sm flex items-center gap-1.5">
                    <Fuel className="w-4 h-4 text-brand" />
                    <span>{car.combustivel}</span>
                  </strong>
                </div>
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Caixa</span>
                  <strong className="text-text text-sm flex items-center gap-1.5">
                    <Cog className="w-4 h-4 text-brand" />
                    <span>{car.caixa}</span>
                  </strong>
                </div>
                {car.potencia != null && (
                  <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Potência</span>
                    <strong className="text-text text-sm">{car.potencia} cv</strong>
                  </div>
                )}
                {car.cilindrada != null && (
                  <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Cilindrada</span>
                    <strong className="text-text text-sm">{car.cilindrada} cc</strong>
                  </div>
                )}
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Cor</span>
                  <strong className="text-text text-sm">{car.cor}</strong>
                </div>
                <div className="p-3.5 bg-bg-3 rounded-2xl border border-line">
                  <span className="text-[11px] text-text-muted uppercase tracking-wider block mb-1">Segmento</span>
                  <strong className="text-text text-sm">{car.segmento}</strong>
                </div>
              </div>
            </div>

            {/* Descrição */}
            <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
              <h2 className="font-display font-bold text-lg text-text mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand"></span>
                Sobre esta Viatura
              </h2>
              <p className="text-text-muted leading-relaxed text-sm">{car.descricao}</p>
              {car.historicoManutencao && <p className="mt-3 text-text-muted text-sm"><strong>Histórico de manutenção</strong> · {car.historicoManutencao}</p>}
              <div className="mt-6 flex flex-wrap gap-4 pt-6 border-t border-line text-xs text-text-muted font-semibold">
                <span className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-brand" />
                  <span>Livro de revisões:</span>
                  <strong className="text-text">{car.livroRevisoes ? 'Sim' : 'Não'}</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-brand" />
                  <span>IVA Dedutível:</span>
                  <strong className="text-text">{car.ivaDedutivel ? 'Sim' : 'Não'}</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-brand" />
                  <span>Garantia Stand:</span>
                  <strong className="text-text">{car.garantiaMeses == null ? 'A confirmar' : car.garantiaMeses + (demoMode ? ' meses (exemplo)' : ' meses')}</strong>
                </span>
              </div>
            </div>

            {/* Equipamento */}
            <div className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line">
              <h2 className="font-display font-bold text-lg text-text mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand"></span>
                Equipamento & Opcionais
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-text font-medium">
                {car.equipamento.map((item, index) => (
                  <div key={index} className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-3 border border-line">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand flex-shrink-0"></span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {intakeEnabled && (
              <VehicleInquiryPanel
                vehicleId={car.id}
                vehicleLabel={vehicleLabel}
                vehicleStatus={car.estado}
              />
            )}

            {!demoMode && !intakeEnabled && (
              <section
                id="pedido-viatura"
                aria-labelledby="pedido-viatura-indisponivel"
                className="bg-bg-2 rounded-3xl p-6 sm:p-8 shadow-card border border-line space-y-4"
              >
                <h2
                  id="pedido-viatura-indisponivel"
                  className="font-display font-bold text-lg text-text flex items-center gap-2"
                >
                  <span className="w-2 h-2 rounded-full bg-brand"></span>
                  Pedido sobre esta Viatura
                </h2>
                <IntakeUnavailableNotice showContactPageLink />
              </section>
            )}
          </div>

          {/* Sticky Sidebar: CTAs & Contact (Coluna 3) */}
          <div className="space-y-6">
            <div className="bg-bg-2 text-text rounded-3xl p-7 shadow-card border border-line sticky top-24">
              <span className="w-2 h-2 rounded-full bg-brand inline-block mb-2"></span>
              <h3 className="font-display font-black text-xl text-text mb-2">
                Fale connosco sobre esta viatura
              </h3>
              <p className="text-xs text-text-muted mb-6 leading-relaxed">
                Contacte diretamente a nossa equipa para esclarecer dúvidas, agendar um test-drive em Amadora ou pedir proposta de financiamento.
              </p>

              {/* CTAs */}
              <div className="space-y-3">
                <a
                  href={`${siteConfig.whatsapp.url}?text=${encodeURIComponent(
                    demoMode ? `Olá! Vi um exemplo de demonstração no site e gostaria de confirmar se existe uma viatura semelhante ao ${car.marca} ${car.modelo} (${car.versao || ''}, ${car.ano}) por ${formatPrice(car.preco)}.` : `Olá! Gostaria de saber mais sobre ${car.marca} ${car.modelo} (${car.slug}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 bg-whatsapp hover:brightness-105 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider shadow-sm"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  <span>Falar no WhatsApp</span>
                </a>

                <a
                  href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                  className="w-full py-3.5 px-4 bg-brand hover:bg-brand-hot text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider shadow-brand-sm"
                >
                  <Phone className="w-4 h-4" />
                  <span>Ligar: {siteConfig.contact.phone}</span>
                </a>

                <Link
                  href="/servicos/financiamento"
                  className="w-full py-3 px-4 bg-bg-3 hover:bg-bg-2 text-text font-bold rounded-xl border border-line transition-colors flex items-center justify-center gap-2 text-xs uppercase tracking-wider shadow-sm"
                >
                  <span>Simular Financiamento</span>
                </Link>

                {intakeEnabled && (
                  <a
                    href="#pedido-viatura"
                    className="w-full py-3 px-4 bg-bg-3 hover:border-silver text-text font-bold rounded-xl border border-line transition-colors flex items-center justify-center gap-2 text-xs uppercase tracking-wider shadow-sm"
                  >
                    <span>
                      {car.estado === 'Disponível'
                        ? 'Pedir informação / test-drive'
                        : 'Pedir informação'}
                    </span>
                  </a>
                )}
              </div>

              {/* Stand summary */}
              <div className="mt-8 pt-6 border-t border-line text-xs text-text-muted space-y-2">
                <p>
                  <strong className="text-text">Stand:</strong> {siteConfig.name} - Amadora
                </p>
                <p>
                  <strong className="text-text">Garantia:</strong> {siteConfig.warranty}
                </p>
                <p>
                  <strong className="text-text">Retoma:</strong> Contacte o stand para pedir uma avaliação
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Viaturas Semelhantes */}
        {similarCars.length > 0 && (
          <div className="mt-16 pt-12 border-t border-line">
            <div className="inline-flex items-center gap-2 mb-2">
              <span className="w-6 h-[1.5px] bg-brand animate-line-expand"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                Outras Opções
              </span>
            </div>
            <h2 className="font-display font-black text-2xl sm:text-3xl text-text tracking-tight mb-8">
              Viaturas Semelhantes<span className="text-brand inline-block ml-1">●</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {similarCars.map((sCar) => (
                <CarCard demo={demoMode} key={sCar.id} car={sCar} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
