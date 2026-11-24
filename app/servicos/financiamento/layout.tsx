import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata('Simulador indicativo', '/servicos/financiamento', 'Cálculo matemático de capital e juros com taxa hipotética; sem TAEG, MTIC ou proposta de crédito.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
