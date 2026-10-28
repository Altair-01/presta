// « Réserver à nouveau » (lot P1-4, 28/10/2026) : ce qu'une ancienne réservation peut préremplir
// dans une nouvelle demande. Rien n'est recopié qui n'existe plus : seules les questions encore
// posées par la prestation et les options encore actives (quantité ramenée au maximum actuel). Ni la
// date, ni le prix : ils sont toujours ceux du jour (calendrier et règle de prix actuels). La quantité
// générale n'est reprise que si la règle de prix actuelle la demande encore, et dans les bornes du
// serveur ; sinon le champ reste vide et se redemande (revue du 28/10/2026, PK-21).

type AncienneReservation = {
  prestation_id: string | null;
  reponses: unknown;
  options_choisies: unknown;
  quantite: number | null;
};

type PrestationActuelle = {
  id: string;
  champs: unknown;
  regle_prix?: string;
  forme?: string;
  prestation_options: { id: string; actif: boolean; quantite_max: number }[];
};

export type Reprise = { reponses: Record<string, string>; options: Record<string, number>; quantite: string };

export function reprise(ancienne: AncienneReservation, p: PrestationActuelle): Reprise | null {
  if (ancienne.prestation_id !== p.id) return null;
  const questions = new Set(
    (Array.isArray(p.champs) ? p.champs : [])
      // Lieu (D4) : l'adresse ne se recopie pas, elle se redemande.
      .filter((c): c is { cle: string; type?: string } => typeof c === 'object' && c !== null && 'cle' in c && (c as { type?: string }).type !== 'lieu')
      .map((c) => c.cle),
  );
  const anciennes = (ancienne.reponses && typeof ancienne.reponses === 'object' ? ancienne.reponses : {}) as Record<string, unknown>;
  const reponses: Record<string, string> = {};
  for (const [cle, valeur] of Object.entries(anciennes)) {
    if (questions.has(cle) && typeof valeur === 'string' && valeur.trim()) reponses[cle] = valeur;
  }
  const actives = new Map(p.prestation_options.filter((o) => o.actif).map((o) => [o.id, o.quantite_max]));
  const options: Record<string, number> = {};
  for (const choix of Array.isArray(ancienne.options_choisies) ? ancienne.options_choisies : []) {
    const { id, quantite } = (choix ?? {}) as { id?: string; quantite?: number };
    const max = id ? actives.get(id) : undefined;
    if (id && max) options[id] = Math.max(1, Math.min(max, Number(quantite) || 1));
  }
  return { reponses, options, quantite: quantiteReprise(ancienne.quantite, p) };
}

/** Bornes de `reservations.quantite` en base. */
const QUANTITE_MAX = 10000;

/** Même règle que les formulaires : à l'unité, ou à l'heure hors rendez-vous. */
function quantiteDemandee(p: PrestationActuelle): boolean {
  return p.regle_prix === 'unite' || (p.regle_prix === 'heure' && p.forme !== 'creneau');
}

function quantiteReprise(quantite: number | null, p: PrestationActuelle): string {
  if (!quantite || !Number.isInteger(quantite) || !quantiteDemandee(p)) return '';
  return quantite >= 1 && quantite <= QUANTITE_MAX ? String(quantite) : '';
}
