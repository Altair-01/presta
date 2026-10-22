import { test, type Browser, type BrowserContext } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lire, rpc, service, connecte, type Compte } from './outils';
import { choixCookiesFait } from '../consentement';

// Audit UX/UI du 05/10/2026 — balayage de toutes les pages, par rôle et par
// taille d'écran. Ce test mesure, il ne juge pas : le rapport
// (e2e/audit/.ux-balayage.json) liste ce qui déborde de l'écran, le texte
// coupé, les cibles tactiles trop petites, les images déformées, le texte trop
// petit, les erreurs de console et du serveur, et la densité de texte.
// UX_CAPTURES=1 : captures d'écran pleine page (e2e/audit/.ux-captures/).

type Ecran = { width: number; height: number; mobile: boolean };
const ECRANS: Record<string, Ecran> = {
  'petit-tel-320': { width: 320, height: 568, mobile: true },
  'android-360': { width: 360, height: 800, mobile: true },
  'iphone-se-375': { width: 375, height: 667, mobile: true },
  'iphone-390': { width: 390, height: 844, mobile: true },
  'grand-tel-430': { width: 430, height: 932, mobile: true },
  'tablette-768': { width: 768, height: 1024, mobile: true },
  'paysage-1024': { width: 1024, height: 768, mobile: false },
  'portable-1280': { width: 1280, height: 800, mobile: false },
  'bureau-1920': { width: 1920, height: 1080, mobile: false },
};
const TOUS = Object.keys(ECRANS);
const ESSENTIELS = ['petit-tel-320', 'iphone-390', 'tablette-768', 'portable-1280'];

type Mesure = {
  role: string;
  page: string;
  ecran: string;
  statut: number | null;
  debordement: number;
  horsEcran: string[];
  coupes: string[];
  cibles: string[];
  ciblesSous44: number;
  images: string[];
  petitTexte: string[];
  mots: number;
  longsParagraphes: string[];
  hauteurEcrans: number;
  console: string[];
  reseau: string[];
};

const resultats: Mesure[] = [];
const DOSSIER = join(__dirname, '.ux-captures');

/** Session d'un compte, ouverte une fois par le formulaire (avec le CAPTCHA d'essai). */
async function session(browser: Browser, compte: Compte): Promise<Awaited<ReturnType<BrowserContext['storageState']>>> {
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await page.goto('/connexion?retour=%2Fcompte');
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.locator('input[name=password]').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'), { timeout: 30_000 });
  const etat = await ctx.storageState();
  await ctx.close();
  return etat;
}

async function mesurer(browser: Browser, role: string, chemins: string[], ecrans: string[], etat?: Awaited<ReturnType<BrowserContext['storageState']>>) {
  for (const nomEcran of ecrans) {
    const e = ECRANS[nomEcran];
    const ctx = await browser.newContext({
      locale: 'fr-FR',
      viewport: { width: e.width, height: e.height },
      isMobile: e.mobile,
      hasTouch: e.mobile,
      deviceScaleFactor: e.mobile ? 2 : 1,
      // Session d'un rôle (choix des cookies compris), sinon visiteur au choix déjà fait.
      storageState: etat ?? choixCookiesFait,
    });
    const page = await ctx.newPage();
    let consoleErreurs: string[] = [];
    let reseau: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/font-size:0;color:transparent/.test(m.text())) consoleErreurs.push(m.text().slice(0, 140));
    });
    page.on('pageerror', (err) => consoleErreurs.push(`exception : ${err.message.slice(0, 140)}`));
    page.on('response', (r) => {
      if (r.status() >= 500 || (r.status() === 404 && r.url().includes('/_next/'))) reseau.push(`${r.status()} ${new URL(r.url()).pathname.slice(0, 80)}`);
    });
    for (const chemin of chemins) {
      consoleErreurs = [];
      reseau = [];
      const rep = await page.goto(chemin, { waitUntil: 'load' }).catch(() => null);
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
      await page.waitForTimeout(400);
      const m = await page.evaluate((mobile) => {
        const W = innerWidth;
        const visible = (el: Element) => {
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
          // Texte réservé aux lecteurs d'écran : rogné exprès.
          if (el.closest('.visuellement-cache')) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        // Un élément dans un conteneur qui défile ou rogne exprès n'est pas « hors écran ».
        const dansConteneur = (el: Element) => {
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true;
          }
          return false;
        };
        const nom = (el: Element) => {
          const c = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
          return el.tagName.toLowerCase() + (c ? `.${c}` : '');
        };
        const texte = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        const horsEcran: Element[] = [];
        const coupes: string[] = [];
        const cibles: string[] = [];
        let ciblesSous44 = 0;
        const images: string[] = [];
        const petitTexte = new Set<string>();
        const interactifs = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=checkbox], [role=radio], [role=switch]';
        for (const el of Array.from(document.querySelectorAll('body *'))) {
          if (!visible(el)) continue;
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          if (r.right > W + 1 && !dansConteneur(el)) horsEcran.push(el);
          if (el.children.length === 0 && (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && texte(el)) {
            coupes.push(`${nom(el)} « ${texte(el)} »`);
          }
          if (el.matches(interactifs)) {
            // Lien dans une phrase : la règle des cibles ne s'applique pas.
            const dansTexte = el.tagName === 'A' && s.display === 'inline' && !!el.parentElement && /\S/.test(Array.from(el.parentElement.childNodes).filter((n) => n !== el).map((n) => n.textContent).join(''));
            // Case à cocher dans son étiquette : c'est l'étiquette entière qu'on touche.
            const etiquette = (el as HTMLInputElement).labels?.[0];
            const cible = etiquette && el.matches('input[type=checkbox], input[type=radio]') ? etiquette.getBoundingClientRect() : r;
            if (mobile && !dansTexte) {
              if (cible.width < 24 || cible.height < 24) cibles.push(`${nom(el)} « ${texte(el) || el.getAttribute('aria-label') || el.getAttribute('name') || '?'} » ${Math.round(r.width)}×${Math.round(r.height)}`);
              else if (cible.width < 44 || cible.height < 44) ciblesSous44 += 1;
            }
          }
          if (el.tagName === 'IMG') {
            const img = el as HTMLImageElement;
            if (img.complete && img.naturalWidth > 0 && s.objectFit === 'fill') {
              const ecart = r.width / r.height / (img.naturalWidth / img.naturalHeight);
              if (Math.abs(ecart - 1) > 0.03) images.push(`${img.alt || img.src.slice(-40)} : ${Math.round((ecart - 1) * 100)} %`);
            }
          }
          const direct = Array.from(el.childNodes).some((n) => n.nodeType === 3 && /\S/.test(n.textContent || ''));
          if (direct && parseFloat(s.fontSize) < 12) petitTexte.add(`${nom(el)} ${s.fontSize} « ${texte(el)} »`);
        }
        // Seulement les éléments les plus extérieurs qui débordent.
        const exterieurs = horsEcran.filter((el) => !horsEcran.some((a) => a !== el && a.contains(el)));
        const zone = document.querySelector('main') ?? document.body;
        const mots = ((zone as HTMLElement).innerText.match(/\S+/g) ?? []).length;
        const longs = Array.from(zone.querySelectorAll('p, li, dd, blockquote'))
          .filter((p) => visible(p))
          .map((p) => ({ n: ((p as HTMLElement).innerText.match(/\S+/g) ?? []).length, t: (p as HTMLElement).innerText.trim().replace(/\s+/g, ' ') }))
          .filter((p) => p.n > 45)
          .map((p) => `${p.n} mots : « ${p.t.slice(0, 90)}… »`);
        return {
          debordement: document.documentElement.scrollWidth - W,
          horsEcran: exterieurs.slice(0, 8).map((el) => `${nom(el)} « ${texte(el)} » +${Math.round(el.getBoundingClientRect().right - W)} px`),
          coupes: coupes.slice(0, 8),
          cibles: cibles.slice(0, 12),
          ciblesSous44,
          images: images.slice(0, 6),
          petitTexte: Array.from(petitTexte).slice(0, 6),
          mots,
          longsParagraphes: longs.slice(0, 8),
          hauteurEcrans: Math.round((document.documentElement.scrollHeight / innerHeight) * 10) / 10,
        };
      }, e.mobile);
      resultats.push({ role, page: chemin, ecran: nomEcran, statut: rep?.status() ?? null, ...m, console: [...new Set(consoleErreurs)], reseau: [...new Set(reseau)] });
      if (process.env.UX_CAPTURES && (nomEcran === 'iphone-390' || nomEcran === 'portable-1280')) {
        mkdirSync(DOSSIER, { recursive: true });
        const fichier = `${role}${chemin.replace(/[^a-z0-9]+/gi, '_')}-${nomEcran}.png`.slice(0, 120);
        await page.screenshot({ path: join(DOSSIER, fichier), fullPage: true }).catch(() => {});
      }
    }
    await ctx.close();
  }
}

test.describe.configure({ mode: 'serial' });

test.afterAll(() => {
  writeFileSync(join(__dirname, '.ux-balayage.json'), JSON.stringify(resultats, null, 1));
});

test('UX-000 balayage : visiteur, toutes tailles d’écran', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const d = lire();
  await mesurer(browser, 'visiteur', [
    '/', '/recherche', '/recherche?q=photographe', '/categories', `/prestataires/${d.fiches.A}`, `/prestataires/${d.fiches.A}/reserver`,
    '/devenir-prestataire', '/aide', '/connexion', '/inscription', '/mot-de-passe-oublie', '/conditions', '/confidentialite', '/mentions-legales', '/page-inexistante',
  ], TOUS);
});

test('UX-001 balayage : client', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const d = lire();
  const etat = await session(browser, d.comptes.clientA);
  await mesurer(browser, 'client', [
    '/compte', '/reservations', '/messages', `/messages/${d.conversations.AA}`, '/notifications', '/favoris', '/litiges', `/litiges/${d.litigeAB}`,
    '/litiges/nouveau', `/devis/${d.reservations.AA}`, `/avis/${d.reservations.AB}`, `/prestataires/${d.fiches.B}/reserver`, '/nouveau-mot-de-passe',
  ], ESSENTIELS, etat);
});

test('UX-002 balayage : prestataire vérifié et prestataire en attente', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const d = lire();
  const { data: prestation } = await service().from('prestations').select('id').eq('prestataire_id', d.fiches.A).limit(1).maybeSingle();
  const etat = await session(browser, d.comptes.prestaA);
  await mesurer(browser, 'prestataire', [
    '/espace', '/espace/fiche', '/espace/disponibilites', '/espace/prestations', '/espace/prestations/nouvelle',
    ...(prestation ? [`/espace/prestations/${prestation.id}`] : []), '/espace/verification', '/reservations', '/messages', `/messages/${d.conversations.AA}`,
  ], ESSENTIELS, etat);
  const etatN = await session(browser, d.comptes.prestaN);
  await mesurer(browser, 'prestataire-en-attente', ['/espace', '/espace/verification', '/espace/fiche'], ['iphone-390', 'portable-1280'], etatN);
});

test('UX-003 balayage : administration (super admin), toutes les pages', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const d = lire();
  // Un signalement à examiner, comme le ferait un client.
  const { session: s } = await connecte(d.comptes.clientB);
  await rpc('signaler', { cible_type: 'prestataire', cible_id: d.fiches.A, motif: 'spam', details: 'Audit UX : signalement' }, s!.access_token);
  const { data: signalement } = await service().from('signalements').select('id').eq('cible_id', d.fiches.A).limit(1).maybeSingle();
  const etat = await session(browser, d.comptes.super);
  await mesurer(browser, 'admin', [
    '/admin', '/admin/utilisateurs', `/admin/utilisateurs/${d.comptes.clientA.id}`, '/admin/prestataires', `/admin/prestataires/${d.fiches.A}`,
    `/admin/prestataires/${d.fiches.N}`, '/admin/reservations', `/admin/reservations/${d.reservations.AA}`, '/admin/paiements', '/admin/moderation',
    ...(signalement ? [`/admin/moderation/${signalement.id}`] : []), '/admin/avis', '/admin/litiges', `/admin/litiges/${d.litigeAB}`, '/admin/catalogue',
    '/admin/zones', '/admin/notifications', '/admin/statistiques', '/admin/equipe', '/admin/journal', '/admin/donnees', '/admin/securite', '/admin/parametres',
  ], [...ESSENTIELS, 'bureau-1920'], etat);
});
