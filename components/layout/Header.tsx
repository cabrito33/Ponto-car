'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Phone, MessageCircle, Menu, X } from 'lucide-react';
import { SelectionLink } from '@/components/cars/CarSelection';
import { siteConfig } from '@/config/site-config';

export const Header = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => { setMobileMenuOpen(false); }, [pathname]);
  useEffect(() => {
    const closeOnEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileMenuOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, []);

  const navLinks = [
    { href: '/', label: 'Início' },
    { href: '/stock', label: 'Stock' },
    { href: '/servicos', label: 'Serviços' },
    { href: '/sobre-nos', label: 'Sobre Nós' },
    { href: '/contactos', label: 'Contactos' },
  ];

  const hasCover = pathname === '/' || pathname === '/stock' || pathname.startsWith('/servicos');
  const showSolidHeader = scrolled || !hasCover;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        showSolidHeader
          ? 'bg-bg-0/95 backdrop-blur-md py-3 shadow-card'
          : 'bg-transparent py-4'
      }`}
    >
      {/* Hairline vermelha em gradiente na base quando solid */}
      {showSolidHeader && <div className="absolute bottom-0 inset-x-0 red-divider-subtle"></div>}

      <div className="container mx-auto px-6 sm:px-8 max-w-[1320px] flex items-center justify-between">
        {/* Logo Oficial Ponto Car (versão para fundo escuro, altura ~44px) */}
        <Link href="/" className="flex items-center gap-3 group focus:outline-none">
          <div className="relative h-11 w-48 sm:w-56">
            <Image
              src="/logo-dark.svg"
              alt="Ponto Car - Comércio Automóvel"
              fill
              priority
              className="object-contain object-left transition-transform duration-200 group-hover:scale-[1.03]"
            />
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex items-center gap-5 xl:gap-7 text-xs font-bold tracking-wider uppercase text-text flex-shrink-0">
          {navLinks.map((link) => {
            const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                className={`transition-colors flex items-center gap-1.5 ${
                  isActive ? 'text-white font-black' : 'text-text hover:text-brand-hot'
                }`}
              >
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand animate-pulse"></span>}
                {link.label}
              </Link>
            );
          })}
          <Link href="/selecionadas" className="hover:text-brand-hot">Seleção</Link>
        </nav>

        {/* CTAs */}
        <div className="hidden sm:flex items-center gap-3 flex-shrink-0">
          <a
            href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
            className="text-xs font-bold text-text hover:text-white transition-all flex items-center gap-2 py-2 px-3.5 rounded-full bg-bg-2 hover:bg-bg-3 border border-line hover:border-brand/40 shadow-sm whitespace-nowrap flex-shrink-0"
          >
            <Phone className="w-3.5 h-3.5 text-brand flex-shrink-0" />
            <span className="whitespace-nowrap">{siteConfig.contact.phone}</span>
          </a>

          <a
            href={siteConfig.whatsapp.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-whatsapp hover:brightness-105 text-white text-xs font-bold px-4 py-2 rounded-full transition-all flex items-center gap-2 shadow-sm hover:scale-105 whitespace-nowrap flex-shrink-0"
          >
            <MessageCircle className="w-4 h-4 fill-white flex-shrink-0" />
            <span>WhatsApp</span>
          </a>
        </div>

        {/* Mobile menu toggle */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="xl:hidden p-2 text-text hover:text-brand focus:outline-none"
          aria-label="Alternar menu móvel"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation"
        >
          {mobileMenuOpen ? <X className="w-6 h-6 text-text" /> : <Menu className="w-6 h-6 text-text" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav id="mobile-navigation" aria-label="Navegação móvel" className="xl:hidden bg-bg-1 border-t border-line px-6 pt-4 pb-8 space-y-4 shadow-card">
          {navLinks.map((link) => {
            const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`block py-2 text-sm font-bold flex items-center gap-2 ${
                  isActive ? 'text-brand' : 'text-text hover:text-brand'
                }`}
              >
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>}
                {link.label}
              </Link>
            );
          })}

          <div className="pt-4 border-t border-line flex flex-col gap-3">
            <a
              href={`tel:${siteConfig.contact.phone.replace(/\s+/g, '')}`}
              className="py-3 px-4 text-center text-xs font-bold text-text bg-bg-2 rounded-xl border border-line flex items-center justify-center gap-2"
            >
              <Phone className="w-3.5 h-3.5 text-brand" />
              <span>{siteConfig.contact.phone}</span>
            </a>
            <a
              href={siteConfig.whatsapp.url}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-4 text-center text-xs font-bold text-white bg-whatsapp rounded-xl flex items-center justify-center gap-2 shadow-sm"
            >
              <MessageCircle className="w-4 h-4 fill-white" />
              <span>Falar no WhatsApp</span>
            </a>
          </div>
          <SelectionLink />
        </nav>
      )}
    </header>
  );
};
