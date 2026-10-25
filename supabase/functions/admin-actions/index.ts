// Actions d'administration qui touchent à l'authentification : bloquer ou
// débloquer la connexion d'un compte ; retirer le second facteur d'un membre
// de l'équipe qui a perdu son téléphone. Et `purger_fichiers` : effacer du
// stockage les fichiers dont la base a retiré la ligne (pièces d'identité après
// décision ou 30 jours, `fichiers_a_effacer`) — la base n'a pas le droit de le
// faire elle-même.
//
// L'administrateur est identifié par son jeton, jamais par le corps de la
// requête. La base vérifie sa permission et journalise (admin_bloquer) ;
// ensuite seulement, la connexion est bloquée côté authentification avec la
// clé de service, qui ne quitte pas ce serveur. Si ce second temps échoue, le
// statut est remis comme avant, et l'échec reste au journal.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CLE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reponse(statut: number, corps: Record<string, unknown>) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Niveau d'authentification porté par le jeton (déjà validé par getUser). */
function niveau(jeton: string): string | null {
  try {
    const charge = jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(charge.padEnd(Math.ceil(charge.length / 4) * 4, '='))) as { aal?: string }).aal ?? null;
  } catch {
    return null;
  }
}

async function traiter(requete: Request): Promise<Response> {
  if (requete.method !== 'POST') return reponse(405, { erreur: 'methode' });
  const jeton = requete.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return reponse(401, { erreur: 'session' });

  const admin = createClient(URL_SUPABASE, CLE_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: lu, error: eSession } = await admin.auth.getUser(jeton);
  const acteur = lu?.user;
  if (eSession || !acteur) return reponse(401, { erreur: 'session' });
  // Second facteur exigé de l'équipe (ANO-010) : le jeton doit être aal2.
  if (niveau(jeton) !== 'aal2') return reponse(403, { erreur: 'second_facteur' });

  let corps: { action?: string; personne?: string; raison?: string };
  try {
    corps = await requete.json();
  } catch {
    return reponse(400, { erreur: 'corps' });
  }
  const { action, personne, raison } = corps;

  if (action === 'purger_fichiers') {
    // Tout membre de l'équipe peut la déclencher : elle n'efface que ce que la base a déjà
    // retiré, et rien d'autre.
    const { data: membre } = await admin.from('admin_membres').select('profil_id').eq('profil_id', acteur.id).maybeSingle();
    if (!membre) return reponse(403, { erreur: 'permission_refusee' });
    const { data: file, error: eFile } = await admin
      .from('fichiers_a_effacer')
      .select('id, bucket, chemin')
      .order('id')
      .limit(500);
    if (eFile) {
    console.error('[admin-actions] base', eFile);
    return reponse(500, { erreur: 'base' });
  }
    let effaces = 0;
    for (const seau of [...new Set((file ?? []).map((f) => f.bucket))]) {
      const lot = (file ?? []).filter((f) => f.bucket === seau);
      const { error: eRetrait } = await admin.storage.from(seau).remove(lot.map((f) => f.chemin));
      if (eRetrait) continue;
      await admin.from('fichiers_a_effacer').delete().in('id', lot.map((f) => f.id));
      effaces += lot.length;
    }
    return reponse(200, { resultat: 'purge', effaces, restants: (file?.length ?? 0) - effaces });
  }

  if ((action !== 'bloquer' && action !== 'debloquer' && action !== 'retirer_facteur') || typeof personne !== 'string' || !UUID.test(personne)) {
    return reponse(400, { erreur: 'parametres' });
  }
  const ip = requete.headers.get('cf-connecting-ip') ?? requete.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const agent = requete.headers.get('user-agent');

  if (action === 'retirer_facteur') {
    const motif = typeof raison === 'string' ? raison : null;
    const { data, error } = await admin.rpc('admin_retirer_facteur', { acteur: acteur.id, personne, raison: motif, ip, agent });
    if (error) {
    console.error('[admin-actions] base', error);
    return reponse(500, { erreur: 'base' });
  }
    const resultat = data as { erreur?: string };
    if (resultat.erreur) {
      const statut = resultat.erreur === 'permission_refusee' ? 403 : resultat.erreur === 'introuvable' ? 404 : 422;
      return reponse(statut, { erreur: resultat.erreur });
    }
    const { data: liste, error: eListe } = await admin.auth.admin.mfa.listFactors({ userId: personne });
    let echec = !!eListe;
    for (const f of liste?.factors ?? []) {
      const { error: eF } = await admin.auth.admin.mfa.deleteFactor({ userId: personne, id: f.id });
      if (eF) echec = true;
    }
    if (echec) {
      await admin.rpc('admin_retirer_facteur', { acteur: acteur.id, personne, raison: motif, ip, agent, echec: true });
      return reponse(502, { erreur: 'authentification' });
    }
    return reponse(200, { resultat: 'facteur_retire' });
  }

  const bloquer = action === 'bloquer';

  const { data, error } = await admin.rpc('admin_bloquer', {
    acteur: acteur.id, personne, bloquer, raison: typeof raison === 'string' ? raison : null, ip, agent,
  });
  if (error) {
    console.error('[admin-actions] base', error);
    return reponse(500, { erreur: 'base' });
  }
  const resultat = data as { erreur?: string; avant?: string };
  if (resultat.erreur) {
    const statut = resultat.erreur === 'permission_refusee' ? 403 : resultat.erreur === 'introuvable' ? 404 : 422;
    return reponse(statut, { erreur: resultat.erreur });
  }

  const { error: eAuth } = await admin.auth.admin.updateUserById(personne, {
    ban_duration: bloquer ? '876000h' : 'none',
  });
  if (eAuth) {
    // Retour à l'état précédent, tracé comme tel.
    await admin.rpc('admin_bloquer', {
      acteur: acteur.id, personne, bloquer: !bloquer,
      raison: 'Annulation automatique : le blocage de la connexion a échoué.', ip, agent,
    });
    return reponse(502, { erreur: 'authentification' });
  }
  return reponse(200, { resultat: bloquer ? 'bloque' : 'debloque' });
}

// Toute panne imprévue (réseau, réponse illisible) : une réponse JSON que les applications savent
// lire (« erreur »), et le détail dans les journaux de la fonction (tableau de bord Supabase →
// Edge Functions → Logs), jamais dans la réponse.
Deno.serve(async (requete) => {
  try {
    const r = await traiter(requete);
    if (r.status >= 500) console.error(`[%s] réponse %d`, 'admin-actions', r.status);
    return r;
  } catch (e) {
    console.error('[%s] erreur imprévue', 'admin-actions', e);
    return reponse(500, { erreur: 'serveur' });
  }
});
