'use client';

import type { Car as Vehicle } from '@/lib/types';
type Props = { cars: Vehicle[]; demo: boolean };

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Car,
  Compass,
  Layers,
  Zap,
  Cog,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Gauge,
  Fuel,
  MapPin,
  Clock,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { siteConfig } from '@/config/site-config';
import { matchesModel } from '@/lib/data';
import { formatPrice, formatKm } from '@/lib/data';
import { LocationLink } from '@/components/common/LocationLink';
import { CarCard } from '@/components/cars/CarCard';
import { CarPhotoPlaceholder } from '@/components/cars/CarPhotoPlaceholder';
import { BrandSurface } from '@/components/ui/BrandSurface';
import { Button } from '@/components/ui/Button';

export default function HomeContent({ cars, demo }: Props) {
  const [selectedBrand, setSelectedBrand] = useState('');
  const [searchModel, setSearchModel] = useState('');
  const [budget, setBudget] = useState(15000);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedHeroSrc, setFailedHeroSrc] = useState<string | null>(null);
  const [failedEditorialSrc, setFailedEditorialSrc] = useState<string | null>(null);

  // Featured cars for hero carousel (demonstration data)
  const featuredCars = useMemo(
    () => cars.filter((c) => c.destaque),
    [cars]
  );

  // Single top editorial car
  const editorialCar = featuredCars[0] || cars[0];

  // Auto-advance hero carousel (6 seconds)
  useEffect(() => {
    if (isPaused || featuredCars.length <= 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % featuredCars.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPaused, featuredCars.length]);

  // Available brands in stock
  const brands = useMemo(
    () => Array.from(new Set(cars.map((c) => c.marca))).sort(),
    [cars]
  );

  // Real-time cars count matching the search pill
  const matchingCarsCount = useMemo(() => {
    return cars.filter((c) => {
      if (selectedBrand && c.marca.toLowerCase() !== selectedBrand.toLowerCase()) return false;
      if (searchModel && !matchesModel(c, searchModel)) return false;
      return true;
    }).length;
  }, [selectedBrand, searchModel, cars]);

  // Cars matching the interactive budget slider (up to 3 cars)
  const budgetCars = useMemo(() => {
    return cars.filter((c) => c.preco <= budget).slice(0, 3);
  }, [budget, cars]);

  // Recent 6 arrivals for the grid section
  const recentCars = useMemo(() => cars.slice(0, 6), [cars]);

  // 5 distinct categories without redundant "familiar"
  const typeCounts = useMemo(() => {
    return {
      citadino: cars.filter((c) => c.segmento === 'Citadino').length,
      suv: cars.filter((c) => c.segmento === 'SUV').length,
      carrinha: cars.filter((c) => c.segmento === 'Station Wagon').length,
      eletrico: cars.filter((c) => c.combustivel === 'Elétrico' || c.combustivel === 'Híbrido').length,
      automatico: cars.filter((c) => c.caixa === 'Automática').length,
    };
  }, [cars]);

  const currentHeroCar = featuredCars[carouselIndex] || featuredCars[0];

  // Next 3 cars for hero preview thumbnails
  const nextCars = useMemo(() => {
    if (featuredCars.length <= 1) return [];
    const list = [];
    for (let i = 1; i <= Math.min(3, featuredCars.length - 1); i++) {
      const idx = (carouselIndex + i) % featuredCars.length;
      list.push({ car: featuredCars[idx], index: idx });
    }
    return list;
  }, [carouselIndex, featuredCars]);

  return (
    <div className="flex flex-col min-h-screen bg-bg-0 text-text">
      {/* ========================================================
          1. HERO (Escala Calibrada para 100% e 110% de Zoom em Todos os Ecrãs)
          ======================================================== */}
      <section
        className="relative min-h-[calc(100svh-72px)] lg:max-h-[820px] bg-bg-0 text-text flex flex-col justify-between overflow-hidden pt-20 sm:pt-24 pb-2"
        onFocusCapture={() => setIsPaused(true)}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Camada A: Radial vermelho muito suave atrás da zona do carro */}
        <div className="absolute top-1/4 right-0 w-[580px] h-[580px] bg-brand-glow rounded-full blur-[140px] pointer-events-none -mr-28 -mt-16"></div>

        {/* Camada B: Grelha de pontos minúscula ("o ponto") */}
        <div className="absolute inset-0 bg-dot-grid opacity-60 pointer-events-none"></div>

        {/* Camada C: Texto gigante em contorno "PONTO CAR" atrás, cortado */}
        <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 select-none pointer-events-none z-0 whitespace-nowrap opacity-40">
          <span className="font-display font-black text-[110px] sm:text-[160px] lg:text-[200px] text-watermark uppercase tracking-tight">
            PONTO CAR
          </span>
        </div>

        {/* Anéis decorativos vazados (o "ponto"), 1px com baixa opacidade */}
        <div className="absolute -bottom-48 -right-48 w-[640px] h-[640px] rounded-full border border-line pointer-events-none opacity-40"></div>
        <div className="absolute -bottom-36 -right-36 w-[480px] h-[480px] rounded-full border border-brand/15 pointer-events-none"></div>

        {/* Container Centrado com Max-Width 1320px e Padding 24-32px */}
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 relative z-10 my-auto w-full py-2">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* LADO ESQUERDO: Título, Pesquisa & Conversão (Colunas 1-7) */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              {/* Etiqueta Stand automóvel em Amadora */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-bg-2/90 border border-line mb-[clamp(8px,1.5vh,16px)] w-fit backdrop-blur-md shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-text-muted">
                  {demo ? "Ponto Car · Protótipo de demonstração" : "Ponto Car"}
                </span>
              </div>

              {/* Título: clamp(40px, min(4.6vw, 8.6vh), 76px), line-height 1, tracking -0.02em, 2 linhas */}
              <h1 className="font-display font-extrabold text-[clamp(40px,min(4.6vw,8.6vh),76px)] tracking-[-0.02em] leading-[1] text-text mb-[clamp(10px,1.8vh,18px)] [text-wrap:balance]">
                Que carro<br />
                procura<span className="text-brand inline-block ml-1 animate-dot-glow">●</span>
              </h1>

              {/* Subtítulo 17-19px */}
              <p className="text-[16px] sm:text-[18px] text-text-muted mb-[clamp(12px,2vh,20px)] max-w-lg font-normal leading-relaxed">
                {demo ? <>Explore o <strong className="text-text font-semibold">catálogo de demonstração</strong>. Viaturas, fotografias e preços são exemplos, sem disponibilidade real confirmada.</> : "Consulte as viaturas disponíveis no catálogo Ponto Car."}
              </p>

              {/* Barra de Pesquisa Rápida (~60px de altura) */}
              <div className="bg-bg-2/95 backdrop-blur-md p-2 rounded-2xl border border-line shadow-card max-w-xl mb-[clamp(8px,1.5vh,14px)] relative sm:h-[60px] flex items-center">
                {/* Linha vermelha no topo */}
                <div className="absolute top-0 inset-x-4 h-[1px] bg-gradient-to-r from-transparent via-brand/40 to-transparent"></div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full h-full">
                  <div className="flex-1 min-w-0 h-full">
                    <select aria-label="Marca da viatura"
                      value={selectedBrand}
                      onChange={(e) => setSelectedBrand(e.target.value)}
                      className="w-full h-11 sm:h-full bg-bg-3 text-text text-xs sm:text-sm font-semibold rounded-xl px-3 border border-line outline-none focus:border-brand cursor-pointer transition-colors"
                    >
                      <option value="">Todas as marcas</option>
                      {brands.map((b) => (
                        <option key={b} value={b} className="bg-bg-2 text-text">
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex-1 min-w-0 h-full">
                    <input aria-label="Modelo da viatura"
                      type="text"
                      placeholder="Modelo"
                      value={searchModel}
                      onChange={(e) => setSearchModel(e.target.value)}
                      className="w-full h-11 sm:h-full bg-bg-3 text-text text-xs sm:text-sm rounded-xl px-3 border border-line outline-none focus:border-brand transition-colors placeholder:text-text-muted/60"
                    />
                  </div>

                  <Link
                    href={`/stock?${selectedBrand ? `marca=${encodeURIComponent(selectedBrand)}&` : ''}${searchModel ? `modelo=${encodeURIComponent(searchModel)}` : ''}`}
                    className="col-span-2 h-11 sm:h-full bg-brand hover:bg-brand-hot text-white font-display font-bold text-xs sm:text-sm px-4 sm:px-5 rounded-xl transition-all flex items-center justify-center gap-1.5 group shadow-brand-sm flex-shrink-0"
                  >
                    <span>
                      Ver {matchingCarsCount} {matchingCarsCount === 1 ? 'viatura' : 'viaturas'}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-white/20 group-hover:bg-white text-white group-hover:text-brand flex items-center justify-center text-[10px] group-hover:translate-x-0.5 transition-all">
                      →
                    </span>
                  </Link>
                </div>
              </div>

              {/* Chips de Acesso Rápido Mais Compactos */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold mb-[clamp(10px,1.8vh,18px)]">
                <span className="text-text-muted mr-1 text-[11px] uppercase tracking-wider hidden sm:inline">
                  Atalhos:
                </span>
                <Link
                  href="/stock?precoMax=10000"
                  className="px-2.5 py-1 rounded-full bg-bg-2 hover:bg-bg-3 hover:border-brand/40 text-text-muted hover:text-white border border-line transition-all shadow-sm text-[11px]"
                >
                  Até 10 000 €
                </Link>
                <Link
                  href="/stock?combustivel=Híbrido"
                  className="px-2.5 py-1 rounded-full bg-bg-2 hover:bg-bg-3 hover:border-brand/40 text-text-muted hover:text-white border border-line transition-all shadow-sm text-[11px]"
                >
                  Híbridos
                </Link>
                <Link
                  href="/stock?caixa=Automática"
                  className="px-2.5 py-1 rounded-full bg-bg-2 hover:bg-bg-3 hover:border-brand/40 text-text-muted hover:text-white border border-line transition-all shadow-sm text-[11px]"
                >
                  Automáticos
                </Link>
                <Link
                  href="/stock?precoMax=15000"
                  className="px-2.5 py-1 rounded-full bg-bg-2 hover:bg-bg-3 hover:border-brand/40 text-text-muted hover:text-white border border-line transition-all shadow-sm text-[11px]"
                >
                  Até 15 000 €
                </Link>
              </div>

              {/* CTA Secundário WhatsApp */}
              <div>
                <a
                  href={siteConfig.whatsapp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-bg-2/80 hover:bg-bg-3 border border-line hover:border-brand/40 text-text hover:text-white text-[11px] font-bold transition-all"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-whatsapp fill-whatsapp" />
                  <span>Falar no WhatsApp com o consultor</span>
                  <ArrowRight className="w-3 h-3 text-text-muted" />
                </a>
              </div>
            </div>

            {/* LADO DIREITO: Carrossel (Colunas 8-12, máx 540px, foto 4/3 máx 38vh) */}
            <div className="lg:col-span-5 flex flex-col items-end relative">
              {currentHeroCar && (
                <div className="w-full max-w-[540px] ml-auto relative group/hero">
                  {/* O SWOOSH: SVG com 2 curvas vermelhas finas atrás do cartão */}
                  <div
                    className="absolute -inset-6 w-[calc(100%+48px)] h-[calc(100%+48px)] pointer-events-none z-0 overflow-visible opacity-70"
                    style={{
                      maskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)',
                      WebkitMaskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)',
                    }}
                  >
                    <svg
                      className="w-full h-full"
                      viewBox="0 0 600 480"
                      fill="none"
                    >
                      <path
                        d="M 20 420 C 100 470, 480 490, 560 360 C 620 260, 560 90, 440 40 C 340 -5, 160 20, 60 110"
                        stroke="url(#swooshGradient1)"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        className="animate-swoosh-1"
                      />
                      <path
                        d="M 60 450 C 160 490, 510 470, 580 320 C 630 180, 480 60, 370 25"
                        stroke="url(#swooshGradient2)"
                        strokeWidth="1"
                        strokeLinecap="round"
                        className="animate-swoosh-2"
                      />
                      <defs>
                        <linearGradient id="swooshGradient1" x1="0%" y1="100%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#E01F29" stopOpacity="0" />
                          <stop offset="45%" stopColor="#E01F29" stopOpacity="0.85" />
                          <stop offset="100%" stopColor="#FF3B45" stopOpacity="0.15" />
                        </linearGradient>
                        <linearGradient id="swooshGradient2" x1="0%" y1="100%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#B71C24" stopOpacity="0" />
                          <stop offset="50%" stopColor="#E01F29" stopOpacity="0.65" />
                          <stop offset="100%" stopColor="#E01F29" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>

                  {/* Moldura com Cantos em "L" Vermelhos */}
                  <div className="relative z-10 rounded-3xl overflow-hidden border border-line/90 shadow-card bg-bg-2">
                    <div className="corner-l-tl"></div>
                    <div className="corner-l-br"></div>
                    <div className="corner-l-tr"></div>
                    <div className="corner-l-bl"></div>

                    {/* Foto com proporção 4/3 e altura máx. 38vh (carro inteiro, centrado a 60%) */}
                    <div className="relative aspect-[4/3] max-h-[38vh] w-full overflow-hidden bg-bg-3">
                      <div
                        className="w-full h-full relative"
                        style={{
                          maskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
                          WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
                        }}
                      >
                        {(() => {
                          const heroPhoto = currentHeroCar.fotos?.[0] ?? (currentHeroCar.imagens[0] ? { src: currentHeroCar.imagens[0], alt: currentHeroCar.imagemAlt || `${currentHeroCar.marca} ${currentHeroCar.modelo}` } : undefined);
                          return heroPhoto && failedHeroSrc !== heroPhoto.src ? (
                            <Image
                              unoptimized={!demo}
                              src={heroPhoto.src}
                              alt={heroPhoto.alt}
                              fill
                              priority
                              sizes="(min-width: 1280px) 540px, 42vw"
                              quality={85}
                              className="object-cover object-[center_60%] scale-[1.02] transition-transform duration-700 ease-out group-hover/hero:scale-105"
                              onError={() => setFailedHeroSrc(heroPhoto.src)}
                            />
                          ) : (
                            <CarPhotoPlaceholder label="Sem fotografia" />
                          );
                        })()}
                      </div>

                      {/* Vinheta subtil nas bordas */}
                      <div className="absolute inset-0 bg-gradient-to-t from-bg-2 via-transparent to-transparent opacity-75 pointer-events-none"></div>

                      {/* Badge Destaque Stand */}
                      <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
                        <span className="px-2.5 py-1 bg-brand text-white text-[10px] font-bold rounded-full uppercase tracking-wider shadow-brand-sm flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                          Em Destaque
                        </span>
                      </div>

                      {/* Controlos de navegação esquerda/direita */}
                      <button
                        type="button"
                        aria-label="Viatura anterior"
                        onClick={() =>
                          setCarouselIndex(
                            (prev) => (prev - 1 + featuredCars.length) % featuredCars.length
                          )
                        }
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-bg-2/80 hover:bg-brand text-text hover:text-white flex items-center justify-center border border-line backdrop-blur-md transition-all shadow-md z-20"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Próxima viatura"
                        onClick={() =>
                          setCarouselIndex((prev) => (prev + 1) % featuredCars.length)
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-bg-2/80 hover:bg-brand text-text hover:text-white flex items-center justify-center border border-line backdrop-blur-md transition-all shadow-md z-20"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Cartão de informação compacto (padding 20px, 2 linhas) */}
                    <div className="p-5 bg-bg-2/95 backdrop-blur-md border-t border-line text-text">
                      {/* Linha 1: Marca pequeno uppercase + modelo bold, specs abaixo */}
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 truncate">
                            <span className="text-[11px] font-bold uppercase tracking-widest text-text-muted flex-shrink-0">
                              {currentHeroCar.marca}
                            </span>
                            <span className="text-silver-dark text-xs">·</span>
                            <h3 className="font-display font-extrabold text-base sm:text-lg text-text truncate">
                              {currentHeroCar.modelo}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-text-muted font-medium mt-0.5">
                            <span>{currentHeroCar.ano}</span>
                            <span className="text-silver-dark">·</span>
                            <span className="tabular-nums">{formatKm(currentHeroCar.km)}</span>
                            <span className="text-silver-dark">·</span>
                            <span>{currentHeroCar.combustivel}</span>
                          </div>
                        </div>

                        <span className="text-[10px] text-text-muted bg-bg-3 px-2 py-0.5 rounded-full border border-line flex-shrink-0 mt-0.5">
                          {carouselIndex + 1}/{featuredCars.length}
                        </span>
                      </div>

                      {/* Linha 2: Preço (32–36px, peso 800) à esquerda, botão "Ver viatura" à direita, ambos na mesma linha */}
                      <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-line">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-text-muted font-semibold hidden sm:inline">
                            {demo ? "Preço ilustrativo:" : "Preço"}
                          </span>
                          <span className="text-[28px] sm:text-[34px] font-[800] text-text tracking-tight tabular-nums whitespace-nowrap leading-none">
                            {formatPrice(currentHeroCar.preco)}
                          </span>
                        </div>

                        <Link
                          href={`/stock/${currentHeroCar.slug}`}
                          className="px-4 sm:px-5 py-2 sm:py-2.5 bg-brand hover:bg-brand-hot text-white rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shadow-brand-sm group/btn flex-shrink-0"
                        >
                          <span>Ver viatura</span>
                          <span className="w-4 h-4 rounded-full bg-white/20 group-hover/btn:bg-white text-white group-hover/btn:text-brand flex items-center justify-center text-[10px] group-hover/btn:translate-x-0.5 transition-all">
                            →
                          </span>
                        </Link>
                      </div>

                      {/* Rodapé: Indicadores sem sobreposição */}
                      <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-line/60">
                        <div className="flex items-center gap-1.5">
                          {featuredCars.map((_, i) => (
                            <button
                              key={i}
                              onClick={() => setCarouselIndex(i)}
                              aria-label={`Ver viatura ${i + 1}`}
                              className={`transition-all rounded-full h-1.5 ${
                                carouselIndex === i
                                  ? 'w-6 bg-brand shadow-brand-sm'
                                  : 'w-1.5 bg-line-strong hover:bg-silver-dark'
                              }`}
                            />
                          ))}
                        </div>

                        {/* Miniaturas a seguir: escondidas quando altura < 900px */}
                        {nextCars.length > 0 && (
                          <div className="hidden min-[1600px]:flex [@media(min-height:900px)]:flex items-center gap-1.5">
                            <span className="text-[10px] text-text-muted mr-1">A seguir:</span>
                            {nextCars.map(({ car: nextCar, index }) => {
                              const thumbSrc = nextCar.fotos?.[0]?.thumbnail ?? nextCar.imagens[0];
                              return (
                                <button
                                  key={nextCar.id}
                                  onClick={() => setCarouselIndex(index)}
                                  aria-label={`Mudar para ${nextCar.marca} ${nextCar.modelo}`}
                                  className="relative w-7 h-5 rounded-md overflow-hidden border border-line hover:border-brand transition-all opacity-70 hover:opacity-100 flex-shrink-0 bg-bg-3"
                                >
                                  {thumbSrc && (
                                    <Image
                                      unoptimized={!demo}
                                      src={thumbSrc}
                                      alt=""
                                      fill
                                      sizes="28px"
                                      className="object-cover"
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Fundo do Hero: Faixa de Números Compacta (~110-120px) */}
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 relative z-10 w-full h-[110px] sm:h-[120px] flex items-center border-t border-line/60">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-center text-center w-full">
            <div className="p-1.5">
              <span className="font-display font-black text-xl sm:text-2xl text-text block tracking-tight">
                Catálogo <span className="text-brand text-xl">{demo ? 'demo' : 'Ponto Car'}</span>
              </span>
              <span className="text-[11px] uppercase tracking-wider text-text-muted font-bold block mt-0.5">
                {demo ? "Exemplos ilustrativos" : "Viaturas publicadas"}
              </span>
            </div>

            <div className="p-3 relative">
              <div className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-[1px] h-8 bg-gradient-to-b from-transparent via-brand to-transparent"></div>
              <span className="font-display font-black text-2xl sm:text-3xl text-text block tracking-tight">
                Simulador
              </span>
              <span className="text-[11px] uppercase tracking-wider text-text-muted font-bold block mt-0.5">
                Cálculo indicativo
              </span>
            </div>

            <div className="p-3 relative">
              <div className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-[1px] h-8 bg-gradient-to-b from-transparent via-brand to-transparent"></div>
              <span className="font-display font-black text-2xl sm:text-3xl text-text block tracking-tight">
                Retoma
              </span>
              <span className="text-[11px] uppercase tracking-wider text-text-muted font-bold block mt-0.5">
                Consulte o stand
              </span>
            </div>

            <div className="p-3 relative">
              <div className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-[1px] h-8 bg-gradient-to-b from-transparent via-brand to-transparent"></div>
              <span className="font-display font-black text-2xl sm:text-3xl text-text block tracking-tight tabular-nums">
                {cars.length} <span className="text-brand text-xl">viaturas</span>
              </span>
              <span className="text-[11px] uppercase tracking-wider text-text-muted font-bold block mt-0.5">
                {demo ? "Exemplos no catálogo" : "Viaturas no catálogo"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          MARQUEE BANNER EM --bg-1 COM PONTOS VERMELHOS
          ======================================================== */}
      <div className="w-full bg-bg-1 text-silver overflow-hidden py-3 border-y border-line relative z-20">
        <div className="animate-marquee-slow whitespace-nowrap text-xs font-bold tracking-widest uppercase flex items-center gap-8">
          <span className="inline-flex items-center gap-5">
            <span>{demo ? "CATÁLOGO DE DEMONSTRAÇÃO" : "CATÁLOGO PONTO CAR"}</span>
            <span className="text-brand text-sm">●</span>
            <span>SIMULAÇÃO INDICATIVA</span>
            <span className="text-brand text-sm">●</span>
            <span>PEDIDO DE RETOMA</span>
            <span className="text-brand text-sm">●</span>
            <span>STAND EM AMADORA</span>
            <span className="text-brand text-sm">●</span>
            <span>CONDIÇÕES A CONFIRMAR</span>
            <span className="text-brand text-sm">●</span>
          </span>
          <span className="inline-flex items-center gap-5">
            <span>{demo ? "CATÁLOGO DE DEMONSTRAÇÃO" : "CATÁLOGO PONTO CAR"}</span>
            <span className="text-brand text-sm">●</span>
            <span>SIMULAÇÃO INDICATIVA</span>
            <span className="text-brand text-sm">●</span>
            <span>PEDIDO DE RETOMA</span>
            <span className="text-brand text-sm">●</span>
            <span>STAND EM AMADORA</span>
            <span className="text-brand text-sm">●</span>
            <span>CONDIÇÕES A CONFIRMAR</span>
            <span className="text-brand text-sm">●</span>
          </span>
        </div>
      </div>

      {/* ========================================================
          2. PROCURAR POR TIPO (Superfície --bg-0, 5 Categorias em --bg-2)
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-0 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-3">
            <div>
              <div className="inline-flex items-center gap-2 mb-3">
                <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                  Tipologia
                </span>
              </div>
              <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight [text-wrap:balance]">
                Procurar por Tipo de Viatura<span className="text-brand inline-block ml-1">●</span>
              </h2>
            </div>
            <Link
              href="/stock"
              className="text-xs font-bold text-text hover:text-brand transition-colors flex items-center gap-1 group"
            >
              <span>Ver todas as viaturas</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <Link
              href="/stock?segmento=Citadino"
              className="p-5 rounded-2xl bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover transition-all duration-300 text-center group flex flex-col items-center justify-between min-h-[145px]"
            >
              <div className="w-12 h-12 rounded-xl bg-bg-3 flex items-center justify-center text-brand mb-3 border border-line group-hover:border-brand/40 transition-colors">
                <Car className="w-6 h-6 text-brand" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-text">Citadino</p>
                <span className="text-[11px] text-text-muted block mt-0.5 tabular-nums">
                  {typeCounts.citadino} {typeCounts.citadino === 1 ? 'viatura' : 'viaturas'}
                </span>
              </div>
            </Link>

            <Link
              href="/stock?segmento=SUV"
              className="p-5 rounded-2xl bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover transition-all duration-300 text-center group flex flex-col items-center justify-between min-h-[145px]"
            >
              <div className="w-12 h-12 rounded-xl bg-bg-3 flex items-center justify-center text-brand mb-3 border border-line group-hover:border-brand/40 transition-colors">
                <Compass className="w-6 h-6 text-brand" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-text">SUV</p>
                <span className="text-[11px] text-text-muted block mt-0.5 tabular-nums">
                  {typeCounts.suv} {typeCounts.suv === 1 ? 'viatura' : 'viaturas'}
                </span>
              </div>
            </Link>

            <Link
              href="/stock?segmento=Station+Wagon"
              className="p-5 rounded-2xl bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover transition-all duration-300 text-center group flex flex-col items-center justify-between min-h-[145px]"
            >
              <div className="w-12 h-12 rounded-xl bg-bg-3 flex items-center justify-center text-brand mb-3 border border-line group-hover:border-brand/40 transition-colors">
                <Layers className="w-6 h-6 text-brand" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-text">Carrinha</p>
                <span className="text-[11px] text-text-muted block mt-0.5 tabular-nums">
                  {typeCounts.carrinha} {typeCounts.carrinha === 1 ? 'viatura' : 'viaturas'}
                </span>
              </div>
            </Link>

            <Link
              href="/stock?combustivel=Híbrido"
              className="p-5 rounded-2xl bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover transition-all duration-300 text-center group flex flex-col items-center justify-between min-h-[145px]"
            >
              <div className="w-12 h-12 rounded-xl bg-bg-3 flex items-center justify-center text-brand mb-3 border border-line group-hover:border-brand/40 transition-colors">
                <Zap className="w-6 h-6 text-brand" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-text">Híbrido / EV</p>
                <span className="text-[11px] text-text-muted block mt-0.5 tabular-nums">
                  {typeCounts.eletrico} {typeCounts.eletrico === 1 ? 'viatura' : 'viaturas'}
                </span>
              </div>
            </Link>

            <Link
              href="/stock?caixa=Automática"
              className="p-5 rounded-2xl bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover transition-all duration-300 text-center group flex flex-col items-center justify-between min-h-[145px]"
            >
              <div className="w-12 h-12 rounded-xl bg-bg-3 flex items-center justify-center text-brand mb-3 border border-line group-hover:border-brand/40 transition-colors">
                <Cog className="w-6 h-6 text-brand" />
              </div>
              <div>
                <p className="font-display font-extrabold text-sm text-text">Automático</p>
                <span className="text-[11px] text-text-muted block mt-0.5 tabular-nums">
                  {typeCounts.automatico} {typeCounts.automatico === 1 ? 'viatura' : 'viaturas'}
                </span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Divisor Vermelho */}
      <div className="red-divider"></div>

      {/* ========================================================
          3. ÚLTIMAS ENTRADAS (Superfície --bg-1)
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-1 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-4">
            <div>
              <div className="inline-flex items-center gap-2 mb-3">
                <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                  {demo ? "Exemplos do Catálogo" : "Viaturas do catálogo"}
                </span>
              </div>
              <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight [text-wrap:balance]">
                {demo ? "Explore o catálogo demo" : "Explore o catálogo"}<span className="text-brand inline-block ml-1">●</span>
              </h2>
            </div>

            <Link
              href="/stock"
              className="inline-flex items-center gap-2 font-display font-bold text-sm text-text hover:text-white transition-colors group"
            >
              <span>{demo ? 'Ver catálogo demo' : 'Ver catálogo'} ({cars.length} {demo ? 'exemplos' : 'viaturas'})</span>
              <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center text-xs group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {recentCars.length === 0 && <p role="status">Sem viaturas disponíveis neste momento.</p>}
            {recentCars.map((car) => (
              <CarCard demo={demo} key={car.id} car={car} />
            ))}
          </div>
        </div>
      </section>

      {/* Divisor Vermelho */}
      <div className="red-divider"></div>

      {/* ========================================================
          4. VIATURA EM DESTAQUE (Editorial 60/40 em --bg-2 com L-corners)
          ======================================================== */}
      {editorialCar && (<section className="py-[clamp(56px,8vh,96px)] bg-bg-0 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="mb-8 sm:mb-10 text-center sm:text-left">
            <div className="inline-flex items-center gap-2 mb-3">
              <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                {demo ? "Exemplo em Destaque" : "Viatura em destaque"}
              </span>
            </div>
            <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight [text-wrap:balance]">
              Viatura em Destaque<span className="text-brand inline-block ml-1">●</span>
            </h2>
          </div>

          {/* Cartão Editorial com Cantos em L */}
          <div className="bg-bg-2 text-text rounded-3xl border border-line shadow-card overflow-hidden relative">
            <div className="corner-l-tl"></div>
            <div className="corner-l-br"></div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
              {/* Foto 60% */}
              <div className="lg:col-span-7 relative aspect-[4/3] lg:aspect-auto w-full min-h-[320px] lg:min-h-[460px] overflow-hidden bg-bg-3">
                {(() => {
                  const edPhoto = editorialCar.fotos?.[0] ?? (editorialCar.imagens[0] ? { src: editorialCar.imagens[0], alt: editorialCar.imagemAlt || `${editorialCar.marca} ${editorialCar.modelo}` } : undefined);
                  return edPhoto && failedEditorialSrc !== edPhoto.src ? (
                    <Image
                      unoptimized={!demo}
                      src={edPhoto.src}
                      alt={edPhoto.alt}
                      fill
                      sizes="(max-width: 1024px) 100vw, 60vw"
                      className="object-cover object-center scale-[1.08] hover:scale-110 transition-transform duration-700"
                      onError={() => setFailedEditorialSrc(edPhoto.src)}
                    />
                  ) : (
                    <CarPhotoPlaceholder label="Sem fotografia" />
                  );
                })()}
                <div className="absolute top-4 left-4 z-10">
                  <span className="px-3.5 py-1.5 bg-brand text-white text-xs font-bold uppercase tracking-wider rounded-full shadow-brand-sm">
                    {demo ? "Demonstração" : "Em destaque"}
                  </span>
                </div>
              </div>

              {/* Dados 40% */}
              <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between bg-bg-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-text-muted block mb-1">
                    {editorialCar.marca}
                  </span>
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-text mb-2 leading-tight">
                    {editorialCar.modelo}
                  </h3>
                  <p className="text-xs sm:text-sm text-text-muted font-medium mb-6">
                    {editorialCar.versao}
                  </p>

                  {/* Specs */}
                  <div className="grid grid-cols-2 gap-3 text-xs text-text pb-6 mb-6 border-b border-line font-semibold">
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-3 border border-line">
                      <Calendar className="w-4 h-4 text-brand" />
                      <span>{editorialCar.ano}</span>
                    </div>
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-3 border border-line">
                      <Gauge className="w-4 h-4 text-brand" />
                      <span className="tabular-nums">{formatKm(editorialCar.km)}</span>
                    </div>
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-3 border border-line">
                      <Fuel className="w-4 h-4 text-brand" />
                      <span>{editorialCar.combustivel}</span>
                    </div>
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-3 border border-line">
                      <Cog className="w-4 h-4 text-brand" />
                      <span>{editorialCar.caixa}</span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed mb-6 line-clamp-3">
                    <strong>{demo ? "Descrição de demonstração: " : "Descrição: "}</strong>{editorialCar.descricao}
                  </p>
                </div>

                <div>
                  <div className="mb-6">
                    <span className="text-xs text-text-muted block mb-0.5 uppercase tracking-wider text-[10px]">
                      {demo ? "Preço ilustrativo:" : "Preço"}
                    </span>
                    <span className="font-display font-black text-3xl sm:text-4xl text-text tracking-tight tabular-nums whitespace-nowrap">
                      {formatPrice(editorialCar.preco)}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <Link
                      href={`/stock/${editorialCar.slug}`}
                      className="flex-1 py-3 px-5 bg-brand hover:bg-brand-hot text-white rounded-xl text-xs font-bold uppercase tracking-wider text-center transition-all flex items-center justify-center gap-2 shadow-brand-sm"
                    >
                      <span>Ver Viatura</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <a
                      href={`${siteConfig.whatsapp.url}?text=${encodeURIComponent(
                        `Olá! Tenho interesse no ${editorialCar.marca} ${editorialCar.modelo} em destaque (${formatPrice(editorialCar.preco)}).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-3 px-5 bg-whatsapp hover:brightness-105 text-white rounded-xl text-xs font-bold uppercase tracking-wider text-center transition-all flex items-center justify-center gap-2 shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4 fill-white" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>)}

      {/* Divisor Vermelho */}
      <div className="red-divider"></div>

      {/* ========================================================
          5. ORÇAMENTO: CARTÃO --bg-2 COM L-CORNERS E SLIDER VERMELHO
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-1 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="bg-bg-2 text-text rounded-3xl p-8 sm:p-12 border border-line shadow-card relative overflow-hidden">
            <div className="corner-l-tl"></div>
            <div className="corner-l-br"></div>

            <div className="relative z-10 max-w-3xl mx-auto text-center mb-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-bg-3 border border-line mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                  Filtro Interativo
                </span>
              </div>
              <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] tracking-tight mb-3 text-text [text-wrap:balance]">
                Viaturas à medida do seu orçamento<span className="text-brand inline-block ml-1">●</span>
              </h2>
              <p className="text-[16px] sm:text-[18px] text-text-muted max-w-xl mx-auto font-normal leading-relaxed">
                {demo ? "Arraste o cursor para explorar exemplos de viaturas dentro do valor indicado. Os preços são ilustrativos." : "Arraste o cursor para explorar as viaturas dentro do valor indicado."}
              </p>

              {/* Slider com ponto vermelho e acento */}
              <div className="mt-8 bg-bg-3 border border-line p-6 sm:p-8 rounded-2xl max-w-xl mx-auto shadow-inner">
                <div className="flex justify-between items-baseline mb-4">
                  <span className="text-xs uppercase tracking-wider text-text-muted font-semibold">
                    Orçamento Máximo:
                  </span>
                  <span className="font-display font-black text-3xl sm:text-4xl text-text tabular-nums tracking-tight">
                    {formatPrice(budget)}
                  </span>
                </div>

                <input
                  type="range" aria-label="Orçamento máximo"
                  min="6000"
                  max="26000"
                  step="500"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full h-2 bg-bg-1 rounded-lg appearance-none cursor-pointer accent-brand mb-4 border border-line"
                />

                <div className="flex justify-between text-xs text-text-muted font-semibold mb-4">
                  <span>6 000 €</span>
                  <span>16 000 €</span>
                  <span>26 000 €</span>
                </div>

                <div className="text-xs text-text-muted flex items-center justify-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand animate-pulse"></span>
                  <span>
                    <strong className="text-text font-bold">{budgetCars.length}</strong> {budgetCars.length === 1 ? 'viatura' : 'viaturas'} até este valor
                  </span>
                </div>
              </div>
            </div>

            {/* Mini-grelha de 3 carros vivos */}
            <div className="relative z-10">
              {budgetCars.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {budgetCars.map((car) => (
                    <CarCard demo={demo} key={car.id} car={car} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 bg-bg-3 rounded-2xl border border-line">
                  <p className="text-text-muted text-xs sm:text-sm">
                    Nenhuma viatura abaixo de {formatPrice(budget)}. Ajuste o valor ou fale connosco.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Divisor Vermelho */}
      <div className="red-divider"></div>

      {/* ========================================================
          6. SERVIÇOS (3 Cartões em --bg-2, Números em Contorno Metálico)
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-0 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
            <div className="inline-flex items-center gap-2 mb-3">
              <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                Soluções Ponto Car
              </span>
            </div>
            <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight [text-wrap:balance]">
              Os Nossos Serviços<span className="text-brand inline-block ml-1">●</span>
            </h2>
            <p className="text-[16px] sm:text-[18px] text-text-muted mt-3 font-normal leading-relaxed">
              Tudo o que precisa num único stand, com a seriedade e o apoio que merece.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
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
                <h3 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                  Financiamento Automóvel
                </h3>
                <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                  Consulte o simulador indicativo e contacte-nos para confirmar as condições de financiamento aplicáveis.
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
                <h3 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                  Viatura sob Encomenda
                </h3>
                <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                  Indique a viatura que procura e confirme com o stand a possibilidade de encomenda e as condições aplicáveis.
                </p>
              </div>
              <Link
                href="/servicos/viatura-sob-encomenda"
                className="inline-flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-text group-hover:text-brand-text transition-colors pt-4 border-t border-line"
              >
                <span>Fazer Pedido</span>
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
                <h3 className="font-display font-black text-xl text-text mb-3 group-hover:text-brand-text transition-colors">
                  Compramos o Seu Carro
                </h3>
                <p className="text-text-muted text-xs sm:text-sm leading-relaxed mb-6">
                  Avaliação presencial ou online sem compromisso. Contacte-nos para confirmar o processo e a documentação necessária.
                </p>
              </div>
              <Link
                href="/servicos/compramos-o-seu-carro"
                className="inline-flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-text group-hover:text-brand-text transition-colors pt-4 border-t border-line"
              >
                <span>Pedir Avaliação</span>
                <span className="w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center text-xs group-hover:translate-x-1 transition-transform">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          7. FAIXA VERMELHA DE RETOMA (A Única Faixa Vermelha Sólida)
          ======================================================== */}
      <BrandSurface
        as="section"
        className="py-[clamp(56px,8vh,96px)] bg-brand text-white relative overflow-hidden"
      >
        {/* Anel vazado a branco 10% */}
        <div className="absolute -right-24 -top-24 w-[420px] h-[420px] border-[36px] border-white/10 rounded-full pointer-events-none"></div>

        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 text-center relative z-10">
          <span className="inline-block py-1 px-3.5 rounded-full bg-bg-0/30 text-white text-[11px] font-bold uppercase tracking-widest mb-4 backdrop-blur-sm">
            Pedido de retoma
          </span>
          <h2 className="font-display font-black text-[clamp(28px,3.8vw,56px)] tracking-tight mb-4 leading-tight text-white [text-wrap:balance]">
            Quer vender o seu carro? Fale connosco.
          </h2>
          <p className="text-white/90 text-[16px] sm:text-[18px] max-w-2xl mx-auto mb-8 leading-relaxed font-normal">
            Prepare os dados da sua viatura e contacte o stand pelo WhatsApp para conhecer o processo de avaliação e as condições aplicáveis.
          </p>

          <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
            <Button
              href="/servicos/compramos-o-seu-carro"
              variant="primary"
              size="lg"
              className="w-full sm:w-auto"
            >
              Pedir Avaliação
            </Button>
            <Button
              href={siteConfig.whatsapp.url}
              variant="whatsapp"
              size="lg"
              className="w-full sm:w-auto"
            >
              Falar no WhatsApp
            </Button>
          </div>
        </div>
      </BrandSurface>

      {/* ========================================================
          8. COMO FUNCIONA (Superfície --bg-0, 3 Passos com Linha)
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-0 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
            <div className="inline-flex items-center gap-2 mb-3">
              <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                Transparência
              </span>
            </div>
            <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight [text-wrap:balance]">
              Como Funciona<span className="text-brand inline-block ml-1">●</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Step 01 */}
            <div className="bg-bg-2 p-8 rounded-3xl border border-line shadow-card text-center relative flex flex-col items-center">
              <div className="w-14 h-14 bg-brand text-white rounded-full font-display font-black text-xl flex items-center justify-center mb-6 shadow-brand-sm">
                1
              </div>
              <h3 className="font-display font-bold text-lg text-text mb-2">
                Escolha a sua Viatura
              </h3>
              <p className="text-text-muted text-xs leading-relaxed">
                {demo ? "Explore exemplos de viaturas, compare características e guarde favoritos durante a navegação neste protótipo." : "Explore as viaturas, compare características e guarde favoritos durante a navegação."}
              </p>
            </div>

            {/* Step 02 */}
            <div className="bg-bg-2 p-8 rounded-3xl border border-line shadow-card text-center relative flex flex-col items-center">
              <div className="w-14 h-14 bg-brand text-white rounded-full font-display font-black text-xl flex items-center justify-center mb-6 shadow-brand-sm">
                2
              </div>
              <h3 className="font-display font-bold text-lg text-text mb-2">
                Visite e Teste
              </h3>
              <p className="text-text-muted text-xs leading-relaxed">
                Contacte o stand para confirmar a disponibilidade real e combinar uma visita.
              </p>
            </div>

            {/* Step 03 */}
            <div className="bg-bg-2 p-8 rounded-3xl border border-line shadow-card text-center relative flex flex-col items-center">
              <div className="w-14 h-14 bg-brand text-white rounded-full font-display font-black text-xl flex items-center justify-center mb-6 shadow-brand-sm">
                3
              </div>
              <h3 className="font-display font-bold text-lg text-text mb-2">
                Confirme as Condições
              </h3>
              <p className="text-text-muted text-xs leading-relaxed">
                Confirme com o stand o preço, a garantia e as condições aplicáveis à viatura real antes de decidir.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Divisor Vermelho */}
      <div className="red-divider"></div>

      {/* ========================================================
          9. LOCALIZAÇÃO E CONTACTOS (Superfície --bg-1)
          ======================================================== */}
      <section className="py-[clamp(56px,8vh,96px)] bg-bg-1 relative">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-bg-2 border border-line shadow-sm mb-4">
                <span className="w-2 h-2 rounded-full bg-brand"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-text">
                  Confirme o horário
                </span>
              </div>

              <h2 className="font-display font-black text-[clamp(26px,2.6vw,40px)] text-text tracking-tight mb-6 [text-wrap:balance]">
                Visite o Stand Ponto Car<span className="text-brand inline-block ml-1">●</span>
              </h2>

              <div className="space-y-4 text-xs text-text mb-8">
                <div className="p-4 bg-bg-2 rounded-2xl border border-line shadow-card">
                  <span className="text-text-muted block text-[11px] uppercase tracking-wider mb-1">
                    Localização:
                  </span>
                  <p className="font-bold text-text text-sm flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-brand" />
                    <span>Amadora, Portugal</span>
                  </p>
                  <p className="text-text-muted text-xs mt-1 italic">
                    {siteConfig.location.address}
                  </p>
                </div>

                <div className="p-4 bg-bg-2 rounded-2xl border border-line shadow-card">
                  <span className="text-text-muted block text-[11px] uppercase tracking-wider mb-1">
                    Horário:
                  </span>
                  <p className="font-semibold text-text flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-brand" />
                    <span>{siteConfig.location.openingHours}</span>
                  </p>
                </div>

                <div className="p-4 bg-bg-2 rounded-2xl border border-line shadow-card">
                  <span className="text-text-muted block text-[11px] uppercase tracking-wider mb-1">
                    Contacto Direto:
                  </span>
                  <a
                    href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
                    className="font-black text-brand-text text-base tracking-tight hover:underline flex items-center gap-1.5"
                  >
                    <Phone className="w-4 h-4 text-brand" />
                    <span>{siteConfig.contact.phone}</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-4">
                <a
                  href={siteConfig.whatsapp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3.5 bg-whatsapp hover:brightness-105 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shadow-sm"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  <span>WhatsApp Imediato</span>
                </a>
                <Link
                  href="/contactos"
                  className="px-6 py-3.5 bg-bg-2 hover:bg-bg-3 text-text border border-line font-bold rounded-xl text-xs uppercase tracking-wider transition-all shadow-sm"
                >
                  Página de Contactos
                </Link>
              </div>
            </div>

            {/* Mapa Interativo Dark */}
            <div className="h-80 sm:h-96 rounded-3xl overflow-hidden border border-line shadow-card relative bg-bg-2">
              <LocationLink />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
