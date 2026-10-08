import { cache } from 'react';
import { libelleCatalogue, type Langue } from '@presta/i18n';
import { supabaseServeur } from './supabase/serveur';
import { SEUILS, slugAnglais } from './seo';

export type Service = { id: string; key: string; slug: string; label: string; parent_id: string | null };
export type Region = { code: string; nom: string };
export type FichePublique = { slug: string; metier: string; famille: string | null; region: string | null; maj: string | null };

/**
 * Ce que les pages publiques et le plan du site doivent savoir, lu une fois par
 * requête : catalogue actif, régions actives, fiches publiques (mêmes critères
 * que la recherche), et les comptes qui décident de l'indexation.
 */
export const donneesSeo = cache(async () => {
  const supabase = await supabaseServeur();
  const [cats, regs, fiches] = await Promise.all([
    supabase.from('categories').select('id, key, slug, label, parent_id').eq('actif', true).order('sort_order'),
    supabase.from('regions').select('code, nom').eq('actif', true).order('sort_order'),
    supabase.rpc('seo_fiches'),
  ]);
  if (cats.error || regs.error || fiches.error) throw new Error('Données du référencement impossibles à charger');
  return construire((cats.data ?? []) as Service[], (regs.data ?? []) as Region[], (fiches.data ?? []) as FichePublique[]);
});

export function construire(services: Service[], regions: Region[], fiches: FichePublique[]) {
  const familles = services.filter((s) => !s.parent_id);
  const metiers = services.filter((s) => s.parent_id);
  const compte = (filtre: (f: FichePublique) => boolean) => fiches.filter(filtre).length;
  const deService = (s: Service) => (f: FichePublique) => f.metier === s.id || f.famille === s.id;

  const nbService = (s: Service) => compte(deService(s));
  const nbRegion = (code: string) => compte((f) => f.region === code);
  const nbServiceRegion = (s: Service, code: string) => compte((f) => deService(s)(f) && f.region === code);

  return {
    services,
    familles,
    metiers,
    regions,
    fiches,
    nbService,
    nbRegion,
    nbServiceRegion,
    /** Métiers d'une famille. */
    metiersDe: (famille: Service) => metiers.filter((m) => m.parent_id === famille.id),
    familleDe: (s: Service) => (s.parent_id ? familles.find((f) => f.id === s.parent_id) ?? null : null),
    region: (code: string) => regions.find((r) => r.code === code) ?? null,
    /** Le slug d'un service dans une langue. */
    slug: (s: Service, langue: Langue) => (langue === 'en' ? slugAnglais(libelleCatalogue('en', s.label), s.slug) : s.slug),
    /** Un service par son slug, français ou anglais. */
    trouver: (slug: string) =>
      services.find((s) => s.slug === slug) ??
      services.find((s) => slugAnglais(libelleCatalogue('en', s.label), s.slug) === slug) ??
      null,
    indexableService: (s: Service) => nbService(s) >= (s.parent_id ? SEUILS.metier : SEUILS.famille),
    indexableRegion: (code: string) => nbRegion(code) >= SEUILS.region,
    indexableServiceRegion: (s: Service, code: string) => nbServiceRegion(s, code) >= SEUILS.metierRegion,
  };
}

export type DonneesSeo = ReturnType<typeof construire>;
