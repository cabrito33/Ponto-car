import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Catálogo de demonstração', '/stock', 'Explore exemplos de viaturas. Preços e características ilustrativos, sem oferta comercial.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
