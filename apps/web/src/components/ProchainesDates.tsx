import Link from 'next/link';
import { etatAffiche, jourChoisissable, type EtatAffiche } from '@presta/schemas';
import type { JourCalendrier } from '@presta/types';
import type { Outils } from '@/lib/outils';

/**
 * Les deux prochaines semaines d'un prestataire, jour par jour : libre,
 * à confirmer, complet ou fermé — en mot autant qu'en couleur. « À confirmer » :
 * libre, mais sans horaires publiés ce jour-là (27/10/2026). Un jour libre ou à
 * confirmer ouvre la demande sur cette date.
 */
export function ProchainesDates({ jours, lien, o }: { jours: JourCalendrier[]; lien?: (jour: string) => string; o: Outils }) {
  const { t } = o;
  if (!jours.length) return null;
  const libelles: Record<EtatAffiche, string> = {
    libre: t('Libre'),
    a_confirmer: t('À confirmer'),
    pris: t('Complet'),
    ferme: t('Fermé'),
    passe: t('Passé'),
  };
  const etats = jours.map((j) => etatAffiche(j) ?? 'passe');
  const libres = etats.filter((e) => e === 'libre').length;
  const aConfirmer = etats.filter((e) => e === 'a_confirmer').length;
  return (
    <section className="pile">
      <h2>{t('Prochaines dates')}</h2>
      <p className="secondaire">
        {libres > 1
          ? t('{n} jours libres sur les deux prochaines semaines.', { n: libres })
          : libres === 1
            ? t('Un jour libre sur les deux prochaines semaines.')
            : aConfirmer
              ? t('Ce prestataire n’a pas encore publié ses horaires : chaque date est à confirmer avec lui.')
              : t('Aucun jour libre sur les deux prochaines semaines : écrivez au prestataire.')}
        {(libres || aConfirmer) && lien ? ` ${t('Choisissez un jour pour faire votre demande à cette date.')}` : ''}
      </p>
      <div className="prochaines-dates">
        {jours.map((j, i) => {
          const etat = etats[i];
          const d = new Date(`${j.jour}T00:00:00`);
          const contenu = (
            <>
              <span className="petit">{d.toLocaleDateString(o.locale, { weekday: 'short' })}</span>
              <strong className="chiffres">{d.getDate()}</strong>
              <span className="petit">{libelles[etat]}</span>
            </>
          );
          const nom = `${d.toLocaleDateString(o.locale, { weekday: 'long', day: 'numeric', month: 'long' })}, ${libelles[etat]}`;
          return jourChoisissable(etat) && lien ? (
            <Link key={j.jour} href={lien(j.jour)} className={`jour-dispo ${etat}`} aria-label={nom}>
              {contenu}
            </Link>
          ) : (
            <span key={j.jour} className={`jour-dispo ${etat}`} aria-label={nom}>
              {contenu}
            </span>
          );
        })}
      </div>
    </section>
  );
}
