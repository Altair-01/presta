import { expect, type Page } from '@playwright/test';
import type { Donnees } from './local';
import { codeTotp } from './totp';

export async function seConnecter(page: Page, compte: { email: string; motDePasse: string; totp?: string }, retour = '/admin') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  // Une fiche visée par son identifiant redirige vers son adresse lisible (08/10/2026).
  const fiche = /^\/prestataires\/[0-9a-f-]{36}$/.test(retour);
  await envoyerConnexion(page, compte, fiche ? /\/prestataires\/[a-z0-9-]+$/ : new RegExp(retour.replace(/[/?]/g, '\\$&')));
  // Équipe : le second facteur à l'entrée de l'administration (ANO-010).
  if (compte.totp && retour.startsWith('/admin')) await saisirCode(page, compte.totp);
}

/**
 * Remplit et envoie le formulaire de connexion, puis attend la destination. Le site de développement
 * de la CI compile la page à la première visite : cliqué avant que la page soit interactive, le
 * formulaire part en POST natif et la page se réaffiche, sans erreur (comportement voulu : rien ne
 * fuit, CLAUDE.md). On attend donc que la page soit interactive, et on renvoie une fois si rien n'a bougé.
 */
export async function envoyerConnexion(page: Page, compte: { email: string; motDePasse: string }, destination: RegExp) {
  for (let essai = 0; essai < 2; essai++) {
    // Interactive = React a pris en main le bouton (pas `networkidle` : le temps réel ne s'arrête jamais).
    await page.waitForFunction(() => {
      const bouton = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Se connecter');
      return !!bouton && Object.keys(bouton).some((cle) => cle.startsWith('__reactFiber'));
    });
    await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
    await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    try {
      await expect(page).toHaveURL(destination, { timeout: essai ? 10_000 : 15_000 });
      return;
    } catch (e) {
      // Une vraie erreur (identifiants, CAPTCHA) s'affiche : on ne renvoie pas.
      if (essai || !/\/connexion/.test(page.url()) || (await page.locator('.erreur[role="alert"]').count())) throw e;
    }
  }
}

/** Saisit le code du second facteur, et attend que l'administration s'ouvre. */
export async function saisirCode(page: Page, secret: string) {
  await page.getByLabel('Code à 6 chiffres').fill(codeTotp(secret));
  await page.getByRole('button', { name: 'Vérifier le code' }).click();
  await expect(page.getByRole('heading', { name: 'Second facteur' })).toHaveCount(0);
}

/** Les pages de l'administration et leur titre (h1), vues par un Super Admin. */
export function pagesAdmin(d: Donnees): [string, string][] {
  return [
    ['/admin', 'Tableau de bord'],
    ['/admin/reservations', 'Réservations'],
    ['/admin/paiements', 'Paiements'],
    ['/admin/utilisateurs?role=client', 'Clients'],
    ['/admin/prestataires', 'Prestataires'],
    ['/admin/equipe', 'Administrateurs'],
    ['/admin/catalogue', 'Catalogue'],
    ['/admin/catalogue?onglet=prestations', 'Catalogue'],
    ['/admin/zones', 'Zones'],
    ['/admin/avis', 'Avis'],
    ['/admin/moderation', 'Modération'],
    ['/admin/notifications', 'Notifications'],
    ['/admin/notifications?onglet=push', 'Notifications'],
    ['/admin/journal', 'Journal d’audit'],
    ['/admin/statistiques', 'Statistiques'],
    ['/admin/litiges', 'Litiges'],
    ['/admin/donnees', 'Données personnelles'],
    ['/admin/securite', 'Sécurité'],
    ['/admin/supervision', 'Supervision'],
    ['/admin/parametres', 'Paramètres'],
    [`/admin/prestataires/${d.fiche}?onglet=prestations`, d.nomFiche],
    [`/admin/utilisateurs/${d.comptes.client.id}`, `E2E client ${d.suffixe}`],
    [`/admin/reservations/${d.reservation}`, `Réservation #${d.reservation.slice(0, 8)}`],
  ];
}
