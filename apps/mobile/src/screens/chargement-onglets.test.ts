import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { Profil } from '@presta/types';

const etat = vi.hoisted(() => ({ profil: null as Profil | null, erreurProfil: false, fiche: undefined as object | null | undefined,
  erreurFiche: false, verification: null as object | null | undefined, echecVerification: false, prestationsActives: undefined as number | undefined,
  horairesPublies: undefined as boolean | undefined, echecPreparation: false, activite: undefined as object | null | undefined, erreurActivite: false, erreurReservations: false,
  recharger: vi.fn(), rechargerProfil: vi.fn(), rechargerFiche: vi.fn(), deconnecter: vi.fn() }));
vi.mock('react-native', () => ({ View: 'View', Pressable: 'Pressable', StyleSheet: { create: (x: unknown) => x }, Alert: {}, Linking: {} ,
  FlatList: ({ ListHeaderComponent, ListEmptyComponent }: { ListHeaderComponent: React.ReactNode; ListEmptyComponent: React.ReactNode }) => createElement('Liste', {}, ListHeaderComponent, ListEmptyComponent),
}));
vi.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
vi.mock('../components', () => Object.fromEntries(['Screen', 'Typo', 'Rangee', 'Button', 'EnTete', 'PhotoProfil', 'Banniere', 'Chargement', 'EtatEchec', 'Etat', 'Segment', 'MonActivite', 'Icone'].map((n) => [n, n])));
vi.mock('../lib/miseEnPage', () => ({ useMiseEnPage: () => ({ large: false }) }));
vi.mock('../lib/tabBar', () => ({ useMargeSousTabBar: () => 104 }));
vi.mock('../navigation/hooks', () => ({ useNav: () => ({ navigate: vi.fn() }) }));
vi.mock('../lib/langue', () => ({ t: (s: string) => s, locale: () => 'fr-FR', nomLangue: () => 'Français', proposerLangues: vi.fn() }));
vi.mock('../lib/juridique', () => ({ ouvrirTexteJuridique: vi.fn() }));
vi.mock('../lib/deconnexion', () => ({ seDeconnecter: etat.deconnecter }));
vi.mock('../lib/profil', () => ({
  useProfil: () => ({ session: { user: { id: 'client', email: 'email-provisoire@example.invalid' } }, profil: etat.profil, erreur: etat.erreurProfil, recharger: etat.rechargerProfil }),
  useCoordonnees: () => ({ contact: null, recharger: etat.recharger }), useSmsActif: () => false,
}));
vi.mock('../lib/prestataire', () => ({ useMaFiche: () => ({ fiche: etat.fiche, erreur: etat.erreurFiche, recharger: etat.rechargerFiche }) }));
vi.mock('../lib/verification', () => ({ LIBELLES_STATUT_VERIFICATION: {},
  useMaVerification: () => ({ verification: etat.verification, echec: etat.echecVerification, recharger: etat.recharger }),
  useMonEquipe: () => ({ equipe: null, peut: () => false, recharger: etat.recharger }),
  useDossiersAExaminer: () => ({ dossiers: null, recharger: etat.recharger }),
}));
vi.mock('../lib/preparation', () => ({ usePreparation: () => ({ prestationsActives: etat.prestationsActives, horairesPublies: etat.horairesPublies, echec: etat.echecPreparation, recharger: etat.recharger }) }));
vi.mock('../lib/activite', () => ({ useMonActivite: () => ({ activite: etat.activite, erreur: etat.erreurActivite, recharger: etat.recharger }) }));
vi.mock('../lib/reservations', () => ({ useMesReservations: () => ({ reservations: null, erreur: etat.erreurReservations, recharger: etat.recharger }), estLePrestataire: () => false }));
vi.mock('../lib/messagerie', () => ({ interlocuteur: vi.fn() }));
vi.mock('../lib/format', () => ({ fcfa: vi.fn() }));
vi.mock('./FilScreen', () => ({ FilScreen: 'Fil' }));
import { Chargement, PhotoProfil, EtatEchec, Button, MonActivite } from '../components';
import { ProfilScreen } from './ProfilScreen';
import { ReservationsScreen } from './ReservationsScreen';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
const texte = () => JSON.stringify(rendu.toJSON());
const profil = (role = 'client') => ({ id: 'client', nom_complet: 'Nom réel', role, statut_compte: 'actif' }) as Profil;
beforeEach(() => { Object.assign(etat, { profil: null, erreurProfil: false, fiche: undefined, erreurFiche: false, verification: null, echecVerification: false,
  prestationsActives: undefined, horairesPublies: undefined, echecPreparation: false, activite: undefined, erreurActivite: false, erreurReservations: false }); vi.clearAllMocks(); });
afterEach(async () => { await act(async () => rendu?.unmount()); });

describe('premières images des onglets, sans recopier leur décision dans le test', () => {
  it('E1 : Profil attend son identité sans e-mail, avatar ni taux provisoires', async () => {
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    expect(rendu.root.findAllByType(Chargement)).toHaveLength(1);
    expect(rendu.root.findAllByType(PhotoProfil)).toHaveLength(0);
    expect(texte()).not.toContain('email-provisoire');
    expect(texte()).not.toContain('Profil complété');
    expect(texte()).not.toContain('Modifier mon profil');
    expect(texte()).toContain('Se déconnecter');
    etat.profil = profil();
    await act(async () => rendu.update(createElement(ProfilScreen)));
    expect(texte()).toContain('Nom réel');
    expect(rendu.root.findAllByType(PhotoProfil)).toHaveLength(1);
  });

  it('une erreur de profil permet de réessayer et de se déconnecter sans rester au chargement', async () => {
    etat.erreurProfil = true;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    expect(rendu.root.findAllByType(Chargement)).toHaveLength(0);
    // Un seul geste relit tout : profil et fiche ensemble (après une coupure, les deux ont échoué).
    rendu.root.findByType(EtatEchec).props.onReessayer();
    expect(etat.rechargerProfil).toHaveBeenCalledOnce();
    expect(etat.rechargerFiche).toHaveBeenCalledOnce();
    const bouton = rendu.root.findAllByType(Button).find((b) => b.props.label === 'Se déconnecter')!;
    bouton.props.onPress();
    expect(etat.deconnecter).toHaveBeenCalledWith('local');
    expect(texte()).not.toContain('email-provisoire');
  });

  it.each([undefined, null])('C3 : la fiche en erreur (%s) ne propose pas une création et offre une nouvelle lecture', async (fiche) => {
    etat.profil = profil('prestataire'); etat.erreurFiche = true; etat.fiche = fiche;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    expect(texte()).not.toContain('Créer ma fiche');
    rendu.root.findByType(EtatEchec).props.onReessayer();
    expect(etat.rechargerFiche).toHaveBeenCalledOnce();
    expect(etat.rechargerProfil).toHaveBeenCalledOnce();
  });

  it('D : un prestataire sans fiche voit sa préparation, et la fiche ne compte pas dans son profil personnel', async () => {
    etat.profil = profil('prestataire'); etat.fiche = null;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    // Les rangées portent une icône (élément React) : on lit les textes plutôt que l'arbre sérialisé.
    const ecrits = rendu.root.findAll((n) => String(n.type) === 'Typo').map((n) => [n.props.children].flat().join(''));
    const rangees = rendu.root.findAll((n) => String(n.type) === 'Rangee').map((n) => n.props.titre);
    expect(ecrits).toContain('Préparez votre activité');
    expect(rangees).toEqual(['Créer ma fiche', 'Mes prestations', 'Mes disponibilités', 'Vérification', 'Mes favoris', 'Mes litiges', 'Notifications', 'Réglages',
      'Nous contacter', 'Conditions d’utilisation', 'Politique de confidentialité', 'Mentions légales']);
    expect(rendu.root.findAllByType(Button).some((b) => b.props.label === 'Continuer : {etape}')).toBe(true);
    expect(ecrits).toContain('Profil personnel complété à {n} %');
    expect(ecrits.join(' ')).not.toContain('Fiche prestataire');
  });

  // D1 (contre-revue Codex) : fiche non vérifiée, prestations et horaires lus, dossier inconnu.
  const carte = () => ({
    detail: rendu.root.findAll((n) => String(n.type) === 'Rangee').find((n) => n.props.titre === 'Vérification')?.props.detail,
    boutons: rendu.root.findAllByType(Button).map((b) => b.props.label),
    ecrits: rendu.root.findAll((n) => String(n.type) === 'Typo').map((n) => [n.props.children].flat().join('')),
  });
  const preparee = () => { etat.profil = profil('prestataire'); etat.fiche = { id: 'f', verifie: false }; etat.prestationsActives = 1; etat.horairesPublies = true; };

  it('D1 : dossier en lecture — ni « À compléter » ni « Continuer : Vérification »', async () => {
    preparee(); etat.verification = undefined;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    const { detail, boutons } = carte();
    expect(detail).toBe('Chargement…');
    expect(boutons).not.toContain('Continuer : {etape}');
    expect(boutons).not.toContain('Réessayer');
  });

  it('D1 : lecture du dossier ratée — « Lecture impossible » et un nouvel essai qui relit tout', async () => {
    preparee(); etat.verification = undefined; etat.echecVerification = true;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    const { detail, boutons, ecrits } = carte();
    expect(detail).toBe('Lecture impossible');
    expect(ecrits).toContain('Impossible de charger ces informations.');
    expect(boutons).not.toContain('Continuer : {etape}');
    rendu.root.findAllByType(Button).find((b) => b.props.label === 'Réessayer')!.props.onPress();
    expect(etat.rechargerProfil).toHaveBeenCalledOnce();
    expect(etat.rechargerFiche).toHaveBeenCalledOnce();
    // Reprise : dossier lu, absent → l'étape redevient « À faire » et se propose.
    etat.verification = null; etat.echecVerification = false;
    await act(async () => rendu.update(createElement(ProfilScreen)));
    expect(carte().boutons).toContain('Continuer : {etape}');
    expect(carte().detail).toContain('À faire');
  });

  it('D1 : compteurs non lus après un échec — jamais « À faire » ni « … » sans fin', async () => {
    preparee(); etat.verification = null; etat.prestationsActives = undefined; etat.horairesPublies = undefined; etat.echecPreparation = true;
    await act(async () => { rendu = create(createElement(ProfilScreen)); });
    const rangees = rendu.root.findAll((n) => String(n.type) === 'Rangee').filter((n) => ['Mes prestations', 'Mes disponibilités'].includes(n.props.titre));
    expect(rangees.map((n) => n.props.detail)).toEqual(['Lecture impossible', 'Lecture impossible']);
    expect(carte().boutons).toContain('Réessayer');
    expect(carte().boutons).not.toContain('Continuer : {etape}');
  });

  it('C1 : un prestataire connu attend son activité, sans liste client', async () => {
    etat.profil = profil('prestataire');
    await act(async () => { rendu = create(createElement(ReservationsScreen)); });
    expect(rendu.root.findAllByType(MonActivite)).toHaveLength(1);
    expect(rendu.root.findAll((n) => String(n.type) === 'Liste')).toHaveLength(0);
  });

  it('C5 : sans profil ni activité à cause du réseau, la liste reste accessible avec sa propre erreur', async () => {
    etat.erreurActivite = true; etat.erreurProfil = true; etat.erreurReservations = true;
    await act(async () => { rendu = create(createElement(ReservationsScreen)); });
    expect(rendu.root.findAllByType(MonActivite)).toHaveLength(0);
    expect(rendu.root.findAll((n) => String(n.type) === 'Liste')).toHaveLength(1);
    expect(texte()).toContain('Réservations indisponibles');
  });
});
