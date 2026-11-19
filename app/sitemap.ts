import type { MetadataRoute } from 'next';
import { canIndexSite, siteUrl } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  if (!canIndexSite) return [];
  // Add validated stock URLs only after replacing the demonstration adapter.
  return ['/', '/contactos', '/sobre-nos', '/servicos', '/servicos/financiamento', '/servicos/compramos-o-seu-carro', '/servicos/viatura-sob-encomenda'].map(path => ({ url: new URL(path, siteUrl).href }));
}
