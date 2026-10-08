import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { ADRESSE_SITE } from '@/lib/indexation';
import { construire, type FichePublique, type Region, type Service } from '@/lib/seo-serveur';

// Recalculé au plus une fois par heure : une fiche publiée, un métier ou une région qui
// franchit son seuil y entre d'eux-mêmes.
export const revalidate = 3600;

type Entree = MetadataRoute.Sitemap[number];

/** Une page publique, avec sa version anglaise (hreflang). */
const page = (fr: string, en: string, extra: Partial<Entree> = {}): Entree => ({
  url: `${ADRESSE_SITE}${fr}`,
  alternates: { languages: { fr: `${ADRESSE_SITE}${fr}`, en: `${ADRESSE_SITE}${en}` } },
  ...extra,
});

/**
 * Plan du site : seulement ce qui est indexable (lib/seo.ts). Pas la recherche
 * interne, ni les formulaires, ni les espaces privés, ni les pages sous leur seuil.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixes: MetadataRoute.Sitemap = [
    page('/', '/en', { changeFrequency: 'daily', priority: 1 }),
    page('/services', '/en/services', { changeFrequency: 'weekly', priority: 0.8 }),
    page('/aide', '/en/aide', { changeFrequency: 'monthly', priority: 0.4 }),
    { url: `${ADRESSE_SITE}/devenir-prestataire`, changeFrequency: 'monthly', priority: 0.5 },
  ];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) return fixes;
  // Clé publique : les règles d'accès ne laissent voir que ce qu'un visiteur voit.
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const [cats, regs, fiches] = await Promise.all([
    supabase.from('categories').select('id, key, slug, label, parent_id').eq('actif', true).order('sort_order'),
    supabase.from('regions').select('code, nom').eq('actif', true).order('sort_order'),
    supabase.rpc('seo_fiches'),
  ]);
  if (cats.error || regs.error || fiches.error) return fixes;
  const d = construire((cats.data ?? []) as Service[], (regs.data ?? []) as Region[], (fiches.data ?? []) as FichePublique[]);

  const services = d.services
    .filter(d.indexableService)
    .map((s) => page(`/services/${s.slug}`, `/en/services/${d.slug(s, 'en')}`, { changeFrequency: 'weekly', priority: s.parent_id ? 0.7 : 0.8 }));
  const regions = d.regions
    .filter((r) => d.indexableRegion(r.code))
    .map((r) => page(`/${r.code}`, `/en/${r.code}`, { changeFrequency: 'weekly', priority: 0.7 }));
  const croisements = d.regions.flatMap((r) =>
    d.services
      .filter((s) => d.indexableServiceRegion(s, r.code))
      .map((s) => page(`/${r.code}/${s.slug}`, `/en/${r.code}/${d.slug(s, 'en')}`, { changeFrequency: 'weekly', priority: 0.6 })),
  );
  const prestataires = d.fiches.map((f) =>
    page(`/prestataires/${f.slug}`, `/en/prestataires/${f.slug}`, {
      lastModified: f.maj ?? undefined,
      changeFrequency: 'weekly',
      priority: 0.6,
    }),
  );
  return [...fixes, ...services, ...regions, ...croisements, ...prestataires];
}
