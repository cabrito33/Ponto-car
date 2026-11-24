import type { MetadataRoute } from 'next';
import { canIndexSite, siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    // Permit crawling to read the noindex meta; disallow alone cannot remove indexed URLs.
    rules: { userAgent: '*', allow: '/' },
    ...(canIndexSite ? { sitemap: new URL('/sitemap.xml', siteUrl).href } : {}),
  };
}
