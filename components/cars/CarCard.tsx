'use client';

import { useEffect, useState } from 'react';
import { useCarSelection } from './CarSelection';
import { COMPARISON_LIMIT } from '@/lib/selection';
import Image from 'next/image';
import Link from 'next/link';
import { Camera, Heart, ArrowRightLeft, Calendar, Gauge, Fuel, Cog, ArrowRight } from 'lucide-react';
import { formatPrice, formatKm } from '@/lib/data';
import { siteConfig } from '@/config/site-config';

export interface CarCardProps {
  car: {
    id: string;
    slug: string;
    marca: string;
    modelo: string;
    versao?: string;
    preco: number;
    precoAnterior?: number;
    ano?: number;
    km?: number;
    combustivel?: string;
    caixa?: string;
    garantiaMeses?: number;
    estado?: string;
    ivaDedutivel?: boolean;
    imagemAlt?: string;
    imagens: string[];
    destaque?: boolean;
    dataEntrada?: string;
  };
  demo: boolean;
  compact?: boolean;
}

export function CarCard({ car, demo }: CarCardProps) {
  const { favorites, comparison, toggleFavorite, toggleComparison } = useCarSelection();
  const favorite = favorites.includes(car.id);
  const comparing = comparison.includes(car.id);
  const comparisonFull = comparison.length >= COMPARISON_LIMIT && !comparing;
  const {
    marca,
    modelo,
    versao,
    preco,
    precoAnterior,
    ano,
    km,
    combustivel,
    caixa,
    estado,
    ivaDedutivel,
    imagens,
    slug,
    dataEntrada,
  } = car;

  const totalPhotos = imagens.length;

  // Calculado por dataEntrada <= 14 dias
  const [isNewArrival, setIsNewArrival] = useState(false);
  useEffect(() => {
    if (!dataEntrada) return;
    const entryTime = new Date(dataEntrada).getTime();
    if (isNaN(entryTime)) return;
    const diffDays = (Date.now() - entryTime) / (1000 * 3600 * 24);
    setIsNewArrival(diffDays >= 0 && diffDays <= 14);
  }, [dataEntrada]);

  return (
    <article className="group h-full flex flex-col justify-between bg-bg-2 rounded-2xl overflow-hidden border border-line hover:border-brand/40 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 relative">
      {/* Linha de luz subtil na aresta superior ao hover */}
      <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20 pointer-events-none"></div>

      <div>
        {/* Foto Enquadramento 4:3 com zoom 1.08 para eliminar barras e transição */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-bg-3">
          <div
            className="w-full h-full relative"
            style={{
              maskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
            }}
          >
            <Image
              unoptimized={!demo}
              src={imagens[0] || '/logo-dark.svg'}
              alt={car.imagemAlt || `${marca} ${modelo} ${versao || ''}`}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover object-center scale-[1.08] group-hover:scale-115 transition-transform duration-500 ease-out"
            />
          </div>

          {/* Badges superiores na foto */}
          <div className="absolute top-3 left-3 max-w-[calc(100%-124px)] flex flex-wrap gap-1.5 z-10">
            {estado && estado !== 'Disponível' && (
              <span className="px-2.5 py-1 bg-silver-dark/95 text-white text-[10px] font-bold rounded-full uppercase tracking-wider backdrop-blur-sm shadow-sm">
                {estado}
              </span>
            )}
            {precoAnterior && precoAnterior > preco && (
              <span className="px-2.5 py-1 bg-brand text-white text-[10px] font-bold rounded-full uppercase tracking-wider shadow-sm flex items-center gap-1">
                <span>●</span> Preço reduzido
              </span>
            )}
            {isNewArrival && estado === 'Disponível' && (
              <span className="px-2.5 py-1 bg-bg-3/90 text-text border border-brand/50 text-[10px] font-bold rounded-full uppercase tracking-wider backdrop-blur-sm flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
                Nova entrada
              </span>
            )}
            {ivaDedutivel && (
              <span className="px-2.5 py-1 bg-bg-3/90 text-text-muted border border-line text-[10px] font-bold rounded-full uppercase tracking-wider backdrop-blur-sm">
                IVA Dedutível
              </span>
            )}
          </div>

          {/* Ações na foto: Favorito & Comparar */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
            <button
              type="button"
              aria-label={`${favorite ? 'Retirar' : 'Adicionar'} ${marca} ${modelo} ${favorite ? 'dos' : 'aos'} favoritos`}
              aria-pressed={favorite}
              onClick={() => toggleFavorite(car.id)}
              className="w-11 h-11 aria-pressed:bg-brand aria-pressed:text-white disabled:opacity-50 rounded-full bg-bg-3/90 hover:bg-brand text-text hover:text-white flex items-center justify-center border border-line backdrop-blur-sm transition-colors shadow-sm"
            >
              <Heart className={`w-4 h-4 ${favorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              aria-label={`${comparing ? 'Retirar da comparação:' : 'Comparar'} ${marca} ${modelo}`}
              aria-pressed={comparing}
              disabled={comparisonFull}
              title={comparisonFull ? 'Limite de 3 viaturas. Retire uma na página de comparação.' : 'Comparar viatura'}
              onClick={() => toggleComparison(car.id)}
              className="w-11 h-11 aria-pressed:bg-brand aria-pressed:text-white disabled:opacity-50 rounded-full bg-bg-3/90 hover:bg-brand text-text hover:text-white flex items-center justify-center border border-line backdrop-blur-sm transition-colors shadow-sm"
            >
              <ArrowRightLeft className={`w-4 h-4 ${comparing ? 'stroke-[3]' : ''}`} />
            </button>
          </div>

          {/* Contador de fotos (Lucide Camera) */}
          <div className="absolute bottom-3 left-3 px-2 py-1 rounded-full bg-bg-3/90 text-text-muted border border-line text-[11px] font-semibold backdrop-blur-sm flex items-center gap-1.5 shadow-sm z-10">
            <Camera className="w-3.5 h-3.5 text-silver" />
            <span className="tabular-nums text-text">{1}/{totalPhotos}</span>
          </div>

          {/* Botão rápido WhatsApp na foto */}
          <a
            href={`${siteConfig.whatsapp.url}?text=${encodeURIComponent(
              `Olá! Tenho interesse na viatura ${marca} ${modelo} (${formatPrice(preco)}).`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-3 right-3 px-2.5 py-1.5 bg-whatsapp hover:brightness-105 text-white rounded-full transition-all text-[11px] font-bold shadow-sm flex items-center gap-1 z-10"
            title="Pedir informações no WhatsApp"
            aria-label="Pedir informações no WhatsApp"
          >
            <span>WhatsApp</span>
          </a>
        </div>

        {/* Painel Inferior: fundo --bg-2 */}
        <div className="p-5 text-text">
          {demo && <p className="text-xs text-text-muted mb-2">Viatura de demonstração</p>}
          {/* Marca em maiúsculas pequenas */}
          <span className="text-[11px] font-bold uppercase tracking-widest text-text-muted block mb-1">
            {marca}
          </span>

          {/* Modelo em 2 linhas */}
          <h3 className="font-display font-extrabold text-base sm:text-lg text-text leading-snug line-clamp-2 mb-3 group-hover:text-brand-text transition-colors">
            {modelo} {versao ? <span className="font-normal text-text-muted text-xs sm:text-sm">{versao}</span> : null}
          </h3>

          {/* Linha de specs com ícones em prata */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted pb-3 mb-3 border-b border-line font-medium">
            {ano && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-silver" />
                <span className="tabular-nums">{ano}</span>
              </span>
            )}
            {km !== undefined && (
              <span className="flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-silver" />
                <span className="tabular-nums">{formatKm(km)}</span>
              </span>
            )}
            {combustivel && (
              <span className="flex items-center gap-1">
                <Fuel className="w-3.5 h-3.5 text-silver" />
                <span>{combustivel}</span>
              </span>
            )}
            {caixa && (
              <span className="flex items-center gap-1">
                <Cog className="w-3.5 h-3.5 text-silver" />
                <span>{caixa}</span>
              </span>
            )}
          </div>

          {/* Preço em --text (peso 800), NUNCA vermelho */}
          <div className="flex items-baseline justify-between gap-2">
            <div>
              {precoAnterior && precoAnterior > preco && (
                <s className="text-xs text-silver-dark tabular-nums line-through block">
                  {formatPrice(precoAnterior)}
                </s>
              )}
              <span className="text-2xl font-black text-text tracking-tight tabular-nums whitespace-nowrap">
                {formatPrice(preco)}
              </span>
            </div>

            {/* Financiamento sujeito a informação validada; sem mensalidade comercial. */}

          </div>
        </div>
      </div>

      <div className="px-5 pb-3 text-xs" aria-live="polite">
        {(favorite || comparing || comparisonFull) && <Link href="/selecionadas" className="underline">{comparisonFull ? 'Comparação limitada a 3 — gerir seleção' : 'Ver favoritos e comparação'}</Link>}
      </div>
      {/* Botão Hover & Ver Detalhes */}
      <div className="px-5 pb-5 pt-0">
        <Link
          href={`/stock/${slug}`}
          className="w-full flex items-center justify-between py-2.5 px-4 bg-brand hover:bg-brand-hot text-white rounded-xl text-xs font-bold transition-all duration-200 group/btn shadow-brand-sm group-hover:translate-y-[-2px]"
        >
          <span>Ver viatura</span>
          <span className="w-6 h-6 rounded-full bg-white/20 group-hover/btn:bg-white text-white group-hover/btn:text-brand flex items-center justify-center transition-transform group-hover/btn:translate-x-1">
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>
    </article>
  );
}
