// Comptes jetables pour éprouver l'appli mobile (simulateur iOS, émulateur
// Android) sur la base LOCALE, à la main :
//   node e2e/audit/mobile.mjs preparer   → .mobile.json (identifiants, ids)
//   node e2e/audit/mobile.mjs nettoyer   → efface tout
// Un client C et un prestataire vérifié P qui échangent dans une conversation
// (texte et photo), et un autre client X chez P, dont C ne doit rien voir.
// Adresses en @audit.test : aucun e-mail ne part.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  execSync('supabase status -o env', { cwd: new URL('../../../..', import.meta.url), encoding: 'utf8' })
    .split('\n')
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
if (!String(env.API_URL).startsWith('http://127.0.0.1')) throw new Error('Base locale uniquement');
const FICHIER = new URL('./.mobile.json', import.meta.url);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const s = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function compte(cle, role) {
  const email = `mobile-${cle}-${Date.now()}@audit.test`;
  const motDePasse = `Mobile-${randomUUID().slice(0, 8)}A1`;
  const { data, error } = await s.auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { telephone: `+22177${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`, nom_complet: `Mobile ${cle}`, role } });
  if (error) throw error;
  const client = createClient(env.API_URL, env.ANON_KEY, options);
  const { error: e } = await client.auth.signInWithPassword({ email, password: motDePasse });
  if (e) throw e;
  return { id: data.user.id, email, motDePasse, client };
}

async function preparer() {
  if (existsSync(FICHIER)) throw new Error('Déjà préparé : nettoyer d’abord');
  const C = await compte('client', 'client');
  const X = await compte('autre', 'client');
  const P = await compte('presta', 'prestataire');
  const { data: cat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
  const { data: fiche, error: eF } = await s
    .from('prestataires')
    .insert({ profil_id: P.id, category_id: cat.id, nom_entreprise: 'Atelier Mobile (test)', ville: 'Dakar', region: 'dakar', verifie: true, verifie_at: new Date().toISOString() })
    .select('id').single();
  if (eF) throw eF;
  const jour = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const demande = async (qui, n, message) => {
    const { data, error } = await qui.client.from('reservations')
      .insert({ client_id: qui.id, prestataire_id: fiche.id, date_evenement: jour(n), message }).select('id, conversation_id').single();
    if (error) throw error;
    return data;
  };
  const RC = await demande(C, 12, 'Bonjour, êtes-vous disponible ?');
  const RX = await demande(X, 14, 'Demande privée de X');
  await C.client.from('messages').insert({ conversation_id: RC.conversation_id, auteur_id: C.id, contenu: 'Message privé de C (test mobile)' });
  const photo = `${RC.conversation_id}/mobile-${Date.now()}.png`;
  const { error: eP } = await P.client.storage.from('messages').upload(photo, PNG, { contentType: 'image/png' });
  if (eP) throw eP;
  await P.client.from('messages').insert({ conversation_id: RC.conversation_id, auteur_id: P.id, contenu: '', type: 'media', media_chemin: photo, media_type: 'image' });
  await X.client.from('messages').insert({ conversation_id: RX.conversation_id, auteur_id: X.id, contenu: 'Message privé de X : C ne doit pas le voir' });
  const sans = ({ client: _client, ...reste }) => reste;
  writeFileSync(FICHIER, JSON.stringify({ C: sans(C), X: sans(X), P: sans(P), fiche: fiche.id, reservations: { C: RC.id, X: RX.id }, conversations: { C: RC.conversation_id, X: RX.conversation_id }, photo }, null, 1));
  console.log('Prêt : identifiants dans e2e/audit/.mobile.json (non versionné).');
}

async function nettoyer() {
  if (!existsSync(FICHIER)) return console.log('Rien à nettoyer.');
  const d = JSON.parse(readFileSync(FICHIER, 'utf8'));
  const ids = [d.C.id, d.X.id, d.P.id];
  const { data: objets } = await s.storage.from('messages').list(d.conversations.C);
  if (objets?.length) await s.storage.from('messages').remove(objets.map((o) => `${d.conversations.C}/${o.name}`));
  await s.from('appareils').delete().in('profil_id', ids);
  await s.from('reservations').delete().eq('prestataire_id', d.fiche);
  await s.from('prestataires').delete().eq('id', d.fiche);
  for (const id of ids) await s.auth.admin.deleteUser(id);
  rmSync(FICHIER);
  console.log('Nettoyé.');
}

await ({ preparer, nettoyer }[process.argv[2]] ?? (() => console.log('preparer | nettoyer')))();
