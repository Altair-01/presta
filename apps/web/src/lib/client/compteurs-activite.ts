export type TypeCompteur = 'messages' | 'notifications';
export type CompteursActivite = { compte: string; messages: number | null; notifications: number | null };

/** Lectures concurrentes : une réponse ancienne ou un abonnement arrêté ne publie rien. */
export function suivreCompteursActivite(
  compte: string,
  lire: (type: TypeCompteur) => Promise<number | null>,
  publier: (etat: CompteursActivite) => void,
) {
  let actif = true;
  let etat: CompteursActivite = { compte, messages: null, notifications: null };
  const versions = { messages: 0, notifications: 0 };
  publier(etat);
  const charger = async (type: TypeCompteur) => {
    if (!actif) return;
    const version = ++versions[type];
    let valeur: number | null;
    try { valeur = await lire(type); } catch { valeur = null; }
    if (!actif || versions[type] !== version) return;
    // Inconnu ou en échec n'est pas assimilé à zéro.
    const nombre = valeur !== null && Number.isSafeInteger(valeur) && valeur >= 0 ? valeur : null;
    etat = { ...etat, [type]: nombre };
    publier(etat);
  };
  return {
    charger,
    recharger: () => Promise.all([charger('messages'), charger('notifications')]),
    arreter: () => { actif = false; },
  };
}
