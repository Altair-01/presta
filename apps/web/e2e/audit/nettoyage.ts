import { effacer, lire, service, type DonneesAudit } from './outils';

/** Retire les comptes et fichiers de l'audit (le journal d'équipe, inaltérable, reste). */
export default async function nettoyage() {
  let d: DonneesAudit;
  try {
    d = lire();
  } catch {
    return;
  }
  const s = service();
  const ids = Object.values(d.comptes).map((c) => c.id);
  const fiches = Object.values(d.fiches);

  const vider = async (seau: string, dossier: string) => {
    const { data } = await s.storage.from(seau).list(dossier);
    if (data?.length) await s.storage.from(seau).remove(data.map((f) => `${dossier}/${f.name}`));
  };
  for (const c of Object.values(d.conversations)) await vider('messages', c);
  for (const r of Object.values(d.reservations)) await vider('messages', r);
  await vider('verifications', d.fiches.N);
  await vider('litiges', d.litigeAB);
  for (const id of ids) await vider('fiches', id);

  await s.from('signalements').delete().or(`cible_id.in.(${fiches.join(',')}),auteur_id.in.(${ids.join(',')})`);
  await s.from('litiges').delete().in('reservation_id', Object.values(d.reservations));
  await s.from('reservations').delete().or(`client_id.in.(${ids.join(',')}),prestataire_id.in.(${fiches.join(',')})`);
  for (const id of ids) {
    const { error } = await s.auth.admin.deleteUser(id);
    if (error && !/not.found/i.test(error.message)) throw new Error(`Compte d'audit non supprimé (${id}) : ${error.message}`);
  }
  effacer();
}
