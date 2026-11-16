'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { useBrandSurface } from './BrandSurface';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  href?: string;
  target?: string;
  rel?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'whatsapp' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  arrow?: boolean;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(
  (
    {
      href,
      target,
      rel,
      variant = 'primary',
      size = 'md',
      arrow = false,
      icon,
      className = '',
      children,
      ...buttonProps
    },
    ref
  ) => {
    const isBrandSurface = useBrandSurface();

    // Sizing
    const sizeClasses = {
      sm: 'px-4 py-2 text-xs rounded-xl gap-2',
      md: 'px-6 py-3.5 text-xs rounded-xl gap-2.5',
      lg: 'px-8 py-4 text-xs sm:text-sm rounded-2xl gap-3',
    }[size];

    // Base styling
    const baseClasses =
      'inline-flex items-center justify-center font-display font-bold uppercase tracking-wider transition-all duration-200 focus:outline-none group select-none whitespace-nowrap';

    let variantClasses = '';
    let arrowElement = null;

    if (isBrandSurface) {
      // ON-BRAND VARIANTES (Nunca vermelho sobre vermelho)
      if (variant === 'primary') {
        // Variante on-brand PRIMÁRIA: fundo #060607, texto --text, borda 1 px rgba(255,255,255,.12), seta num círculo --brand com seta branca, sombra 0 10px 24px -8px rgba(0,0,0,.55); hover: fundo #131316 + elevação + seta a deslizar; foco: anel branco de 2 px.
        variantClasses =
          'bg-[#060607] text-text border border-white/12 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.55)] hover:bg-[#131316] hover:-translate-y-0.5 focus:ring-2 focus:ring-white';
        arrowElement = (
          <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center transition-transform group-hover:translate-x-1 flex-shrink-0">
            <ArrowRight className="w-3 h-3" />
          </span>
        );
      } else if (variant === 'secondary' || variant === 'outline') {
        // Variante on-brand SECUNDÁRIA: transparente, borda 1.5 px rgba(255,255,255,.75), texto branco; hover: preenche a branco com texto --brand-dark.
        variantClasses =
          'bg-transparent border-[1.5px] border-white/75 text-white hover:bg-white hover:text-brand-dark hover:border-white focus:ring-2 focus:ring-white';
      } else if (variant === 'whatsapp') {
        // Botão de WhatsApp sobre vermelho: preto com ícone de WhatsApp (o verde choca com o vermelho)
        variantClasses =
          'bg-[#060607] text-text border border-white/12 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.55)] hover:bg-[#131316] hover:-translate-y-0.5 focus:ring-2 focus:ring-white';
        if (!icon) {
          icon = <MessageCircle className="w-4 h-4 fill-white text-[#060607]" />;
        }
      } else {
        variantClasses = 'text-white hover:bg-white/10';
      }
    } else {
      // STANDARD VARIANTES (Superfícies normais)
      if (variant === 'primary') {
        variantClasses =
          'bg-brand hover:bg-brand-hot text-white shadow-brand-sm hover:-translate-y-0.5 hover:shadow-brand-glow focus:ring-2 focus:ring-brand';
        if (arrow) {
          arrowElement = (
            <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white text-white group-hover:text-brand flex items-center justify-center transition-transform group-hover:translate-x-1 flex-shrink-0">
              <ArrowRight className="w-3 h-3" />
            </span>
          );
        }
      } else if (variant === 'secondary') {
        variantClasses =
          'bg-bg-2 hover:bg-bg-3 text-text border border-line hover:border-silver/40 shadow-card focus:ring-2 focus:ring-line';
      } else if (variant === 'outline') {
        variantClasses =
          'bg-transparent border border-line hover:border-brand text-text hover:text-white hover:bg-bg-2 focus:ring-2 focus:ring-brand';
      } else if (variant === 'whatsapp') {
        variantClasses =
          'bg-whatsapp hover:brightness-105 text-white shadow-sm hover:scale-[1.02] focus:ring-2 focus:ring-whatsapp';
        if (!icon) {
          icon = <MessageCircle className="w-4 h-4 fill-white text-white" />;
        }
      } else {
        variantClasses = 'text-text-muted hover:text-text hover:bg-bg-2';
      }
    }

    const combinedClasses = `${baseClasses} ${sizeClasses} ${variantClasses} ${className}`;

    // Link mode
    if (href) {
      const isExternal = href.startsWith('http') || href.startsWith('tel:') || href.startsWith('mailto:') || href.startsWith('wa.me') || href.startsWith('https://wa.me');

      if (isExternal) {
        return (
          <a
            ref={ref as React.Ref<HTMLAnchorElement>}
            href={href}
            target={target || (href.startsWith('http') ? '_blank' : undefined)}
            rel={rel || (href.startsWith('http') ? 'noopener noreferrer' : undefined)}
            className={combinedClasses}
          >
            {icon && <span className="flex-shrink-0">{icon}</span>}
            <span>{children}</span>
            {arrowElement}
          </a>
        );
      }

      return (
        <Link
          ref={ref as React.Ref<HTMLAnchorElement>}
          href={href}
          className={combinedClasses}
        >
          {icon && <span className="flex-shrink-0">{icon}</span>}
          <span>{children}</span>
          {arrowElement}
        </Link>
      );
    }

    // Button mode
    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        className={combinedClasses}
        {...buttonProps}
      >
        {icon && <span className="flex-shrink-0">{icon}</span>}
        <span>{children}</span>
        {arrowElement}
      </button>
    );
  }
);

Button.displayName = 'Button';
