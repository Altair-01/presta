'use client';
import { useEffect, useMemo, useState } from 'react';
import { etatAffiche, jourChoisissable, joursDeLivraison } from '@presta/schemas';
import type { JourCalendrier } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { iso } from '@/lib/calendrier';
import { useOutils } from './Langue';

/**
 * Mois du prestataire : jours libres, complets, fermés. `toutSelectionnable`
 * ignore son planning (le prestataire qui règle ses exceptions). `livraison` : une
 * date de livraison n'occupe pas de créneau, un jour complet se choisit, un jour
 * fermé non (07/11/2026, le serveur le refuse aussi).
 */
export function Calendrier({
  prestataireId,
  debut,
  fin,
  onChoisir,
  onJours,
  toutSelectionnable = false,
  livraison = false,
  recharge = 0,
  depart,
}: {
  prestataireId: string;
  /** Mois affiché d'abord : celui de ce jour (« aaaa-mm-jj »), sinon le mois en cours. */
  depart?: string;
  debut: string | null;
  fin?: string | null;
  onChoisir: (jour: string) => void;
  onJours?: (jours: Record<string, JourCalendrier>) => void;
  toutSelectionnable?: boolean;
  livraison?: boolean;
  recharge?: number;
}) {
  const o = useOutils();
  const maintenant = new Date();
  const [mois, setMois] = useState(() => {
    const d = depart ? new Date(`${depart}T00:00:00`) : maintenant;
    return { a: d.getFullYear(), m: d.getMonth() };
  });
  // Les jours sont rangés avec le mois qu'ils décrivent : ceux d'un autre mois
  // ne s'affichent jamais sur celui-ci, même un instant.
  const cle = `${prestataireId}/${mois.a}-${mois.m}`;
  const [charge, setCharge] = useState<{ cle: string; jours: Record<string, JourCalendrier> } | null>(null);
  const bruts = charge?.cle === cle ? charge.jours : null;
  // Une livraison voit un jour « complet » comme libre (règle partagée avec l'appli).
  const jours = useMemo(() => (bruts && livraison ? joursDeLivraison(bruts) : bruts), [bruts, livraison]);
  const aujourdhui = iso(maintenant);

  useEffect(() => {
    // En changeant vite de mois, la réponse du mois quitté peut arriver la
    // dernière : elle est ignorée.
    let actif = true;
    const du = iso(new Date(mois.a, mois.m, 1));
    const au = iso(new Date(mois.a, mois.m + 1, 0));
    supabaseNavigateur()
      .rpc('calendrier_prestataire', { presta: prestataireId, du, au })
      .then(({ data }) => {
        if (!actif) return;
        const parJour: Record<string, JourCalendrier> = {};
        for (const j of (data ?? []) as JourCalendrier[]) parJour[j.jour] = j;
        setCharge({ cle, jours: parJour });
        onJours?.(parJour);
      });
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prestataireId, mois, recharge]);

  const entetes = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        new Date(2024, 0, 1 + i).toLocaleDateString(o.locale, { weekday: 'narrow' }).toUpperCase(),
      ),
    [o.locale],
  );
  const premier = new Date(mois.a, mois.m, 1);
  const decalage = (premier.getDay() + 6) % 7;
  const nbJours = new Date(mois.a, mois.m + 1, 0).getDate();
  const titre = premier.toLocaleDateString(o.locale, { month: 'long', year: 'numeric' });
  const moisPasse = mois.a < maintenant.getFullYear() || (mois.a === maintenant.getFullYear() && mois.m <= maintenant.getMonth());

  return (
    <div className="calendrier">
      <div className="ligne entre">
        <button
          type="button"
          className="bouton discret"
          disabled={moisPasse}
          onClick={() => setMois(({ a, m }) => (m === 0 ? { a: a - 1, m: 11 } : { a, m: m - 1 }))}
          aria-label={o.t('Mois précédent')}
        >
          ‹
        </button>
        <strong style={{ textTransform: 'capitalize' }}>{titre}</strong>
        <button
          type="button"
          className="bouton discret"
          onClick={() => setMois(({ a, m }) => (m === 11 ? { a: a + 1, m: 0 } : { a, m: m + 1 }))}
          aria-label={o.t('Mois suivant')}
        >
          ›
        </button>
      </div>
      <div className="jours" aria-busy={jours === null}>
        {entetes.map((e, i) => (
          <span key={i} className="entete-jour">
            {e}
          </span>
        ))}
        {Array.from({ length: decalage }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: nbJours }, (_, i) => {
          const jour = iso(new Date(mois.a, mois.m, i + 1));
          // « À confirmer » : libre, mais sans horaires publiés ce jour-là (27/10/2026) ; il se choisit.
          const etat = toutSelectionnable
            ? jour >= aujourdhui
              ? 'libre'
              : 'passe'
            : (jours?.[jour] ? etatAffiche(jours[jour]) : null) ?? 'passe';
          const choisi = jour === debut || jour === fin || (debut && fin && jour > debut && jour < fin);
          const libelle = {
            libre: o.t('libre'),
            a_confirmer: o.t('à confirmer'),
            pris: o.t('déjà réservé'),
            ferme: o.t('fermé'),
            passe: o.t('passé'),
          }[etat];
          return (
            <button
              key={jour}
              type="button"
              className={`${etat === 'a_confirmer' ? 'libre a_confirmer' : etat}${choisi ? ' choisi' : ''}`}
              disabled={!jourChoisissable(etat)}
              aria-pressed={Boolean(choisi)}
              aria-label={`${o.dateCourte(jour)}, ${libelle}`}
              onClick={() => onChoisir(jour)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {!toutSelectionnable ? (
        <p className="tertiaire legende">
          <span className="libre">{o.t('libre')}</span>
          {jours && Object.values(jours).some((j) => etatAffiche(j) === 'a_confirmer') ? (
            <span className="libre a_confirmer">{o.t('à confirmer')}</span>
          ) : null}
          {!livraison ? <span className="pris">{o.t('déjà réservé')}</span> : null}
          <span className="ferme">{o.t('fermé')}</span>
        </p>
      ) : null}
    </div>
  );
}
