import type { Metadata } from 'next';
import { slugifier, type Langue } from '@presta/i18n/src/noyau';
import { ADRESSE_SITE, INDEXATION_OUVERTE } from './indexation';

/**
 * Référencement (08/10/2026) : adresses par langue, métadonnées et seuils.
 *
 * Les pages publiques ont deux adresses : le français à la racine
 * (/services/photographe), l'anglais sous /en (/en/services/photographer). La
 * langue d'une de ces pages suit son adresse, jamais le cookie : Google voit
 * chaque version à sa place, et `hreflang` les relie. Les espaces privés
 * gardent une seule adresse et suivent le choix du visiteur.
 *
 * Seuils : une page de service ou de région n'est proposée aux moteurs que si
 * elle a assez de fiches réelles ; en dessous, elle existe pour les visiteurs
 * mais reste en `noindex` et hors du plan du site. Elle y entre d'elle-même
 * quand le seuil est franchi.
 */
export const SEUILS = { famille: 1, metier: 2, region: 2, metierRegion: 3 } as const;

/** Les 14 régions du Sénégal (table `regions`) : premier segment des pages locales. */
export const CODES_REGIONS = [
  'dakar', 'thies', 'saint-louis', 'diourbel', 'louga', 'fatick', 'kaolack', 'kaffrine', 'matam',
  'tambacounda', 'kedougou', 'kolda', 'sedhiou', 'ziguinchor',
] as const;

export const NOM_SITE = 'Presta Konnect';

/** Une adresse dans la langue donnée : `/services` → `/en/services` en anglais. */
export function lien(langue: Langue, chemin: string): string {
  if (langue !== 'en') return chemin;
  return chemin === '/' ? '/en' : `/en${chemin}`;
}

/** La langue imposée par l'adresse, pour une page publique qui a sa version dans l'autre langue. */
export function langueDeLAdresse(chemin: string): Langue | null {
  if (chemin === '/en' || chemin.startsWith('/en/')) return 'en';
  return aUnJumeau(chemin) ? 'fr' : null;
}

/** Vrai pour une page publique française qui a sa version anglaise sous /en. */
export function aUnJumeau(chemin: string): boolean {
  if (chemin === '/' || chemin === '/services' || chemin === '/aide') return true;
  const s = chemin.split('/').filter(Boolean);
  if (s[0] === 'services') return s.length === 2;
  if (s[0] === 'prestataires') return s.length === 2;
  return (CODES_REGIONS as readonly string[]).includes(s[0]) && s.length <= 2;
}

/** L'autre version d'une page publique (même slug ; une page de service redirige vers le sien). */
export function versionDans(langue: Langue, chemin: string): string {
  const fr = chemin === '/en' ? '/' : chemin.startsWith('/en/') ? chemin.slice(3) : chemin;
  return lien(langue, fr);
}

/** Le slug anglais d'un métier ou d'une famille, tiré de son libellé traduit. */
export function slugAnglais(libelleAnglais: string, slugFrancais: string): string {
  return slugifier(libelleAnglais) || slugFrancais;
}

type Options = {
  langue: Langue;
  /** Adresse française (sans /en). */
  fr: string;
  /** Adresse anglaise complète, si elle n'est pas simplement /en + fr. */
  en?: string;
  titre: string;
  /** Titre complet, sans le nom du site ajouté (accueil). */
  titreAbsolu?: boolean;
  description: string;
  /** Proposée aux moteurs (en plus de l'ouverture générale du référencement). */
  indexable?: boolean;
  /** Pas de version anglaise (textes juridiques…). */
  sansJumeau?: boolean;
  image?: string | null;
  type?: 'website' | 'profile';
};

/** Métadonnées complètes d'une page publique : canonique, langues, Open Graph, Twitter, robots. */
export function metadonnees(o: Options): Metadata {
  const en = o.en ?? lien('en', o.fr);
  const ici = o.langue === 'en' ? en : o.fr;
  const description = resume(o.description, 160);
  const indexable = INDEXATION_OUVERTE && o.indexable !== false;
  const titreSocial = o.titreAbsolu ? o.titre : `${o.titre} · ${NOM_SITE}`;
  return {
    title: o.titreAbsolu ? { absolute: o.titre } : o.titre,
    description,
    alternates: {
      canonical: `${ADRESSE_SITE}${ici}`,
      languages: o.sansJumeau
        ? undefined
        : { fr: `${ADRESSE_SITE}${o.fr}`, en: `${ADRESSE_SITE}${en}`, 'x-default': `${ADRESSE_SITE}${o.fr}` },
    },
    openGraph: {
      type: o.type === 'profile' ? 'profile' : 'website',
      siteName: NOM_SITE,
      locale: o.langue === 'en' ? 'en_US' : 'fr_SN',
      alternateLocale: o.sansJumeau ? undefined : o.langue === 'en' ? 'fr_SN' : 'en_US',
      url: `${ADRESSE_SITE}${ici}`,
      title: titreSocial,
      description,
      ...(o.image ? { images: [{ url: o.image }] } : {}),
    },
    twitter: { card: 'summary_large_image', title: titreSocial, description, ...(o.image ? { images: [o.image] } : {}) },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
  };
}

/** Page sans valeur de recherche (formulaires, recherche interne) : liens suivis, page non indexée. */
export const NON_INDEXEE: Metadata['robots'] = { index: false, follow: true };

/** Un texte ramené à `max` caractères, coupé sur un mot, sans retour à la ligne. */
export function resume(texte: string, max: number): string {
  const t = texte.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max - 1);
  return `${coupe.slice(0, Math.max(coupe.lastIndexOf(' '), max - 20))}…`;
}

/**
 * JSON-LD sûr à insérer dans la page : `<` échappé, pour qu'un texte saisi
 * (nom, description, avis) ne puisse jamais fermer la balise script.
 */
export function jsonLd(donnees: unknown): string {
  return JSON.stringify(donnees).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Fil d'Ariane : les étapes affichées, et leur version BreadcrumbList. */
export type Etape = { nom: string; chemin?: string };

export function filAriane(etapes: Etape[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: etapes.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: e.nom,
      ...(e.chemin ? { item: `${ADRESSE_SITE}${e.chemin}` } : {}),
    })),
  };
}

/** L'organisation et le site, communs à tout le site (accueil). */
export function organisation(langue: Langue) {
  return [
    {
      '@type': 'Organization',
      '@id': `${ADRESSE_SITE}/#organisation`,
      name: NOM_SITE,
      url: `${ADRESSE_SITE}/`,
      logo: `${ADRESSE_SITE}/favicon.svg`,
      email: 'contact@prestakonnect.com',
      areaServed: { '@type': 'Country', name: 'Sénégal' },
    },
    {
      '@type': 'WebSite',
      '@id': `${ADRESSE_SITE}/#site`,
      name: NOM_SITE,
      url: `${ADRESSE_SITE}${lien(langue, '/')}`,
      inLanguage: langue,
      publisher: { '@id': `${ADRESSE_SITE}/#organisation` },
    },
  ];
}
