// Récupération de mot de passe (PKCE) et suppression de compte, sur la base
// LOCALE uniquement. Nécessite `supabase functions serve` pour la suppression.
//   set -a; eval "$(supabase status -o env)"; set +a; node scripts/test-compte.mjs
import { createClient } from '@supabase/supabase-js';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL?.startsWith('http://127.0.0.1')) throw new Error('Base locale uniquement');
const MAILPIT = 'http://127.0.0.1:54324';

const admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let echecs = 0;
const verifier = (ok, libelle) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${libelle}`);
  if (!ok) echecs++;
};
const memoire = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const client = (flowType = 'pkce') =>
  createClient(API_URL, ANON_KEY, {
    auth: { storage: memoire(), persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, flowType },
  });
const mdp = () => `Tc-${crypto.randomUUID()}A1`;
const crees = [];
async function compte(nom) {
  const email = `tc-${nom}-${Date.now()}@audit.test`;
  const motDePasse = mdp();
  const { data, error } = await admin.auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { nom_complet: nom } });
  if (error) throw error;
  crees.push(data.user.id);
  const c = client();
  await c.auth.signInWithPassword({ email, password: motDePasse });
  return { id: data.user.id, email, motDePasse, c };
}
async function supprimer(c) {
  const { data } = await c.auth.getSession();
  const r = await fetch(`${API_URL}/functions/v1/supprimer-compte`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, apikey: ANON_KEY },
  });
  return { statut: r.status, corps: await r.json().catch(() => ({})) };
}

try {
  // ── 1. Récupération : le lien ne vaut que sur l'appareil qui l'a demandé ──
  {
    const u = await compte('recup');
    const tel = client();
    await tel.auth.resetPasswordForEmail(u.email, { redirectTo: 'presta://nouveau-mot-de-passe' });
    let lien = null;
    for (let i = 0; i < 20 && !lien; i++) {
      await pause(500);
      const liste = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${u.email}`)}`)).json();
      if (liste.messages?.length) {
        const msg = await (await fetch(`${MAILPIT}/api/v1/message/${liste.messages[0].ID}`)).json();
        lien = (msg.HTML || msg.Text).match(/https?:\/\/[^"\s<]+\/auth\/v1\/verify[^"\s<]+/)?.[0]?.replace(/&amp;/g, '&');
      }
    }
    verifier(!!lien, 'e-mail de réinitialisation reçu');
    verifier(lien?.includes('token=pkce_'), 'lien en flux PKCE');
    const r = await fetch(lien, { redirect: 'manual' });
    const code = new URL(r.headers.get('location').replace(/^presta:\/\//, 'http://x/')).searchParams.get('code');
    verifier(!!code, 'le lien renvoie un code, pas des jetons');
    verifier(!r.headers.get('location').includes('access_token'), 'aucun jeton dans l’URL de retour');

    const autre = await fetch(`${API_URL}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: crypto.randomUUID() + crypto.randomUUID() }),
    });
    verifier(autre.status >= 400, `un autre appareil ne peut pas échanger le code (${autre.status})`);
    const sansVerif = await client().auth.exchangeCodeForSession(code);
    verifier(!!sansVerif.error, 'sans le vérificateur, aucune session');
    const { data, error } = await tel.auth.exchangeCodeForSession(code);
    verifier(!error && data.redirectType === 'recovery', `l’appareil demandeur ouvre la session de récupération (${data?.redirectType})`);
    const rejoue = await tel.auth.exchangeCodeForSession(code);
    verifier(!!rejoue.error, 'le code ne sert qu’une fois');
  }

  // ── 2. Suppression sans historique : tout part ──
  {
    const u = await compte('seul');
    const { error: eUp } = await u.c.storage.from('fiches').upload(`${u.id}/photo.jpg`, new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }), { contentType: 'image/jpeg' });
    verifier(!eUp, `photo déposée${eUp ? ' : ' + eUp.message : ''}`);
    // Vignette (sous-dossier) et photo de profil (autre compartiment) : revue du 27/10/2026, PK-01.
    const jpeg = () => new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' });
    const { error: eVi } = await u.c.storage.from('fiches').upload(`${u.id}/vignettes/photo.jpg`, jpeg(), { contentType: 'image/jpeg' });
    const { error: ePr } = await u.c.storage.from('profils').upload(`${u.id}/${'a'.repeat(32)}.jpg`, jpeg(), { contentType: 'image/jpeg' });
    verifier(!eVi && !ePr, `vignette et photo de profil déposées${eVi || ePr ? ' : ' + (eVi ?? ePr).message : ''}`);
    const anonyme = await fetch(`${API_URL}/functions/v1/supprimer-compte`, { method: 'POST', headers: { apikey: ANON_KEY } });
    verifier(anonyme.status === 401, `sans session : refusé (${anonyme.status})`);
    const r = await supprimer(u.c);
    verifier(r.statut === 200 && r.corps.resultat === 'supprime', `suppression complète (${r.statut} ${r.corps.resultat ?? r.corps.erreur})`);
    const { data: lu } = await admin.auth.admin.getUserById(u.id);
    verifier(!lu?.user, 'le compte n’existe plus');
    const { data: fichiers } = await admin.storage.from('fiches').list(u.id);
    verifier(!fichiers?.length, 'ses photos sont effacées');
    const { data: vignettes } = await admin.storage.from('fiches').list(`${u.id}/vignettes`);
    const { data: photoProfil } = await admin.storage.from('profils').list(u.id);
    verifier(!vignettes?.length && !photoProfil?.length, 'ses vignettes et sa photo de profil aussi');
    const { data: profil } = await admin.from('profils').select('id').eq('id', u.id).maybeSingle();
    verifier(!profil, 'son profil est effacé');
  }

  // ── 3. Réservation en cours : refus ; historique : anonymisation ──
  {
    const client1 = await compte('client');
    const presta = await compte('presta');
    const { data: cat } = await admin.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
    const { data: fiche, error: eFiche } = await admin
      .from('prestataires')
      .insert({ profil_id: presta.id, category_id: cat.id, nom_entreprise: 'Test Suppression', verifie: true })
      .select('id')
      .single();
    if (eFiche) throw eFiche;
    const demain = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const { data: resa, error: eResa } = await admin
      .from('reservations')
      .insert({ client_id: client1.id, prestataire_id: fiche.id, date_evenement: demain, statut: 'confirmee' })
      .select('id')
      .single();
    verifier(!eResa, `réservation de test créée${eResa ? ' : ' + eResa.message : ''}`);

    const r1 = await supprimer(client1.c);
    verifier(r1.statut === 409 && r1.corps.erreur === 'reservations_en_cours', `réservation à venir : suppression refusée (${r1.statut})`);
    const r2 = await supprimer(presta.c);
    verifier(r2.statut === 409, `côté prestataire aussi (${r2.statut})`);

    await admin.from('reservations').update({ statut: 'terminee' }).eq('id', resa.id);
    const r3 = await supprimer(client1.c);
    verifier(r3.statut === 200 && r3.corps.resultat === 'anonymise', `historique : anonymisation (${r3.statut} ${r3.corps.resultat ?? r3.corps.erreur})`);
    const { data: p } = await admin.from('profils').select('nom_complet').eq('id', client1.id).single();
    verifier(p.nom_complet === 'Compte supprimé', 'nom effacé');
    const { data: au } = await admin.auth.admin.getUserById(client1.id);
    verifier(!au.user.email.includes('audit.test') && !!au.user.banned_until, 'e-mail remplacé, compte bloqué');
    const reco = await client().auth.signInWithPassword({ email: client1.email, password: client1.motDePasse });
    verifier(!!reco.error, 'plus de connexion possible');
    const { data: vue } = await presta.c.from('reservations').select('id, client:profils!reservations_client_id_fkey(nom_complet)').eq('id', resa.id).single();
    verifier(vue?.client?.nom_complet === 'Compte supprimé', 'le prestataire garde la réservation, sous « Compte supprimé »');

    const r4 = await supprimer(presta.c);
    verifier(r4.statut === 200 && r4.corps.resultat === 'anonymise', `prestataire avec historique : anonymisé (${r4.statut})`);
    const { data: f } = await admin.from('prestataires').select('nom_entreprise, verifie, photos').eq('id', fiche.id).single();
    verifier(f.nom_entreprise === 'Compte supprimé' && !f.verifie && f.photos.length === 0, 'fiche vidée et retirée de la recherche');
    const { data: trouve } = await client().rpc('rechercher_prestataires', { terme: 'Test Suppression' });
    verifier(!trouve?.length, 'introuvable dans la recherche');
  }
} finally {
  // Les réservations retiennent les comptes (RESTRICT) : elles partent d'abord.
  await admin.from('reservations').delete().in('client_id', crees);
  for (const id of crees) await admin.auth.admin.deleteUser(id).catch(() => {});
}
console.log(echecs ? `${echecs} échec(s)` : 'Tout est passé.');
process.exit(echecs ? 1 : 0);
