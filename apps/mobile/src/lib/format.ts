import { locale, t } from './langue';

export { fcfa } from './langue';

/** « sam. 19 sept. » */
export function dateCourte(jour: string | Date): string {
  const d = typeof jour === 'string' ? new Date(`${jour.slice(0, 10)}T12:00:00`) : jour;
  return d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Horodatage de liste : « 9:12 » aujourd'hui, « Hier », sinon « 15 août ». */
export function momentRelatif(horodatage: string): string {
  const d = new Date(horodatage);
  const maintenant = new Date();
  const jour = (x: Date) => x.toDateString();
  if (jour(d) === jour(maintenant)) {
    return d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
  }
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  if (jour(d) === jour(hier)) return t('Hier');
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

/** Initiales pour les avatars : « Mame Diarra F. » → « MD ». */
export function initiales(nom: string | null | undefined): string {
  const mots = (nom ?? '').trim().split(/\s+/).filter(Boolean);
  return (mots.slice(0, 2).map((m) => m[0]).join('') || '?').toUpperCase();
}
