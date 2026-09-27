import { effacer, lire, service } from './local';

/** Supprime les comptes et fichiers de test (le journal d'audit, lui, reste : il est inaltérable). */
export default async function nettoyage() {
  const s = service();
  let d;
  try {
    d = lire();
  } catch {
    return;
  }
  const ids = Object.values(d.comptes).map((c) => c.id);
  await s.from('signalements').delete().or(`cible_id.in.(${d.fiche},${d.fiche2}),auteur_id.in.(${ids.join(',')})`);
  await s.from('litiges').delete().in('reservation_id', [d.reservation, d.reservationLitige]);
  await s.from('reservations').delete().in('client_id', ids);
  const { data: fichiers } = await s.storage.from('verifications').list(d.fiche);
  if (fichiers?.length) await s.storage.from('verifications').remove(fichiers.map((f) => `${d.fiche}/${f.name}`));
  for (const id of ids) {
    const { error } = await s.auth.admin.deleteUser(id);
    if (error) throw new Error(`Compte de test non supprimé (${id}) : ${error.message}`);
  }
  effacer();
}
