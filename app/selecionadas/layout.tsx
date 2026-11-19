import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Favoritos e comparação', '/selecionadas', 'Compare exemplos do catálogo de demonstração. Seleção temporária no navegador.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
