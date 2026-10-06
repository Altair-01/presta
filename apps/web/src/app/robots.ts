import type { MetadataRoute } from 'next';
import { ADRESSE_SITE, CHEMINS_PRIVES, INDEXATION_OUVERTE } from '@/lib/indexation';
import { JETONS_IA } from '@/lib/robots';

export default function robots(): MetadataRoute.Robots {
  // Robots d'IA : jamais, même une fois le référencement ouvert (le site les
  // refuse aussi à l'entrée, lib/robots.ts).
  const ia = { userAgent: JETONS_IA, disallow: '/' };
  if (!INDEXATION_OUVERTE) return { rules: [{ userAgent: '*', disallow: '/' }, ia] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: CHEMINS_PRIVES }, ia],
    sitemap: `${ADRESSE_SITE}/sitemap.xml`,
  };
}
