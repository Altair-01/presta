/** « samedi 14 novembre » / « Saturday 14 November » ; une autre année : « sam. 2 janv. 2027 ». */
export function dateLue(jour: string, locale: string, maintenant = new Date()): string {
  const d = new Date(`${jour}T12:00:00`);
  // Une autre année : jour et mois abrégés, pour que la date tienne sur une ligne (« mer. 29 sept. 2027 »).
  if (d.getFullYear() !== maintenant.getFullYear()) {
    return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  return d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
}
