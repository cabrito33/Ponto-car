import './globals.css';
import type { Metadata } from 'next';
import { siteUrl, canIndexSite, isDemoCatalog, pageMetadata } from '@/lib/seo';
import { CarSelectionProvider } from '@/components/cars/CarSelection';
import { DemoNotice } from '@/components/common/DemoNotice';
import { Outfit, Inter } from 'next/font/google';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { DevPlaceholderNotice } from '@/components/common/DevPlaceholderNotice';
import { MobileActionBar } from '@/components/common/MobileActionBar';
import { siteConfig } from '@/config/site-config';

const outfit = Outfit({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-outfit',
  weight: ['500', '600', '700', '800', '900'],
});

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  ...pageMetadata('Comércio Automóvel em Amadora', '/', isDemoCatalog ? 'Protótipo Ponto Car. Viaturas e preços de demonstração, sem inventário real.' : 'Catálogo Ponto Car em Amadora.'),
  metadataBase: siteUrl,
  title: {
    default: `${siteConfig.name} | Viaturas em Amadora`,
    template: `%s | ${siteConfig.name}`,
  },
  description: isDemoCatalog ? 'Protótipo Ponto Car em Amadora. Catálogo ilustrativo, sem inventário real.' : 'Catálogo Ponto Car em Amadora.',
  robots: { index: canIndexSite, follow: canIndexSite },
  icons: {
    icon: '/logo-dark.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-PT" className={`${outfit.variable} ${inter.variable}`}>
      <body className="min-h-screen flex flex-col font-sans bg-bg-0 text-text selection:bg-brand selection:text-white pb-14 sm:pb-0 antialiased">
        <CarSelectionProvider>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 z-[100] bg-bg-2 p-3">Saltar para o conteúdo</a>
        <Header />
        <main id="conteudo" className="flex-1">{children}{isDemoCatalog && <DemoNotice />}</main>
        <Footer />
        <DevPlaceholderNotice />
        <MobileActionBar />
        </CarSelectionProvider>
      </body>
    </html>
  );
}
