// Vide la file `fichiers_a_effacer` : fichiers du stockage que la base a déjà retirés (pièces
// d'identité après décision ou 30 jours, pièces des litiges purgés, pièces jamais publiées). La
// base n'a pas le droit d'effacer un objet du stockage ; la clé de service, ici, l'a.
//
// Partagé par `admin-actions` (après une décision de l'équipe) et `purger-fichiers` (tâche
// horaire). Chaque passage est journalisé (`consigner_purge_fichiers`), échecs compris.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type Purge = { effaces: number; restants: number; echecs: { bucket: string; erreur: string }[] };

export async function purgerFichiers(admin: SupabaseClient, acteur: string | null): Promise<Purge> {
  const { data: file, error } = await admin
    .from('fichiers_a_effacer')
    .select('id, bucket, chemin')
    .order('id')
    .limit(500);
  if (error) throw error;
  const resultat: Purge = { effaces: 0, restants: 0, echecs: [] };
  for (const seau of [...new Set((file ?? []).map((f) => f.bucket))]) {
    const lot = (file ?? []).filter((f) => f.bucket === seau);
    const { error: eRetrait } = await admin.storage.from(seau).remove(lot.map((f) => f.chemin));
    if (eRetrait) {
      console.error('[purge] stockage', seau, eRetrait);
      resultat.echecs.push({ bucket: seau, erreur: eRetrait.message.slice(0, 200) });
      continue;
    }
    const { error: eFile } = await admin.from('fichiers_a_effacer').delete().in('id', lot.map((f) => f.id));
    if (eFile) throw eFile;
    resultat.effaces += lot.length;
  }
  const { count } = await admin.from('fichiers_a_effacer').select('id', { count: 'exact', head: true });
  resultat.restants = count ?? 0;
  const { error: eJournal } = await admin.rpc('consigner_purge_fichiers', {
    acteur,
    effaces: resultat.effaces,
    restants: resultat.restants,
    echecs: resultat.echecs,
  });
  if (eJournal) console.error('[purge] journal', eJournal);
  return resultat;
}
