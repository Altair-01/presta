'use client';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { outils } from '@/lib/outils';
import { useRouter } from 'next/navigation';
import { langueDeLAdresse, versionDans } from '@/lib/seo';
import { langueTexteJuridique } from '@presta/schemas';
import { ajouterDictionnaire, libelleCatalogue, localeDe, montant, traduire, type Langue, type Variables } from '@presta/i18n/src/noyau';

const Contexte = createContext<Langue>('fr');

/**
 * `dictionnaire` : les traductions de l'interface, transmises par le serveur pour une page en
 * anglais seulement. Le navigateur ne charge ainsi jamais les 170 Ko du dictionnaire anglais pour
 * une page en français (PERF-01). Ajoutées avant le rendu des enfants, qui les lisent.
 */
export function FournisseurLangue({
  langue,
  dictionnaire,
  children,
}: {
  langue: Langue;
  dictionnaire?: Record<string, string>;
  children: ReactNode;
}) {
  if (dictionnaire) ajouterDictionnaire(langue, dictionnaire);
  return <Contexte.Provider value={langue}>{children}</Contexte.Provider>;
}

export function useLangue(): Langue {
  return useContext(Contexte);
}

/** `t()` pour un composant client. */
export function useT() {
  const langue = useLangue();
  return useCallback((texte: string, variables?: Variables) => traduire(langue, texte, variables), [langue]);
}

/** Formats de la langue courante : dates, montants, libellés du catalogue. */
export function useFormats() {
  const langue = useLangue();
  const locale = localeDe(langue);
  return {
    locale,
    fcfa: (v: number) => montant(langue, v),
    catalogue: (label: string | null | undefined) => libelleCatalogue(langue, label),
    dateCourte: (jour: string) =>
      new Date(`${jour.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}

/** Change la langue : cookie lu par le serveur, retenu pour les visites suivantes. */
export function useChangerLangue() {
  const router = useRouter();
  return (l: Langue) => {
    document.cookie = `langue=${l}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
    try {
      localStorage.setItem('presta.langue', l);
    } catch {
      // Stockage bloqué : le cookie suffit à la plateforme.
    }
    // Page publique en deux langues : l'autre version a sa propre adresse (lib/seo.ts).
    // Chargement complet : une navigation dans l'application garderait l'en-tête et le
    // pied de page (mises en page partagées) dans l'ancienne langue.
    const chemin = location.pathname;
    const adresse = new URL(location.href);
    if (langueTexteJuridique(chemin, adresse.searchParams.get('langue'))) {
      adresse.searchParams.set('langue', l);
      location.assign(adresse.pathname + adresse.search + adresse.hash);
    } else if (langueDeLAdresse(chemin)) location.assign(versionDans(l, chemin) + location.search);
    else router.refresh();
  };
}

/** Outils de langue pour un composant client (mêmes fonctions que côté serveur). */
export function useOutils() {
  const langue = useLangue();
  return useMemo(() => outils(langue), [langue]);
}
