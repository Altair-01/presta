// Actions d'administration qui touchent à l'authentification : bloquer ou
// débloquer la connexion d'un compte.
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

Deno.serve(async (requete) => {
  if (requete.method !== 'POST') return reponse(405, { erreur: 'methode' });
  const jeton = requete.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return reponse(401, { erreur: 'session' });

  const admin = createClient(URL_SUPABASE, CLE_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: lu, error: eSession } = await admin.auth.getUser(jeton);
  const acteur = lu?.user;
  if (eSession || !acteur) return reponse(401, { erreur: 'session' });

  let corps: { action?: string; personne?: string; raison?: string };
  try {
    corps = await requete.json();
  } catch {
    return reponse(400, { erreur: 'corps' });
  }
  const { action, personne, raison } = corps;
  if ((action !== 'bloquer' && action !== 'debloquer') || typeof personne !== 'string' || !UUID.test(personne)) {
    return reponse(400, { erreur: 'parametres' });
  }
  const bloquer = action === 'bloquer';
  const ip = requete.headers.get('cf-connecting-ip') ?? requete.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const agent = requete.headers.get('user-agent');

  const { data, error } = await admin.rpc('admin_bloquer', {
    acteur: acteur.id, personne, bloquer, raison: typeof raison === 'string' ? raison : null, ip, agent,
  });
  if (error) return reponse(500, { erreur: 'base' });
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
});
