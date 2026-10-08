import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import s from './accueil.module.css';
import { ChampSuggestions } from '@/components/ChampSuggestions';
import { Carrousel, CaseCarrousel } from '@/components/Carrousel';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await outilsServeur();
  return {
    title: { absolute: 'Presta Konnect' },
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
  };
}

type Ligne = { id: string; key: string; label: string; parent_id: string | null; prestataires: { count: number }[] | null };

const trace = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Un pictogramme par famille (clé du catalogue) ; un signe neutre sinon. */
const PICTOS: Record<string, ReactNode> = {
  evenementiel: <><path d="M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z" /><path d="M6 20.5h12" /></>,
  image: <><path d="M4 8.5h3.2l1.4-2h6.8l1.4 2H20a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></>,
  beaute: <><circle cx="6.5" cy="17.5" r="2.6" /><circle cx="17.5" cy="17.5" r="2.6" /><path d="M8.6 16 18 4M15.4 16 6 4" /></>,
  maison: <><path d="M15.5 3.5a5 5 0 0 0-4.6 7l-7 7a2 2 0 0 0 2.8 2.8l7-7a5 5 0 1 0 1.8-9.8Z" /><path d="M6.5 17.5h.01" /></>,
  mode: <><path d="M8 3.5 12 7l4-3.5 4 2.5-3 4v10H7V10L4 6z" /><path d="M9.5 3.5a2.5 2.5 0 0 0 5 0" /></>,
  auto: <><path d="M3 13.5h18M5.5 13.5 7 8.2A2 2 0 0 1 8.9 6.7h6.2A2 2 0 0 1 17 8.2l1.5 5.3" /><path d="M4 13.5v3.8h3v-1.5h10v1.5h3v-3.8" /><path d="M6.5 16h.01M17.5 16h.01" /></>,
  domicile: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.8V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.8" /><path d="M12 19v-4.5a1.8 1.8 0 1 1 3.6 0V19" /></>,
  pro: <><path d="M12 6.5S9.8 4.5 6 4.5H3.5v13H6c3.8 0 6 2 6 2s2.2-2 6-2h2.5v-13H18c-3.8 0-6 2-6 2Z" /><path d="M12 6.5v13" /></>,
};
const PICTO_NEUTRE = <><circle cx="12" cy="12" r="7.5" /><path d="M12 8.5v7M8.5 12h7" /></>;

/**
 * Accueil de la plateforme, réduit à l'essentiel (retour du 07/10/2026) : la
 * recherche, puis les familles de métiers. Familles, métiers et délai de
 * réponse viennent de la base (ce que l'équipe a activé et réglé), jamais d'un
 * texte figé. L'aide, le fonctionnement et l'espace prestataire restent dans
 * l'en-tête et le pied de page.
 */
export default async function Accueil() {
  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const [{ data: lignes }, { data: delai }, { data: tete }] = await Promise.all([
    supabase.from('categories').select('id, key, label, parent_id, prestataires(count)').order('sort_order'),
    supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 }),
    // Prestataires vérifiés, disponibles d'abord puis les mieux notés (même ordre que la recherche).
    supabase.rpc('rechercher_prestataires', { limite: 10 }),
  ]);
  const vedettes = (tete ?? []) as FicheListee[];
  const toutes = (lignes ?? []) as Ligne[];
  const familles = toutes.filter((l) => l.parent_id === null);
  const metiers = toutes.filter((l) => l.parent_id !== null);
  const heures = typeof delai === 'number' ? delai : 48;
  const nombre = (l: Ligne) => l.prestataires?.[0]?.count ?? 0;
  // Les métiers qui ont le plus de prestataires vérifiés ; au tout début, les premiers du catalogue.
  const populaires = [...metiers].sort((a, b) => nombre(b) - nombre(a)).slice(0, 6);
  // Suggestions du champ « Quoi » : familles et métiers du catalogue, dans la langue de la page.
  const nomFamille = new Map(familles.map((f) => [f.id, o.catalogue(f.label)]));
  const suggestions = [
    ...familles.map((f) => ({ libelle: o.catalogue(f.label) })),
    ...metiers.map((m) => ({ libelle: o.catalogue(m.label), famille: nomFamille.get(m.parent_id ?? '') })),
  ];
  const apercu = (famille: string) => {
    const liste = metiers.filter((m) => m.parent_id === famille).map((m) => o.catalogue(m.label));
    return liste.slice(0, 3).join(', ') + (liste.length > 3 ? '…' : '');
  };

  return (
    <div className={s.accueil}>
      <section className={s.ouverture}>
        <div className={s.dedans}>
          <p className={s.oeil}>{t('Partout au Sénégal')}</p>
          <h1 className={s.titre}>
            {t('Le bon prestataire,')} <em>{t('vérifié avant')}</em> {t('d’arriver chez vous.')}
          </h1>
          <p className={s.chapeau}>{t('Des professionnels vérifiés par l’équipe, qui répondent sous {heures} heures.', { heures })}</p>

          <form className={`barre-recherche ${s.recherche}`} action="/recherche" method="get" role="search" aria-label={t('Rechercher un prestataire')}>
            <label className="segment principal">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <line x1="15.8" y1="15.8" x2="20.5" y2="20.5" />
              </svg>
              <span className="segment-texte">
                <span className="segment-titre">{t('Quoi')}</span>
                <ChampSuggestions name="q" placeholder={t('Métier, famille ou nom')} suggestions={suggestions} />
              </span>
            </label>
            <label className="segment">
              <span className="segment-texte">
                <span className="segment-titre">{t('Où')}</span>
                <input name="zone" placeholder={t('Quartier, ville ou zone')} autoComplete="off" enterKeyHint="search" />
              </span>
            </label>
            <label className="segment">
              <span className="segment-texte">
                <span className="segment-titre">
                  {t('Quand')} <span className="facultatif">· {t('facultatif')}</span>
                </span>
                <input type="date" name="jour" min={new Date().toISOString().slice(0, 10)} />
              </span>
            </label>
            <button className="bouton plein" type="submit">
              {t('Rechercher')}
            </button>
          </form>

          {populaires.length ? (
            <div className={s.populaires}>
              <span>{t('Souvent demandés :')}</span>
              {populaires.map((m) => (
                <Link key={m.id} className="puce" href={`/recherche?q=${encodeURIComponent(o.catalogue(m.label))}`}>
                  {o.catalogue(m.label)}
                </Link>
              ))}
            </div>
          ) : null}

          <p className={s.prestataireLien}>
            {t('Vous êtes prestataire ?')} <Link href="/devenir-prestataire">{t('Créez votre fiche')}</Link>
          </p>
        </div>
      </section>

      {vedettes.length ? (
        <section className={s.bloc}>
          <div className={s.dedans}>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className={s.titreBloc}>
                {t('Prestataires populaires')}
              </h2>
              <Link href="/recherche" className="font-semibold text-[var(--lien)] underline-offset-4 hover:underline">
                {t('Tout voir')}
              </Link>
            </div>
            <Carrousel libelle={t('Prestataires populaires')}>
              {vedettes.map((p) => (
                <CaseCarrousel key={p.id}>
                  <CarteFiche p={p} o={o} />
                </CaseCarrousel>
              ))}
            </Carrousel>
          </div>
        </section>
      ) : null}

      <section className={s.bloc} id="metiers">
        <div className={s.dedans}>
          <h2 className={s.titreBloc}>{t('Parcourir par métier')}</h2>
          <div className={s.familles}>
            {familles.map((f) => (
              <Link key={f.id} className={s.famille} href={`/categories#${f.key}`}>
                <span className={s.pastille} aria-hidden="true">
                  <svg viewBox="0 0 24 24" {...trace}>
                    {PICTOS[f.key] ?? PICTO_NEUTRE}
                  </svg>
                </span>
                <strong>{o.catalogue(f.label)}</strong>
                <span className={s.metiers}>{apercu(f.id)}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
