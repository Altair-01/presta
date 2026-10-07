import Link from 'next/link';
import type { JourCalendrier } from '@presta/types';
import type { Outils } from '@/lib/outils';

/**
 * Les deux prochaines semaines d'un prestataire, jour par jour : libre,
 * complet ou fermé — en mot autant qu'en couleur. Un jour libre ouvre la
 * demande sur cette date.
 */
export function ProchainesDates({ jours, lien, o }: { jours: JourCalendrier[]; lien?: (jour: string) => string; o: Outils }) {
  const { t } = o;
  if (!jours.length) return null;
  const libelles: Record<JourCalendrier['etat'], string> = { libre: t('Libre'), pris: t('Complet'), ferme: t('Fermé'), passe: t('Passé') };
  const libres = jours.filter((j) => j.etat === 'libre').length;
  return (
    <section className="pile">
      <h2>{t('Prochaines dates')}</h2>
      <p className="secondaire">
        {libres > 1
          ? t('{n} jours libres sur les deux prochaines semaines.', { n: libres })
          : libres === 1
            ? t('Un jour libre sur les deux prochaines semaines.')
          : t('Aucun jour libre sur les deux prochaines semaines : écrivez au prestataire.')}
        {libres && lien ? ` ${t('Choisissez un jour libre pour faire votre demande à cette date.')}` : ''}
      </p>
      <div className="prochaines-dates">
        {jours.map((j) => {
          const d = new Date(`${j.jour}T00:00:00`);
          const contenu = (
            <>
              <span className="petit">{d.toLocaleDateString(o.locale, { weekday: 'short' })}</span>
              <strong className="chiffres">{d.getDate()}</strong>
              <span className="petit">{libelles[j.etat]}</span>
            </>
          );
          const nom = `${d.toLocaleDateString(o.locale, { weekday: 'long', day: 'numeric', month: 'long' })}, ${libelles[j.etat]}`;
          return j.etat === 'libre' && lien ? (
            <Link key={j.jour} href={lien(j.jour)} className={`jour-dispo ${j.etat}`} aria-label={nom}>
              {contenu}
            </Link>
          ) : (
            <span key={j.jour} className={`jour-dispo ${j.etat}`} aria-label={nom}>
              {contenu}
            </span>
          );
        })}
      </div>
    </section>
  );
}
