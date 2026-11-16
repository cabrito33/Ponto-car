'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageCoverProps {
  image?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  variant?: 'default' | 'compact';
  children?: React.ReactNode;
}

export function PageCover({
  image = '/covers/stock-cover.webp',
  eyebrow,
  title,
  subtitle,
  breadcrumbs = [],
  variant = 'default',
  children,
}: PageCoverProps) {
  const isCompact = variant === 'compact';

  return (
    <div className="relative w-full overflow-hidden bg-bg-0 text-text">
      {/* 1. SECÇÃO DA CAPA CINEMATOGRÁFICA */}
      <section
        className={`relative w-full flex flex-col justify-end overflow-hidden bg-diagonal-lines ${
          isCompact
            ? 'h-[clamp(320px,40svh,400px)] pt-[96px] pb-10'
            : 'h-[clamp(380px,46svh,500px)] pt-[96px] pb-12'
        }`}
      >
        {/* Imagem de Fundo Full-Bleed com Zoom Lento */}
        <div
          className={`absolute inset-0 z-0 overflow-hidden pointer-events-none ${
            isCompact ? 'left-auto w-full md:w-3/4' : 'w-full'
          }`}
          style={
            isCompact
              ? {
                  maskImage:
                    'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 25%, black 75%), linear-gradient(to bottom, black 50%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.4) 25%, black 75%), linear-gradient(to bottom, black 50%, transparent 100%)',
                }
              : undefined
          }
        >
          <Image
            src={image}
            alt=""
            fill
            priority
            sizes="100vw"
            quality={85}
            className="object-cover object-center scale-100 animate-cover-zoom brightness-[0.72] contrast-[1.08]"
          />
        </div>

        {/* OVERLAYS CINEMATOGRÁFICOS DE LEGIBILIDADE E FUSÃO ÓPTICA */}
        {/* A. Gradiente lateral esquerdo (WCAG AAA para contraste do texto) */}
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background: isCompact
              ? 'linear-gradient(90deg, #060607 0%, rgba(6,6,7,0.96) 38%, rgba(6,6,7,0.72) 65%, transparent 100%)'
              : 'linear-gradient(90deg, rgba(6,6,7,0.96) 0%, rgba(6,6,7,0.85) 45%, rgba(6,6,7,0.40) 75%, transparent 100%)',
          }}
        />

        {/* B. Gradiente inferior que funde 100% com --bg-0 */}
        <div
          className={`absolute inset-x-0 bottom-0 z-10 pointer-events-none ${
            isCompact ? 'h-36' : 'h-52'
          }`}
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(6,6,7,0.45) 35%, rgba(6,6,7,0.92) 75%, #060607 100%)',
          }}
        />

        {/* C. Vinheta radial subtil */}
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 70% 30%, transparent 30%, rgba(6,6,7,0.60) 100%)',
          }}
        />

        {/* D. Duplo Swoosh Vermelho SVG: estritamente restrito à metade direita sobre o carro, nunca sobre o texto */}
        <div
          className="absolute right-0 top-0 bottom-0 w-full sm:w-2/3 lg:w-1/2 z-10 pointer-events-none overflow-hidden opacity-35"
          style={{
            maskImage: 'linear-gradient(to right, transparent 0%, black 25%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 25%)',
          }}
        >
          <svg
            viewBox="0 0 720 500"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-cover"
            preserveAspectRatio="none"
          >
            <path
              d="M-40 420 C 180 390, 360 260, 540 280 C 650 290, 720 200, 780 140"
              stroke="var(--brand)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="animate-swoosh-1"
            />
            <path
              d="M 10 440 C 220 410, 400 280, 580 300 C 680 310, 740 220, 800 160"
              stroke="var(--brand-hot)"
              strokeWidth="1.2"
              strokeDasharray="4 8"
              strokeLinecap="round"
              className="animate-swoosh-2 opacity-60"
            />
          </svg>
        </div>

        {/* CONTEÚDO EDITORIAL DA CAPA: alinhado na margem padrão 1320px */}
        <div className="container mx-auto px-6 sm:px-8 relative z-20 max-w-[1320px] w-full">
          {/* Breadcrumbs */}
          {breadcrumbs.length > 0 && (
            <nav
              aria-label="Navegação estrutural"
              className="flex items-center gap-1.5 text-xs text-text-muted mb-3 flex-wrap"
            >
              <Link href="/" className="hover:text-white transition-colors">
                Início
              </Link>
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={idx} className="flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-silver-dark flex-shrink-0" />
                    {crumb.href && !isLast ? (
                      <Link href={crumb.href} className="hover:text-white transition-colors">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="text-text font-semibold">{crumb.label}</span>
                    )}
                  </span>
                );
              })}
            </nav>
          )}

          {/* Eyebrow de Assinatura: traço + UM ponto + texto ("— ● STOCK") */}
          {eyebrow && (
            <div className="inline-flex items-center gap-2 mb-3">
              <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-brand animate-dot-glow"></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                {eyebrow.replace(/^[•●—\s]+/, '')}
              </span>
            </div>
          )}

          {/* Título Principal: clamp(32px, 3.6vw, 56px), em ≥768px numa linha só */}
          <h1 className="font-display font-black text-[clamp(32px,3.6vw,56px)] text-text tracking-[-0.02em] leading-tight md:whitespace-nowrap [text-wrap:balance] drop-shadow-md">
            {title}
            <span className="text-brand inline-block ml-1 animate-dot-glow">●</span>
          </h1>

          {/* Subtítulo Dinâmico: 16-18px */}
          {subtitle && (
            <p className="text-[16px] sm:text-[18px] text-text-muted mt-3 max-w-2xl font-normal leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Linha Vermelha de Assinatura na Base da Capa */}
        <div className="absolute bottom-0 inset-x-0 red-divider z-20 pointer-events-none"></div>
      </section>

      {/* 2. SLOT FLUTUANTE (SOBREPOSTO À BASE DA CAPA EM -40px) */}
      {children && (
        <div className="relative z-30 container mx-auto px-6 sm:px-8 -mt-10 mb-6 max-w-[1320px] w-full">
          {children}
        </div>
      )}
    </div>
  );
}
