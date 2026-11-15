// Adresse tapée sur la connexion, reprise par « Mot de passe oublié ». En mémoire seulement : elle
// survit à la navigation interne, jamais à un rechargement, et ne va ni dans l'adresse de la page
// (historique, journaux) ni dans le stockage du navigateur. Un numéro n'est pas repris.
let adresse = '';

export function retenirAdresse(valeur: string): void {
  const v = valeur.trim();
  adresse = /^\S+@\S+\.\S+$/.test(v) ? v : '';
}

export function adresseRetenue(): string {
  return adresse;
}
