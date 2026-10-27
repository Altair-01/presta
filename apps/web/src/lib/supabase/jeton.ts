/**
 * Heure de l'authentification, tirée du claim `amr` du jeton d'accès : signée par Supabase Auth,
 * gardée d'un renouvellement à l'autre. Elle fait foi pour la durée maximale (revue du 27/10/2026,
 * PK-02) — le cookie `presta-ouverture`, effacé ou réécrit, ne la remet plus à zéro.
 */
export function heureAuthentification(jeton: string | undefined): number | null {
  try {
    const charge = jeton!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { amr } = JSON.parse(atob(charge.padEnd(Math.ceil(charge.length / 4) * 4, '='))) as {
      amr?: { timestamp?: unknown }[];
    };
    const heures = (amr ?? []).map((a) => a.timestamp).filter((t): t is number => typeof t === 'number' && t > 0);
    return heures.length ? Math.min(...heures) : null;
  } catch {
    return null;
  }
}
