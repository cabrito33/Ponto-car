import type { Metadata } from 'next';

type UrlEnvironment = { NEXT_PUBLIC_SITE_URL?: string; VERCEL_URL?: string; VERCEL_PROJECT_PRODUCTION_URL?: string };

export function resolveSiteUrl(env: UrlEnvironment): URL {
  const configured = env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelHost = env.VERCEL_URL || env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = new URL(configured || (vercelHost ? `https://${vercelHost}` : 'http://localhost:3000'));
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('NEXT_PUBLIC_SITE_URL deve ser uma origem HTTP(S), sem caminho, credenciais ou parâmetros.');
  }
  return url;
}

export const siteUrl = resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL, VERCEL_URL: process.env.VERCEL_URL, VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL });
// Indexing requires an explicit release decision in both modes.
export const isDemoCatalog = (process.env.CATALOG_MODE ?? 'demo') === 'demo';
export const canIndexSite = false;

export function pageMetadata(title: string, path: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: canIndexSite, follow: canIndexSite },
    openGraph: {
      type: 'website', locale: 'pt_PT', siteName: 'Ponto Car',
      title: `${title} | Ponto Car`, description, url: path,
      images: [{ url: '/opengraph.png', width: 1200, height: 630, alt: isDemoCatalog ? 'Ponto Car — protótipo de demonstração' : 'Ponto Car' }],
    },
    twitter: { card: 'summary_large_image', title: `${title} | Ponto Car`, description, images: ['/opengraph.png'] },
  };
}
