// Suppression du compte de la personne connectée.
//
// Appelée avec le jeton de session de la personne, jamais pour quelqu'un
// d'autre : l'identité vient du jeton, pas du corps de la requête. La clé de
// service reste ici, côté serveur — le stockage refuse les suppressions
// directes en base, et une pièce jointe peut appartenir à l'autre partie.
//
// Règles (voir la migration 20260929100000_suppression_compte.sql) :
//   409 si une réservation est en cours ; sinon suppression complète, ou
//   anonymisation quand un historique de réservations existe.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CLE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

type Etat = { en_cours: number; historique: boolean; fiche: string | null; conversations: string[] };

function reponse(statut: number, corps: Record<string, unknown>) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * Vide un dossier du stockage, sous-dossiers compris (`fiches/<uid>/vignettes`). Le stockage liste
 * un sous-dossier sans identifiant : on y descend, puis on efface les fichiers du niveau.
 */
async function viderDossier(admin: SupabaseClient, seau: string, dossier: string): Promise<void> {
  for (;;) {
    const { data, error } = await admin.storage.from(seau).list(dossier, { limit: 100 });
    if (error) throw error;
    const entrees = data ?? [];
    for (const sous of entrees.filter((o) => !o.id)) await viderDossier(admin, seau, `${dossier}/${sous.name}`);
    const fichiers = entrees.filter((o) => o.id).map((o) => `${dossier}/${o.name}`);
    if (!fichiers.length) return;
    const { error: e } = await admin.storage.from(seau).remove(fichiers);
    if (e) throw e;
  }
}

async function traiter(requete: Request): Promise<Response> {
  if (requete.method !== 'POST') return reponse(405, { erreur: 'methode' });
  const jeton = requete.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return reponse(401, { erreur: 'session' });

  const admin = createClient(URL_SUPABASE, CLE_SERVICE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: lu, error: eSession } = await admin.auth.getUser(jeton);
  const personne = lu?.user;
  if (eSession || !personne) return reponse(401, { erreur: 'session' });

  const { data, error: eEtat } = await admin.rpc('preparer_suppression_compte', { personne: personne.id });
  if (eEtat || !data) {
    console.error('[supprimer-compte] etat', eEtat);
    return reponse(500, { erreur: 'etat' });
  }
  const etat = data as Etat;
  if (etat.en_cours > 0) return reponse(409, { erreur: 'reservations_en_cours', nombre: etat.en_cours });

  try {
    await viderDossier(admin, 'fiches', personne.id);
    // Photo et bannière (compartiment public) : supprimées dans les deux cas, anonymisation
    // comprise — une ancienne adresse ne doit plus rien montrer.
    await viderDossier(admin, 'profils', personne.id);
    if (etat.fiche) await viderDossier(admin, 'verifications', etat.fiche);
    // Sans historique, les conversations partent avec le compte : leurs pièces aussi.
    if (!etat.historique) for (const c of etat.conversations) await viderDossier(admin, 'messages', c);
  } catch (e) {
    console.error('[supprimer-compte] stockage', e);
    return reponse(500, { erreur: 'stockage' });
  }

  if (!etat.historique) {
    const { error } = await admin.auth.admin.deleteUser(personne.id);
    if (error) {
    console.error('[supprimer-compte] suppression', error);
    return reponse(500, { erreur: 'suppression' });
  }
    // Trace RGPD, sans rien d'identifiant : le compte n'existe plus.
    await admin.rpc('consigner_suppression_compte', { mode: 'supprime' });
    return reponse(200, { resultat: 'supprime' });
  }

  const { error: eAnon } = await admin.rpc('anonymiser_compte', { personne: personne.id });
  if (eAnon) {
    console.error('[supprimer-compte] anonymisation', eAnon);
    return reponse(500, { erreur: 'anonymisation' });
  }
  const { error: eCompte } = await admin.auth.admin.updateUserById(personne.id, {
    email: `supprime-${personne.id}@supprime.invalid`,
    email_confirm: true,
    // Aléatoire, jamais communiqué ; les classes de caractères satisfont toute
    // politique de mot de passe du projet.
    password: `${crypto.randomUUID()}Aa1!`,
    user_metadata: {},
    ban_duration: '876000h',
  });
  if (eCompte) {
    console.error('[supprimer-compte] identifiants', eCompte);
    return reponse(500, { erreur: 'identifiants' });
  }
  await admin.auth.admin.signOut(jeton, 'global');
  await admin.rpc('consigner_suppression_compte', { mode: 'anonymise' });
  return reponse(200, { resultat: 'anonymise' });
}

// Toute panne imprévue (réseau, réponse illisible) : une réponse JSON que les applications savent
// lire (« erreur »), et le détail dans les journaux de la fonction (tableau de bord Supabase →
// Edge Functions → Logs), jamais dans la réponse.
Deno.serve(async (requete) => {
  try {
    const r = await traiter(requete);
    if (r.status >= 500) console.error(`[%s] réponse %d`, 'supprimer-compte', r.status);
    return r;
  } catch (e) {
    console.error('[%s] erreur imprévue', 'supprimer-compte', e);
    return reponse(500, { erreur: 'serveur' });
  }
});
