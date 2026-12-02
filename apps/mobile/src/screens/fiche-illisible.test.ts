import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

// Hors ligne, la lecture de la fiche échoue : aucun écran de l'espace prestataire ne doit rester au chargement.
const etat = vi.hoisted(() => ({ fiche: undefined as object | null | undefined, erreurFiche: true, rechargerFiche: vi.fn(), recharger: vi.fn() }));
vi.mock('react-native', () => ({ View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView', StyleSheet: { create: (x: unknown) => x, hairlineWidth: 1 },
  Alert: { alert: vi.fn() }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, Keyboard: { addListener: () => ({ remove() {} }) } }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('@react-navigation/native', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ goBack: vi.fn(), dispatch: vi.fn() }), usePreventRemove: () => {} }));
vi.mock('../components', () => Object.fromEntries(['BadgeVerifie', 'Button', 'Calendrier', 'Champ', 'Chargement', 'Chip', 'EnTete', 'Etat', 'EtatEchec', 'Icone', 'PhotoEntiere', 'Screen', 'Segment', 'Typo', 'Visionneuse'].map((n) => [n, n])));
vi.mock('../theme', () => ({ useTheme: () => ({ c: {} }), spacing: {}, radius: {}, size: {} }));
vi.mock('../lib/miseEnPage', () => ({ useMiseEnPage: () => ({ large: false, largeurContenu: () => 360 }), grille: () => ({ largeur: 320 }) }));
vi.mock('../lib/langue', () => ({ t: (s: string) => s, tc: (s: string) => s, locale: () => 'fr-FR' }));
vi.mock('../lib/prestataire', () => ({ useMaFiche: () => ({ fiche: etat.fiche, erreur: etat.erreurFiche, recharger: etat.rechargerFiche, uid: 'p' }) }));
vi.mock('../lib/prestations', () => ({ usePrestations: () => ({ prestations: undefined, echec: false, recharger: etat.recharger }),
  gabaritDuMetier: vi.fn(), prixAffiche: vi.fn(), dureeAffichee: vi.fn(), LIBELLES_MECANIQUE: {}, LIBELLES_FORME: {}, LIBELLES_REGLE: {} }));
vi.mock('../lib/verification', () => ({ useMaVerification: () => ({ verification: undefined, pieces: [], echec: false, recharger: etat.recharger }),
  useMonEntreprise: () => ({ entreprise: undefined, recharger: vi.fn() }), LIBELLES_STATUT_VERIFICATION: {}, PIECES: [], NATURES_PIECE: [], PIECES_MAX: 10,
  TAILLE_MAX_PIECE: 1, BUCKET_VERIFICATION: 'v', dossierModifiable: () => true, ajouterPiece: vi.fn(), consulterPiece: vi.fn(), retirerPiece: vi.fn(),
  soumettreVerification: vi.fn(), declarerEntreprise: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: () => { throw new Error('aucune requête attendue'); } } }));
vi.mock('../lib/abandon', () => ({ useConfirmerAbandon: () => vi.fn(), memeSaisie: () => true }));
vi.mock('../lib/clavier', () => ({ useMargeClavier: () => 0 }));
vi.mock('../lib/pieceJointe', () => ({ useUrlSignee: () => null }));
vi.mock('../lib/image', () => ({ choisirImages: vi.fn(), demanderSourceImage: vi.fn() }));
vi.mock('../lib/document', () => ({ choisirPdf: vi.fn(), estPdf: vi.fn(), ouvrirDocument: vi.fn() }));
vi.mock('../lib/calendrier', () => ({ hhmm: vi.fn(), heureLisible: vi.fn(), iso: vi.fn(), useCalendrier: () => ({ jours: [], charge: false }) }));
vi.mock('../lib/format', () => ({ dateCourte: vi.fn() }));
vi.mock('../lib/catalogue', () => ({ useCatalogue: () => ({ familles: [] }), sansAccent: (s: string) => s }));
vi.mock('../lib/regions', () => ({ useRegions: () => [] }));
vi.mock('../lib/photos', () => ({ envoyerPhoto: vi.fn(), supprimerPhotos: vi.fn(), PHOTOS_MAX: 10 }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
beforeEach(() => { Object.assign(etat, { fiche: undefined, erreurFiche: true }); vi.clearAllMocks(); });
afterEach(async () => { await act(async () => rendu?.unmount()); });

const ECRANS = {
  MesPrestations: async () => (await import('./MesPrestationsScreen')).MesPrestationsScreen,
  Verification: async () => (await import('./VerificationScreen')).VerificationScreen,
  MesDisponibilites: async () => (await import('./MesDisponibilitesScreen')).MesDisponibilitesScreen,
  MaFiche: async () => (await import('./MaFicheScreen')).MaFicheScreen,
  Prestation: async () => (await import('./PrestationScreen')).PrestationScreen,
};
const props = { navigation: { navigate: vi.fn(), goBack: vi.fn(), setOptions: vi.fn() }, route: { params: { prestationId: undefined } } };

describe('fiche illisible : un échec, jamais un chargement sans fin', () => {
  it.each(Object.keys(ECRANS))('%s', async (nom) => {
    const Ecran = await ECRANS[nom as keyof typeof ECRANS]();
    await act(async () => { rendu = create(createElement(Ecran as never, props as never)); });
    expect(rendu.root.findAll((n) => String(n.type) === 'Chargement')).toHaveLength(0);
    const echec = rendu.root.findAll((n) => String(n.type) === 'EtatEchec');
    expect(echec).toHaveLength(1);
    await act(async () => echec[0].props.onReessayer());
    expect(etat.rechargerFiche).toHaveBeenCalledOnce();
  });

  it('fiche en cours de lecture, sans échec : le chargement reste affiché', async () => {
    etat.erreurFiche = false;
    const Ecran = await ECRANS.MesPrestations();
    await act(async () => { rendu = create(createElement(Ecran as never, props as never)); });
    expect(rendu.root.findAll((n) => String(n.type) === 'Chargement')).toHaveLength(1);
  });
});
