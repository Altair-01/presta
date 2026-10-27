// Tâche horaire `purge-fichiers` (lancer_purge_fichiers, pg_cron + pg_net) : vide la file des
// fichiers que la base a retirés, sans attendre une décision de l'équipe (revue du 27/10/2026,
// PK-03). Sans session : la base envoie le jeton `purge_fichiers_jeton` de Vault, qu'elle seule
// vérifie (`jeton_purge_valide`) — cette fonction ne le connaît pas.
//
// Déploiement : supabase functions deploy purger-fichiers --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';
import { purgerFichiers } from '../_shared/purge.ts';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CLE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function reponse(statut: number, corps: Record<string, unknown>) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function traiter(requete: Request): Promise<Response> {
  if (requete.method !== 'POST') return reponse(405, { erreur: 'methode' });
  const jeton = requete.headers.get('x-jeton-purge') ?? '';
  const admin = createClient(URL_SUPABASE, CLE_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: valide, error } = await admin.rpc('jeton_purge_valide', { jeton });
  if (error) {
    console.error('[purger-fichiers] jeton', error);
    return reponse(500, { erreur: 'base' });
  }
  if (!valide) return reponse(401, { erreur: 'jeton' });
  const { effaces, restants, echecs } = await purgerFichiers(admin, null);
  return reponse(200, { resultat: 'purge', effaces, restants, echecs: echecs.length });
}

Deno.serve(async (requete) => {
  try {
    const r = await traiter(requete);
    if (r.status >= 500) console.error(`[%s] réponse %d`, 'purger-fichiers', r.status);
    return r;
  } catch (e) {
    console.error('[%s] erreur imprévue', 'purger-fichiers', e);
    return reponse(500, { erreur: 'serveur' });
  }
});
