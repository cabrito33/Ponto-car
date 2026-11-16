'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: string;
  breadcrumbs: BreadcrumbItem[];
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  breadcrumbs,
  subtitle,
  badge = 'Stand Automóvel em Amadora',
  actions,
}: PageHeaderProps) {
  return (
    <section className="relative bg-bg-1 text-text pt-24 pb-7 sm:pt-28 sm:pb-9 border-b border-line overflow-hidden bg-diagonal-lines">
      {/* Brilho suave no canto */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-brand-glow/15 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

      {/* Linha vermelha fina na base com desvanecimento */}
      <div className="absolute bottom-0 inset-x-0 red-divider"></div>

      <div className="container mx-auto px-6 sm:px-8 relative z-10 max-w-[1320px]">
        {/* Breadcrumbs */}
        <nav aria-label="Navegação estrutural" className="flex items-center gap-1.5 text-xs text-text-muted mb-3 flex-wrap">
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

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            {badge && (
              <div className="inline-flex items-center gap-2 mb-3">
                <span className="w-5 h-[1.5px] bg-brand animate-line-expand"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-text">
                  {badge}
                </span>
              </div>
            )}
            <h1 className="font-display font-black text-[clamp(32px,3.6vw,56px)] text-text tracking-[-0.02em] leading-tight [text-wrap:balance]">
              {title}
              <span className="text-brand inline-block ml-1 animate-dot-glow">●</span>
            </h1>
            {subtitle && (
              <p className="text-[16px] sm:text-[18px] text-text-muted mt-3.5 max-w-2xl font-normal leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="flex items-center gap-3 flex-shrink-0">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
