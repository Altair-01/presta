// Connexion par numéro de portable et mot de passe (17/10/2026).
//
// Le compte est retrouvé par son numéro (`email_par_telephone`, clé de service), puis c'est
// Supabase Auth qui contrôle le mot de passe et le CAPTCHA, exactement comme une connexion par
// e-mail : mêmes règles, mêmes limites, même session. L'adresse e-mail ne sort jamais d'ici.
//
// Réponse identique que le numéro existe ou non : un numéro inconnu passe aussi par Supabase
// Auth, avec une adresse qui n'existe pas (même jeton CAPTCHA consommé, même délai).
//
// Appelée sans session (`verify_jwt = false`, supabase/config.toml) : par l'application avec la
// clé anon, par le site depuis une action serveur. Pas d'appel depuis un navigateur (pas de CORS).
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CLE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CLE_ANON = Deno.env.get('SUPABASE_ANON_KEY')!;

function reponse(statut: number, corps: Record<string, unknown>) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Même règle que la base (profils_contact_telephone_format). */
const FORMAT = /^\+[1-9][0-9]{7,14}$/;

async function traiter(requete: Request): Promise<Response> {
  if (requete.method !== 'POST') return reponse(405, { erreur: 'methode' });
  let corps: { telephone?: unknown; mot_de_passe?: unknown; captcha?: unknown };
  try {
    corps = await requete.json();
  } catch {
    return reponse(400, { erreur: 'identifiants' });
  }
  const telephone = typeof corps.telephone === 'string' ? corps.telephone : '';
  const motDePasse = typeof corps.mot_de_passe === 'string' ? corps.mot_de_passe : '';
  const captcha = typeof corps.captcha === 'string' && corps.captcha.length <= 4096 ? corps.captcha : undefined;
  if (!FORMAT.test(telephone) || !motDePasse || motDePasse.length > 200) return reponse(400, { erreur: 'identifiants' });

  const admin = createClient(URL_SUPABASE, CLE_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: email, error } = await admin.rpc('email_par_telephone', { numero: telephone });
  if (error) {
    console.error('[connexion-telephone] serveur', error);
    return reponse(500, { erreur: 'serveur' });
  }

  const r = await fetch(`${URL_SUPABASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CLE_ANON },
    body: JSON.stringify({
      email: typeof email === 'string' && email ? email : `inconnu-${crypto.randomUUID()}@telephone.invalid`,
      password: motDePasse,
      gotrue_meta_security: captcha ? { captcha_token: captcha } : undefined,
    }),
  });
  const session = await r.json().catch(() => ({}));
  if (r.ok && session.access_token && session.refresh_token) {
    return reponse(200, { access_token: session.access_token, refresh_token: session.refresh_token });
  }
  if (session.error_code === 'captcha_failed') return reponse(400, { erreur: 'captcha' });
  if (r.status === 429) return reponse(429, { erreur: 'patienter' });
  // Supabase Auth en panne : ce n'est pas un mauvais mot de passe, ne pas le laisser croire.
  if (r.status >= 500) {
    console.error('[connexion-telephone] Supabase Auth a répondu %d', r.status);
    return reponse(503, { erreur: 'serveur' });
  }
  return reponse(400, { erreur: 'identifiants' });
}

// Toute panne imprévue (réseau, réponse illisible) : une réponse JSON que les applications savent
// lire (« erreur »), et le détail dans les journaux de la fonction (tableau de bord Supabase →
// Edge Functions → Logs), jamais dans la réponse.
Deno.serve(async (requete) => {
  try {
    const r = await traiter(requete);
    if (r.status >= 500) console.error(`[%s] réponse %d`, 'connexion-telephone', r.status);
    return r;
  } catch (e) {
    console.error('[%s] erreur imprévue', 'connexion-telephone', e);
    return reponse(500, { erreur: 'serveur' });
  }
});
