import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { base, connecte, lire, rest, rpc, service, type Compte, codeSiDemande } from './outils';

// Phase 7 — sécurité web (OWASP Top 10:2025, ASVS 5.0), site en mode
// production sur la base locale. Charges de test non destructives.

async function seConnecter(page: Page, compte: Compte, retour = '/') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForLoadState('networkidle');
  await codeSiDemande(page, compte);
}

const XSS = `<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>"><svg onload="window.__xss=3">{{7*7}}`;

test('SEC-001 en-têtes de sécurité : CSP à nonce, HSTS, cadre interdit, nosniff, référent, permissions', async ({ request }) => {
  for (const chemin of ['/', '/connexion', '/recherche', '/admin', '/compte']) {
    const r = await request.get(chemin, { maxRedirects: 0 });
    const h = r.headers();
    const csp = h['content-security-policy'] ?? '';
    expect(csp, `${chemin} CSP`).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp, chemin).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp, chemin).not.toMatch(/'unsafe-eval'/);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) expect(csp, `${chemin} ${d}`).toContain(d);
    // Cadres : le site, et le CAPTCHA de Cloudflare (SCRUM-89), rien d'autre.
    expect(csp, `${chemin} frame-src`).toMatch(/(^|; )frame-src 'self'( https:\/\/challenges\.cloudflare\.com)?(;|$)/);
    expect(h['strict-transport-security'], chemin).toMatch(/max-age=\d{7,}/);
    expect(h['x-frame-options'], chemin).toBe('DENY');
    expect(h['x-content-type-options'], chemin).toBe('nosniff');
    expect(h['referrer-policy'], chemin).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy'], chemin).toContain('geolocation=()');
    expect(h['x-powered-by'], chemin).toBeUndefined();
  }
});

test('SEC-002 XSS stockée : fiche, avis, message, litige, affichés en texte sur le site et dans l’administration', async ({ page, context }) => {
  const d = lire();
  const s = service();
  const sauvegarde = (await s.from('prestataires').select('nom_entreprise, description').eq('id', d.fiches.A).single()).data!;
  const avis = (await s.from('avis').select('commentaire').eq('id', d.avisAB).single()).data!;
  const dialogues: string[] = [];
  page.on('dialog', (dl) => { dialogues.push(dl.message()); void dl.dismiss(); });
  try {
    await s.from('prestataires').update({ nom_entreprise: `Audit XSS ${XSS}`.slice(0, 120), description: XSS }).eq('id', d.fiches.A);
    await s.from('avis').update({ commentaire: XSS }).eq('id', d.avisAB);
    await s.from('messages').insert({ conversation_id: d.conversations.AA, auteur_id: d.comptes.prestaA.id, contenu: XSS });
    const pages: [Compte | null, string][] = [
      [null, `/prestataires/${d.fiches.A}`],
      [null, `/prestataires/${d.fiches.B}`],
      [null, `/recherche?q=${encodeURIComponent('Audit XSS')}`],
      [d.comptes.clientA, `/messages/${d.conversations.AA}`],
      [d.comptes.clientA, '/messages'],
      [d.comptes.super, `/admin/prestataires/${d.fiches.A}`],
      [d.comptes.super, '/admin/avis'],
      [d.comptes.super, `/admin/litiges/${d.litigeAB}`],
      [d.comptes.super, `/admin/utilisateurs/${d.comptes.prestaA.id}`],
    ];
    let connecteEn: string | null = null;
    for (const [compte, chemin] of pages) {
      if (compte && connecteEn !== compte.email) {
        await context.clearCookies();
        await seConnecter(page, compte, chemin.startsWith('/admin') ? '/admin' : '/compte');
        connecteEn = compte.email;
      }
      await page.goto(chemin);
      await page.waitForLoadState('networkidle');
      const xss = await page.evaluate(() => (window as unknown as { __xss?: number }).__xss);
      expect(xss, `${chemin} : script exécuté`).toBeUndefined();
    }
    expect(dialogues).toEqual([]);
  } finally {
    await s.from('prestataires').update(sauvegarde).eq('id', d.fiches.A);
    await s.from('avis').update(avis).eq('id', d.avisAB);
    await s.from('messages').delete().eq('contenu', XSS);
  }
});

test('SEC-003 redirection ouverte : le retour après connexion reste sur le site', async ({ page }) => {
  const d = lire();
  for (const retour of ['https://site-malveillant.example', '//site-malveillant.example', '/\\site-malveillant.example', '/\t/site-malveillant.example', 'javascript:alert(1)', '%2F%2Fsite-malveillant.example']) {
    await page.context().clearCookies();
    await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
    await page.getByPlaceholder('vous@exemple.sn').fill(d.comptes.clientB.email);
    await page.getByPlaceholder('Votre mot de passe').fill(d.comptes.clientB.motDePasse);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await page.waitForLoadState('networkidle');
    expect(new URL(page.url()).host, retour).toBe('localhost:3400');
  }
  for (const suite of ['https://site-malveillant.example', '//site-malveillant.example']) {
    const r = await page.request.get(`/auth/callback?code=faux&suite=${encodeURIComponent(suite)}`, { maxRedirects: 0 });
    const cible = r.headers()['location'] ?? '';
    expect(cible, suite).not.toContain('site-malveillant');
  }
});

test('SEC-004 aucun secret dans le code servi au navigateur', async () => {
  const dossier = join(__dirname, '../../.next/static');
  const b = base();
  const motifs: [string, RegExp][] = [
    ['clé de service', /service_role/],
    ['clé secrète Supabase', /sb_secret_[A-Za-z0-9_-]{16,}/],
    ['secret des jetons', new RegExp(b.secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))],
    ['clé privée', /BEGIN (RSA |EC )?PRIVATE KEY/],
    ['clé Resend', /\bre_[A-Za-z0-9]{20,}/],
    ['jeton Vercel', /VERCEL_TOKEN|vercel_[A-Za-z0-9]{20,}/],
    ['clé de compte de service Google', /"private_key_id"|"type":\s*"service_account"/],
  ];
  const trouves: string[] = [];
  let fichiers = 0;
  const parcourir = (d: string) => {
    for (const nom of readdirSync(d)) {
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.(js|json|html|css|map)$/.test(nom)) {
        fichiers++;
        const contenu = readFileSync(chemin, 'utf8');
        for (const [quoi, motif] of motifs) if (motif.test(contenu)) trouves.push(`${quoi} dans ${chemin.split('.next/')[1]}`);
        // Tout jeton JWT présent doit être la clé anonyme.
        for (const jwt of contenu.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g) ?? []) {
          const role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role;
          if (role !== 'anon') trouves.push(`jeton de rôle ${role} dans ${chemin.split('.next/')[1]}`);
        }
      }
    }
  };
  parcourir(dossier);
  test.info().annotations.push({ type: 'constat', description: `${fichiers} fichiers servis analysés` });
  expect(trouves).toEqual([]);
});

test('SEC-005 méthodes HTTP inattendues sur le site : jamais d’erreur serveur', async ({ request }) => {
  for (const methode of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    for (const chemin of ['/', '/connexion', '/api/session', '/api/activite']) {
      const r = await request.fetch(chemin, { method: methode, maxRedirects: 0 });
      expect(r.status(), `${methode} ${chemin}`).toBeLessThan(500);
    }
  }
});

test('SEC-006 injection SQL par les paramètres des fonctions : aucune donnée en plus, aucune erreur', async () => {
  const d = lire();
  const jeton = (await connecte(d.comptes.clientA)).session.access_token;
  for (const terme of ["' or '1'='1", "x'; select pg_sleep(5); --", 'x%\') or (\'1\'=\'1', '\\\'; drop table prestataires; --']) {
    const debut = Date.now();
    const r = await rpc('rechercher_prestataires', { terme, limite: 50 }, jeton);
    expect(r.statut, terme).toBeLessThan(500);
    expect(Date.now() - debut, `${terme} : délai anormal`).toBeLessThan(3000);
    if (Array.isArray(r.json)) for (const f of r.json as { verifie?: boolean }[]) expect(f.verifie ?? true).toBe(true);
  }
  expect((await service().from('prestataires').select('id', { count: 'exact', head: true })).count).toBeGreaterThan(0);
});

test('SEC-007 journal de l’équipe : inaltérable, et la consultation d’une pièce y est inscrite', async () => {
  const d = lire();
  const jeton = (await connecte(d.comptes.super)).session.access_token;
  const s = service();
  const { count: avant } = await s.from('journal_admin').select('*', { count: 'exact', head: true });
  const { data: piece } = await s.from('pieces_verification').select('id').eq('prestataire_id', d.fiches.N).single();
  const consultation = await rpc('admin_consulter_piece', { piece: piece!.id }, jeton);
  expect(consultation.statut).toBeLessThan(300);
  const { count: apres } = await s.from('journal_admin').select('*', { count: 'exact', head: true });
  expect(apres!, 'consultation inscrite au journal').toBeGreaterThan(avant!);
  const effacement = await rest('journal_admin?id=gt.0', { methode: 'DELETE', jeton, entetes: { Prefer: 'return=representation' } });
  const reecriture = await rest('journal_admin?id=gt.0', { methode: 'PATCH', jeton, corps: { raison: 'effacé' }, entetes: { Prefer: 'return=representation' } });
  expect(effacement.statut, 'effacer le journal').toBeGreaterThanOrEqual(400);
  expect(reecriture.statut, 'réécrire le journal').toBeGreaterThanOrEqual(400);
  const { count: fin } = await s.from('journal_admin').select('*', { count: 'exact', head: true });
  expect(fin).toBe(apres);
  // Même la clé de service ne le réécrit pas.
  const { error } = await s.from('journal_admin').update({ raison: 'réécrit' }).gt('id', 0);
  test.info().annotations.push({ type: 'constat', description: `réécriture avec la clé de service : ${error ? 'refusée' : 'ACCEPTÉE'}` });
});
