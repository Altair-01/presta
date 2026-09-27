import type { MetadataRoute } from 'next';
import { ADRESSE_SITE, CHEMINS_PRIVES, INDEXATION_OUVERTE } from '@/lib/indexation';

export default function robots(): MetadataRoute.Robots {
  if (!INDEXATION_OUVERTE) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: CHEMINS_PRIVES },
    sitemap: `${ADRESSE_SITE}/sitemap.xml`,
  };
}
