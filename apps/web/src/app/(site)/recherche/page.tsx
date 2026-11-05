import type { Metadata } from 'next';
import Link from 'next/link';
import { termeDeRecherche } from '@presta/i18n';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';
import { famillesParMetier } from '@/components/PictoFamille';
import { ChampSuggestions } from '@/components/ChampSuggestions';
import { NON_INDEXEE } from '@/lib/seo';
import { Evenement } from '@/components/Evenement';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  // Résultats de recherche interne : chaque combinaison de filtres serait une page ; aucune n'est
  // proposée aux moteurs (les pages de service et de région le sont, lib/seo.ts).
  return { title: t('Rechercher'), robots: NON_INDEXEE };
}

type Parametres = { q?: string; zone?: string; region?: string; jour?: string; urgence?: string; budget?: string; note?: string; dispo?: string };

export default async function Recherche({ searchParams }: { searchParams: Promise<Parametres> }) {
  const p = await searchParams;
  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  // Une date passée ne veut rien dire pour une disponibilité : elle est ignorée,
  // et la page le dit (une ancienne adresse peut encore en porter une).
  const aujourdhui = new Date().toISOString().slice(0, 10); // Dakar = UTC
  const datePassee = Boolean(p.jour && /^\d{4}-\d{2}-\d{2}$/.test(p.jour) && p.jour < aujourdhui);
  const jour = datePassee ? undefined : p.jour || undefined;

  const [{ data: regions }, { data: categories }, { data, error }] = await Promise.all([
    supabase.from('regions').select('code, nom').order('sort_order'),
    supabase.from('categories').select('id, key, label, parent_id').order('sort_order'),
    supabase.rpc('rechercher_prestataires', {
      terme: p.q?.trim() ? termeDeRecherche(o.langue, p.q.trim()) : undefined,
      zone: p.zone?.trim() || undefined,
      region: p.region || undefined,
      jour,
      budget_max: p.budget ? Number(p.budget) : undefined,
      note_min: p.note ? Number(p.note) : undefined,
      urgence: p.urgence === '1' || undefined,
      // D1 (27/10/2026) : disponibilité établie seulement (libre ce jour-là, horaires publiés).
      dispo_seulement: (p.dispo === '1' && Boolean(jour)) || undefined,
      limite: 50,
    }),
  ]);
  // Un critère mal formé (date, nombre) ne trouve rien ; une vraie panne s'affiche comme telle.
  if (error && !error.code?.startsWith('22')) throw new Error('Recherche impossible');
  const resultats = (data ?? []) as FicheListee[];
  const familleDe = famillesParMetier(categories ?? []);
  // Rien d'établi ce jour-là : combien de prestataires restent « à confirmer », pour proposer de
  // les montrer (seulement quand le filtre a tout écarté).
  const filtreDispo = p.dispo === '1' && Boolean(jour);
  const aConfirmer =
    filtreDispo && !error && resultats.length === 0
      ? (
          ((
            await supabase.rpc('rechercher_prestataires', {
              terme: p.q?.trim() ? termeDeRecherche(o.langue, p.q.trim()) : undefined,
              zone: p.zone?.trim() || undefined,
              region: p.region || undefined,
              jour,
              budget_max: p.budget ? Number(p.budget) : undefined,
              note_min: p.note ? Number(p.note) : undefined,
              urgence: p.urgence === '1' || undefined,
              limite: 50,
            })
          ).data ?? []) as FicheListee[]
        ).filter((r) => r.etat_jour === 'libre').length
      : 0;
  const sansFiltreDispo = `/recherche?${new URLSearchParams(
    Object.entries(p).filter(([cle, v]) => cle !== 'dispo' && typeof v === 'string' && v) as [string, string][],
  ).toString()}`;
  // Suggestions du champ « Quoi » : familles et métiers du catalogue.
  const familles = new Map((categories ?? []).filter((c) => !c.parent_id).map((c) => [c.id, o.catalogue(c.label)]));
  const suggestions = (categories ?? []).map((c) => ({
    libelle: o.catalogue(c.label),
    famille: c.parent_id ? familles.get(c.parent_id) : undefined,
  }));
  const criteres = Boolean(p.q || p.zone || p.region || p.jour || p.urgence || p.budget || p.note || p.dispo);

  return (
    <div className="page">
      <h1>{criteres ? t('Prestataires') : t('Trouvez le bon prestataire')}</h1>
      {criteres ? (
        // Ni le texte cherché ni le lieu saisi : seulement ce qui ne dit rien de la personne.
        <Evenement nom="recherche" proprietes={{ region: p.region ?? null, date: Boolean(jour), resultats: resultats.length }} />
      ) : null}
      {datePassee ? (
        <p className="carte" role="status">
          {t('Cette date est passée : choisissez un jour à venir.')}
        </p>
      ) : null}

      <form className="barre-recherche" action="/recherche" method="get" role="search">
        <label className="segment principal">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <line x1="15.8" y1="15.8" x2="20.5" y2="20.5" />
          </svg>
          <span className="segment-texte">
            <span className="segment-titre">{t('Quoi')}</span>
            <ChampSuggestions name="q" defaultValue={p.q} placeholder={t('Métier, famille ou nom')} suggestions={suggestions} />
          </span>
        </label>
        <label className="segment">
          <span className="segment-texte">
            <span className="segment-titre">{t('Où')}</span>
            <input name="zone" defaultValue={p.zone} placeholder={t('Quartier, ville ou zone')} />
          </span>
        </label>
        <label className="segment">
          <span className="segment-texte">
            <span className="segment-titre">
              {t('Quand')} <span className="facultatif">· {t('facultatif')}</span>
            </span>
            <input type="date" name="jour" defaultValue={jour} min={aujourdhui} />
          </span>
        </label>
        <button className="bouton plein" type="submit">
          {t('Rechercher')}
        </button>
        <details>
          <summary className="lien petit">{t('Filtres')}</summary>
          <div className="ligne" style={{ marginTop: 12, alignItems: 'end' }}>
            <label className="champ">
              {t('Région')}
              <select name="region" defaultValue={p.region ?? ''}>
                <option value="">{t('Tout le Sénégal')}</option>
                {(regions ?? []).map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ">
              {t('Budget')}
              <select name="budget" defaultValue={p.budget ?? ''}>
                <option value="">{t('Sans limite')}</option>
                {[25000, 50000, 100000, 250000].map((b) => (
                  <option key={b} value={b}>
                    ≤ {o.fcfa(b)}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ">
              {t('Note minimale')}
              <select name="note" defaultValue={p.note ?? ''}>
                <option value="">{t('Toutes')}</option>
                <option value="4">{t('4 et plus')}</option>
                <option value="4.5">{t('4,5 et plus')}</option>
              </select>
            </label>
            <label className="bascule" style={{ alignItems: 'center', minHeight: 46 }}>
              <input type="checkbox" name="urgence" value="1" defaultChecked={p.urgence === '1'} />
              <span>{t('C’est urgent')}</span>
            </label>
            <label className="bascule" style={{ alignItems: 'center', minHeight: 46 }}>
              <input type="checkbox" name="dispo" value="1" defaultChecked={p.dispo === '1'} />
              <span>{t('Disponibles seulement (avec une date)')}</span>
            </label>
          </div>
        </details>
      </form>

      {error ? (
        <div className="vide">
          <h2>{t('La recherche n’a pas abouti')}</h2>
          <p>{t('Un incident de connexion. Vos critères sont conservés.')}</p>
        </div>
      ) : resultats.length === 0 && aConfirmer > 0 ? (
        <div className="vide">
          <h2>{t('Aucune disponibilité confirmée ce jour-là')}</h2>
          <p>
            {aConfirmer > 1
              ? t('{n} prestataires n’ont pas publié leurs horaires : la date est à confirmer avec eux.', { n: aConfirmer })
              : t('Un prestataire n’a pas publié ses horaires : la date est à confirmer avec lui.')}
          </p>
          <Link className="bouton vide" href={sansFiltreDispo}>
            {t('Voir aussi les dates à confirmer')}
          </Link>
        </div>
      ) : resultats.length === 0 ? (
        <div className="vide">
          <h2>{p.q ? t('Aucun « {terme} » {ou}', { terme: p.q, ou: t('au Sénégal') }) : t('Aucun résultat avec ces filtres')}</h2>
          <p>{t('Élargissez la zone, ou essayez un métier proche.')}</p>
          <Link className="bouton vide" href="/services">
            {t('Voir les catégories')}
          </Link>
        </div>
      ) : (
        <>
          <p className="secondaire">
            {resultats.length > 1 ? t('{n} vérifiés', { n: resultats.length }) : t('{n} vérifié', { n: resultats.length })}
          </p>
          <div className="grille">
            {resultats.map((r) => (
              <CarteFiche key={r.id} p={r} o={o} famille={familleDe.get(r.metier)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
