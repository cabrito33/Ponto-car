import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Favoritos e comparação', '/selecionadas', 'Compare as viaturas selecionadas. Seleção temporária no navegador.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
