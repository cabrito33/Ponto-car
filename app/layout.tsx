import './globals.css';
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

export const metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: {
    default: `${siteConfig.name} | Viaturas em Amadora`,
    template: `%s | ${siteConfig.name}`,
  },
  description: 'Stand de viaturas novas e usadas em Amadora. Garantia até 36 meses, financiamento até 120 meses e retoma na hora.',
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
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <DevPlaceholderNotice />
        <MobileActionBar />
      </body>
    </html>
  );
}
