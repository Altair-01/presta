import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { ADRESSE_SITE } from '@/lib/indexation';

// Recalculé au plus une fois par heure.
export const revalidate = 3600;

/** Plan du site : pages publiques et fiches vérifiées (ce qu'un visiteur peut voir). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${ADRESSE_SITE}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${ADRESSE_SITE}/recherche`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${ADRESSE_SITE}/categories`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${ADRESSE_SITE}/devenir-prestataire`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${ADRESSE_SITE}/aide`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${ADRESSE_SITE}/mentions-legales`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${ADRESSE_SITE}/conditions`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${ADRESSE_SITE}/confidentialite`, changeFrequency: 'yearly', priority: 0.2 },
  ];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) return pages;
  // Clé publique : les règles d'accès ne laissent voir que les fiches vérifiées et actives.
  const { data } = await createClient(url, cle, { auth: { persistSession: false } })
    .from('prestataires')
    .select('id, updated_at')
    .eq('verifie', true)
    .order('updated_at', { ascending: false })
    .limit(5000);
  return [
    ...pages,
    ...(data ?? []).map((f) => ({
      url: `${ADRESSE_SITE}/prestataires/${f.id}`,
      lastModified: f.updated_at ?? undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
  ];
}
