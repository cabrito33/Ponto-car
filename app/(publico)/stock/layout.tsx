import { isDemoCatalog, pageMetadata } from '@/lib/seo';

export const metadata = isDemoCatalog ? pageMetadata('Catálogo de demonstração', '/stock', 'Explore exemplos de viaturas. Preços e características ilustrativos, sem oferta comercial.') : pageMetadata('Catálogo', '/stock', 'Consulte as viaturas disponíveis.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
