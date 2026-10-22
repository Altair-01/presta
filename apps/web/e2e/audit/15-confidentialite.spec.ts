import { expect, test, type Page } from '@playwright/test';
import { base, connecte, jour, lire, PNG, rpc, service, type Compte, codeSiDemande } from './outils';
import { numeroTest } from '../numero-test';

// Phase 15 — confidentialité : ce que le site dépose et contacte, droit à
// l'effacement (suppression complète ou anonymisation), droit d'accès
// (export par l'équipe). Ces tests vérifient le fonctionnement technique ;
// la conformité juridique, elle, demande une validation par un juriste.

async function seConnecter(page: Page, compte: Compte) {
  await page.goto('/connexion?retour=%2Fcompte');
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'));
  await codeSiDemande(page, compte);
}

async function compteJetable(prefixe: string, role: 'client' | 'prestataire'): Promise<Compte> {
  const email = `audit-${prefixe}-${Date.now()}@audit.test`;
  const motDePasse = `Audit-${crypto.randomUUID()}A1`;
  const { data, error } = await service().auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: `Audit ${prefixe}`, role } });
  if (error) throw error;
  return { id: data.user.id, email, motDePasse };
}

const supprimerCompte = async (jeton: string) => {
  const b = base();
  const r = await fetch(`${b.url}/functions/v1/supprimer-compte`, { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, apikey: b.anon } });
  return { statut: r.status, corps: await r.text() };
};

test('RGPD-001 cookies : seulement ceux que la politique annonce, protégés', async ({ page, context }) => {
  const d = lire();
  await page.goto('/');
  await page.goto('/recherche');
  const visiteur = await context.cookies();
  await seConnecter(page, d.comptes.clientA);
  const connecte_ = await context.cookies();
  // Annoncés par la politique (section 11) : session, limites de session, langue, choix des cookies
  // (bandeau du 22/10/2026 ; les tests partent d'un choix déjà fait, e2e/consentement.ts).
  const annonces = ['langue', 'consentement'];
  const session = connecte_.filter((c) => /^sb-.*-auth-token|^presta-(activite|ouverture)$/.test(c.name));
  const autres = connecte_.filter((c) => !/^sb-.*-auth-token|^presta-(activite|ouverture)$/.test(c.name) && !annonces.includes(c.name));
  const duree = (c: { expires: number }) => (c.expires > 0 ? Math.round((c.expires * 1000 - Date.now()) / 864e5) : 0);
  test.info().annotations.push({
    type: 'constat',
    description: `visiteur : ${visiteur.map((c) => c.name).join(', ') || 'aucun cookie'} ; connecté : ${connecte_.map((c) => `${c.name} (HttpOnly ${c.httpOnly}, SameSite ${c.sameSite}, ${duree(c)} j, domaine ${c.domain})`).join(' ; ')}`,
  });
  expect(visiteur.filter((c) => !annonces.includes(c.name)), 'cookies posés à un simple visiteur').toEqual([]);
  const choix = connecte_.find((c) => c.name === 'consentement');
  if (choix) expect(duree(choix), 'consentement : six mois au plus').toBeLessThanOrEqual(183);
  expect(session.length).toBeGreaterThan(0);
  for (const c of session) {
    expect(c.httpOnly, `${c.name} lisible par les scripts`).toBe(true);
    expect(['Lax', 'Strict']).toContain(c.sameSite);
    expect(duree(c), `${c.name} : durée annoncée « un an au plus »`).toBeLessThanOrEqual(366);
  }
  expect(autres.map((c) => c.name), 'cookies non annoncés').toEqual([]);
});

// La mesure d'audience (lib/mesure.ts), propre au site en ligne et inactive tant que
// la politique n'est pas validée, passe par le site lui-même (/_vercel) : pas un tiers.
test('RGPD-002 aucun tiers contacté par les pages publiques (pas de police externe) ; Cloudflare seulement pour le CAPTCHA', async ({ page }) => {
  const d = lire();
  const attendus = new Set(['localhost:3400', new URL(base().url).host]);
  async function tiers(chemins: string[], captcha = false) {
    const hotes = new Set<string>();
    // Seulement le réseau : pas les adresses blob: ou data: créées dans la page.
    const noter = (r: { url(): string }) => /^https?:/.test(r.url()) && hotes.add(new URL(r.url()).host);
    page.on('request', noter);
    for (const chemin of chemins) {
      // Le widget garde un échange avec Cloudflare : le réseau n'est jamais
      // calme. On attend son jeton, puis encore un peu.
      await page.goto(chemin, { waitUntil: captcha ? 'load' : 'networkidle' });
      if (captcha) {
        await page.waitForFunction(() => !!document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value);
        await page.waitForTimeout(1500);
      }
    }
    page.off('request', noter);
    test.info().annotations.push({ type: 'constat', description: `${chemins.join(', ')} : ${[...hotes].join(', ')}` });
    return [...hotes].filter((h) => !attendus.has(h));
  }
  expect(await tiers(['/', '/recherche', '/categories', `/prestataires/${d.fiches.A}`])).toEqual([]);
  // CAPTCHA Turnstile (SCRUM-89) : script et cadre de Cloudflare, sur les seuls
  // formulaires d'identification, annoncés dans la politique de confidentialité.
  expect(new Set(await tiers(['/connexion', '/inscription', '/mot-de-passe-oublie'], true))).toEqual(new Set(['challenges.cloudflare.com']));
});

test('RGPD-003 effacement sans historique : compte, fiche et fichiers disparaissent', async () => {
  const s = service();
  const c = await compteJetable('effacement', 'prestataire');
  const { client, session } = await connecte(c);
  const photo = `${c.id}/audit-${Date.now()}.png`;
  expect((await client.storage.from('fiches').upload(photo, new Blob([PNG], { type: 'image/png' }))).error).toBeNull();
  const { data: cat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
  const { data: fiche } = await s.from('prestataires').insert({ profil_id: c.id, category_id: cat!.id, nom_entreprise: 'Audit effacement', ville: 'Dakar', region: 'dakar' }).select('id').single();
  const r = await supprimerCompte(session.access_token);
  const utilisateur = await s.auth.admin.getUserById(c.id);
  const { count: profils } = await s.from('profils').select('id', { count: 'exact', head: true }).eq('id', c.id);
  const { count: fiches } = await s.from('prestataires').select('id', { count: 'exact', head: true }).eq('id', fiche!.id);
  const { data: fichiers } = await s.storage.from('fiches').list(c.id);
  test.info().annotations.push({ type: 'constat', description: `réponse ${r.statut} ${r.corps} ; compte : ${utilisateur.data.user ? 'PRÉSENT' : 'effacé'} ; profil ${profils} ; fiche ${fiches} ; fichiers ${fichiers?.length ?? 0}` });
  expect(r.statut).toBe(200);
  expect(utilisateur.data.user).toBeNull();
  expect(profils).toBe(0);
  expect(fiches).toBe(0);
  expect(fichiers ?? []).toEqual([]);
});

test('RGPD-004 effacement avec historique : compte anonymisé, sessions fermées, l’autre partie garde sa réservation', async () => {
  const s = service();
  const d = lire();
  const c = await compteJetable('anonymisation', 'client');
  const { client, session } = await connecte(c);
  const { data: resa, error } = await client.from('reservations')
    .insert({ client_id: c.id, prestataire_id: d.fiches.B, date_evenement: jour(30), message: 'Audit anonymisation' }).select('id, conversation_id').single();
  expect(error).toBeNull();
  await client.from('messages').insert({ conversation_id: resa!.conversation_id, auteur_id: c.id, contenu: 'Message à anonymiser' });
  await s.from('reservations').update({ statut: 'terminee', date_evenement: jour(-3) } as never).eq('id', resa!.id);
  await s.from('appareils').insert({ jeton: `ExponentPushToken[audit-${Date.now()}]`, profil_id: c.id, plateforme: 'ios' });
  const r = await supprimerCompte(session.access_token);
  const { data: u } = await s.auth.admin.getUserById(c.id);
  const { data: profil } = await s.from('profils').select('nom_complet').eq('id', c.id).maybeSingle();
  const { count: appareils } = await s.from('appareils').select('jeton', { count: 'exact', head: true }).eq('profil_id', c.id);
  const { count: reservation } = await s.from('reservations').select('id', { count: 'exact', head: true }).eq('id', resa!.id);
  const rafraichi = await client.auth.refreshSession({ refresh_token: session.refresh_token });
  test.info().annotations.push({
    type: 'constat',
    description: `réponse ${r.statut} ${r.corps} ; e-mail ${u.user?.email?.replace(c.id, '<id>')} ; banni ${!!u.user?.banned_until} ; profil ${JSON.stringify(profil)} ; appareils ${appareils} ; réservation gardée ${reservation} ; ancien jeton de rafraîchissement : ${rafraichi.error ? 'refusé' : 'ACCEPTÉ'}`,
  });
  expect(r.statut).toBe(200);
  expect(u.user?.email).not.toContain('audit-anonymisation');
  expect(appareils).toBe(0);
  expect(reservation).toBe(1);
  expect(rafraichi.error).not.toBeNull();
  await s.auth.admin.deleteUser(c.id).catch(() => {});
  await s.from('reservations').delete().eq('id', resa!.id);
});

test('RGPD-005 droit d’accès : contenu de l’export préparé par l’équipe', async () => {
  const d = lire();
  const s = service();
  const jetonSuper = (await connecte(d.comptes.super)).session.access_token;
  const { data: demande, error } = await s.from('demandes_donnees')
    .insert({ email: d.comptes.prestaB.email, type: 'export', details: 'Audit', profil_id: d.comptes.prestaB.id, statut: 'en_cours', echeance: new Date(Date.now() + 30 * 864e5).toISOString() } as never).select('id').single();
  test.skip(!!error, `registre des demandes : ${error?.message}`);
  const r = await rpc('admin_exporter_donnees', { demande: demande!.id }, jetonSuper);
  const cles = r.json && typeof r.json === 'object' ? Object.keys(r.json as object) : [];
  const attendues = ['compte', 'profil', 'contact', 'fiche_prestataire', 'reservations', 'avis_ecrits', 'avis_recus', 'favoris', 'messages_ecrits', 'notifications', 'litiges', 'devis', 'signalements', 'blocages', 'verification', 'fichiers'];
  const manquantes = attendues.filter((k) => !cles.includes(k));
  test.info().annotations.push({ type: 'constat', description: `HTTP ${r.statut} ; rubriques : ${cles.join(', ')} ; absentes : ${manquantes.join(', ') || 'aucune'}` });
  await s.from('demandes_donnees').delete().eq('id', demande!.id);
  expect(r.statut).toBe(200);
  expect(manquantes).toEqual([]);
});
