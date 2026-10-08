import { expect, type Page } from '@playwright/test';
import type { Donnees } from './local';
import { codeTotp } from './totp';

export async function seConnecter(page: Page, compte: { email: string; motDePasse: string; totp?: string }, retour = '/admin') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  // Une fiche visée par son identifiant redirige vers son adresse lisible (08/10/2026).
  const fiche = /^\/prestataires\/[0-9a-f-]{36}$/.test(retour);
  await expect(page).toHaveURL(fiche ? /\/prestataires\/[a-z0-9-]+$/ : new RegExp(retour.replace(/[/?]/g, '\\$&')));
  // Équipe : le second facteur à l'entrée de l'administration (ANO-010).
  if (compte.totp && retour.startsWith('/admin')) await saisirCode(page, compte.totp);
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
