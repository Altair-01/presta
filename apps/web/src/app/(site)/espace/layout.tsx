import { redirect } from 'next/navigation';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';

/**
 * Espace prestataire. Sans session : la connexion, avec retour ici. Un compte
 * client va sur « Devenir prestataire », qui lui explique comment proposer ses
 * services (la base refuse de toute façon qu'un client crée une fiche).
 */
export default async function EspacePrestataire({ children }: { children: React.ReactNode }) {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/espace');
  if (moi.role !== 'prestataire') redirect('/devenir-prestataire');
  return children;
}
