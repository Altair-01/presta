// Temps réel filtré de la messagerie, sur la base LOCALE uniquement.
// Vérifie : le prestataire reçoit l'activité de sa conversation, un tiers qui
// usurpe le filtre ne reçoit rien ; compteurs et résumé côté serveur.
//   eval "$(supabase status -o env)" && node scripts/test-temps-reel.mjs
import { createClient } from '@supabase/supabase-js';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL?.startsWith('http://127.0.0.1')) throw new Error('Base locale uniquement');

const admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const mdp = `Tr-${crypto.randomUUID()}A1`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let echecs = 0;
const verifier = (ok, libelle) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${libelle}`);
  if (!ok) echecs++;
};

async function utilisateur(nom) {
  const email = `tr-${nom}-${Date.now()}@audit.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: mdp, email_confirm: true, user_metadata: { nom_complet: nom } });
  if (error) throw error;
  const client = createClient(API_URL, ANON_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password: mdp });
  client.realtime.setAuth((await client.auth.getSession()).data.session.access_token);
  return { id: data.user.id, client };
}

const A = await utilisateur('client');
const P = await utilisateur('prestataire');
const C = await utilisateur('tiers');
const ids = [A.id, P.id, C.id];

try {
  const { data: cat } = await admin.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
  const { data: fiche, error: e1 } = await admin
    .from('prestataires')
    .insert({ profil_id: P.id, category_id: cat.id, nom_entreprise: 'Audit Temps Réel', verifie: true })
    .select('id')
    .single();
  if (e1) throw e1;
  const { data: conv, error: e2 } = await admin
    .from('conversations')
    .insert({ client_id: A.id, prestataire_id: fiche.id })
    .select('id, prestataire_profil_id')
    .single();
  if (e2) throw e2;
  verifier(conv.prestataire_profil_id === P.id, 'titulaire de la fiche recopié sur la conversation');

  const recus = { P: 0, C: 0 };
  const abonnements = [];
  const abonner = (u, cle, filtre) =>
    new Promise((ok) => {
      const canal = u.client
        .channel(`t-${cle}-${filtre}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: filtre }, () => recus[cle]++)
        .subscribe((etat) => etat === 'SUBSCRIBED' && ok());
      abonnements.push([u, canal]);
    });
  await abonner(P, 'P', `prestataire_profil_id=eq.${P.id}`);
  await abonner(C, 'C', `prestataire_profil_id=eq.${P.id}`);
  await abonner(C, 'C', `client_id=eq.${A.id}`);
  await pause(1500);

  const { error: e3 } = await A.client.from('messages').insert({ conversation_id: conv.id, auteur_id: A.id, contenu: 'Bonjour' });
  verifier(!e3, 'le client écrit');
  await pause(2500);
  verifier(recus.P >= 1, `le prestataire reçoit l'activité (${recus.P})`);
  verifier(recus.C === 0, `un tiers qui usurpe le filtre ne reçoit rien (${recus.C})`);

  const { data: n1 } = await P.client.rpc('nombre_non_lus');
  verifier(n1 === 1, `non-lus du prestataire : ${n1}`);
  const { data: resume } = await P.client.rpc('mes_conversations');
  verifier(resume?.length === 1 && resume[0].non_lus === 1 && resume[0].dernier.contenu === 'Bonjour', 'résumé de conversation');
  const { data: resumeC } = await C.client.rpc('mes_conversations');
  verifier(resumeC?.length === 0, 'le tiers ne voit aucune conversation');
  const { data: nC } = await C.client.rpc('nombre_non_lus');
  verifier(nC === 0, 'le tiers n’a aucun non-lu');

  const avant = recus.P;
  await P.client.from('messages').update({ lu_le: new Date().toISOString() }).eq('conversation_id', conv.id).is('lu_le', null).neq('auteur_id', P.id);
  await pause(2500);
  verifier(recus.P > avant, 'la lecture est signalée');
  const { data: n2 } = await P.client.rpc('nombre_non_lus');
  verifier(n2 === 0, `non-lus après lecture : ${n2}`);

  const { error: e4 } = await P.client.from('conversations').update({ dernier_message_at: null }).eq('id', conv.id);
  const { data: apres } = await admin.from('conversations').select('dernier_message_at').eq('id', conv.id).single();
  verifier(apres.dernier_message_at !== null, `la conversation n’est pas modifiable par un participant${e4 ? '' : ' (0 ligne)'}`);

  const { error: e5 } = await admin.from('avis').select('id').limit(0);
  const { error: e6 } = await P.client.from('prestataires_stats').update({ note_moyenne: 5 }).eq('prestataire_id', fiche.id);
  const { data: st } = await admin.from('prestataires_stats').select('note_moyenne').eq('prestataire_id', fiche.id).maybeSingle();
  verifier(!e5 && (st?.note_moyenne ?? null) === null, `un prestataire ne peut pas s’attribuer une note${e6 ? '' : ' (0 ligne)'}`);

  const { error: e7 } = await P.client.from('prestataires').update({ recherche_texte: 'plombier electricien' }).eq('id', fiche.id);
  const { data: f2 } = await admin.from('prestataires').select('recherche_texte').eq('id', fiche.id).single();
  verifier(!f2.recherche_texte.includes('plombier'), `le texte de recherche ne se force pas${e7 ? ' (refusé)' : ''}`);

  for (const [u, canal] of abonnements) await u.client.removeChannel(canal);
} finally {
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}
console.log(echecs ? `${echecs} échec(s)` : 'Tout est passé.');
process.exit(echecs ? 1 : 0);
