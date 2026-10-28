import { expect, test } from '@playwright/test';
import { lire } from './local';
import { pagesAdmin, seConnecter } from './aides';

/**
 * Contrôles d'accessibilité automatisables, page par page (WCAG 2.1) : langue du
 * document, un seul titre de niveau 1, repères (contenu principal, navigation
 * nommée, lien d'évitement), nom accessible de chaque champ, bouton et lien,
 * images décrites, identifiants uniques, tableaux avec en-têtes, boîtes de
 * dialogue nommées. Ne remplace pas un essai avec un lecteur d'écran.
 */
test('accessibilité : structure et noms accessibles de chaque page', async ({ page }) => {
  // Toutes les pages, compilées à la première visite par le site de développement : plus d'une
  // minute en CI (28 s en local). Le délai suit (CI du 27/10/2026).
  test.setTimeout(180_000);
  const d = lire();
  await seConnecter(page, d.comptes.super);
  for (const [adresse, titre] of pagesAdmin(d)) {
    await page.goto(adresse);
    await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const constats = await page.evaluate(() => {
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
      };
      const nom = (el: Element) => {
        const par = (el.getAttribute('aria-labelledby') ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ');
        const etiquettes = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
          ? Array.from(el.labels ?? []).map((l) => l.textContent ?? '').join(' ')
          : '';
        const texte = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') ? el.textContent : '';
        return [el.getAttribute('aria-label'), par, etiquettes, el.getAttribute('title'), texte].filter(Boolean).join(' ').trim();
      };
      const decrire = (el: Element) => el.outerHTML.slice(0, 140);
      const problemes: string[] = [];
      if (!document.documentElement.lang) problemes.push('langue du document absente');
      const h1 = Array.from(document.querySelectorAll('h1')).filter(visible);
      if (h1.length !== 1) problemes.push(`${h1.length} titres de niveau 1`);
      if (!document.querySelector('main')) problemes.push('pas de contenu principal (main)');
      if (!document.querySelector('nav[aria-label]')) problemes.push('navigation sans nom');
      if (!document.querySelector('a[href="#contenu-admin"]')) problemes.push('pas de lien d’évitement');
      for (const el of Array.from(document.querySelectorAll('input:not([type=hidden]), select, textarea')).filter(visible))
        if (!nom(el)) problemes.push(`champ sans nom : ${decrire(el)}`);
      for (const el of Array.from(document.querySelectorAll('button, a[href], [role=button], [role=tab]')).filter(visible))
        if (!nom(el)) problemes.push(`commande sans nom : ${decrire(el)}`);
      for (const el of Array.from(document.querySelectorAll('img')).filter(visible))
        if (!el.hasAttribute('alt')) problemes.push(`image sans texte de remplacement : ${decrire(el)}`);
      const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
      for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problemes.push(`identifiant en double : ${id}`);
      for (const t of Array.from(document.querySelectorAll('table')).filter(visible))
        if (!t.querySelector('th')) problemes.push(`tableau sans en-têtes : ${decrire(t)}`);
      for (const b of Array.from(document.querySelectorAll('dialog')))
        if (!b.getAttribute('aria-labelledby') && !b.getAttribute('aria-label')) problemes.push(`boîte de dialogue sans nom : ${decrire(b)}`);
      return problemes;
    });
    expect(constats, adresse).toEqual([]);
  }
});

test('accessibilité : clavier — lien d’évitement, boîte de dialogue', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/parametres');
  // Premier arrêt de tabulation d'une page chargée : le lien d'évitement, visible une fois atteint,
  // qui mène au contenu.
  await page.goto('/admin/parametres');
  await expect(page.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeVisible();
  await page.keyboard.press('Tab');
  const evitement = page.getByRole('link', { name: 'Aller au contenu' });
  await expect(evitement).toBeFocused();
  await expect(evitement).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenu-admin')).toBeFocused();

  // Une confirmation s'ouvre en boîte modale, se ferme avec Échap et rend le focus au bouton.
  const delai = page.getByLabel('Délai de réponse d’un prestataire à une demande (heures)');
  await delai.fill('40');
  const enregistrer = delai.locator('xpath=ancestor::form').getByRole('button', { name: 'Enregistrer' });
  await enregistrer.click();
  const dialogue = page.getByRole('dialog', { name: 'Modifier ce paramètre ?' });
  await expect(dialogue).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogue).toHaveCount(0);
  await expect(enregistrer).toBeFocused();
});
