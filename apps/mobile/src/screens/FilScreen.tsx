import { contexteFil } from '../lib/contexte-fil';
import { presDuBas } from '../lib/pagination-fil';
import { useLectureFil } from '../lib/lecture-fil';
import { useBrouillonFil } from '../lib/useBrouillonFil';
import { apresEnvoiBrouillonFil } from '../lib/brouillons-fil';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  AppState,
  Platform,
  Alert,
  StyleSheet,
  FlatList,
  View,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import { demandeDepassee } from '@presta/schemas';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Icone, Button, EnTete, BoutonIcone, PastilleStatut, Chargement, EtatEchec, PhotoEntiere, Visionneuse, useSignalement, Historique, Report } from '../components';
import { useMargeSousTabBar } from '../lib/tabBar';
import { useBloqueParMoi } from '../lib/blocages';
import { radius, size, spacing, typeScale, useTheme } from '../theme';
import { useFil, interlocuteur, chargerConversation, conversationDeReservation, type ConversationListee, texteMessage } from '../lib/messagerie';
import {
  chargerReservationsDe,
  useAdresse,
  natureDemande,
  momentDemande,
  repondreDemande,
  confirmerDeclaration,
  declarerTerminee,
  confirmerConfirmation,
  confirmerPrestation,
  echeanceLue,
  libelleSerie,
  annulerDemande,
  confirmerAnnulation,
  annulableParLeClient,
  type ReservationListee,
} from '../lib/reservations';
import { fcfa } from '../lib/format';
import { useMargeClavier } from '../lib/clavier';
import { choisirPiecesJointes, envoyerPieceJointe, useUrlSignee } from '../lib/pieceJointe';
import { ouvrirDocument } from '../lib/document';
import type { Message, Proposition } from '@presta/types';
import { usePropositions, estExpiree, libelleStatutDevis, repondreDevis } from '../lib/propositions';
import type { RootStackParamList } from '../navigation/types';
import { locale, t, tm, tc } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Fil'> & {
  /** Ouvert dans le panneau de droite de Messages (tablette) : sous la tab bar, sans retour. */
  integre?: boolean;
};

/** Largeur d'une pièce jointe dans le fil. */
const LARGEUR_PIECE = 240;

/**
 * Premier message du fil : la demande elle-même, affichée en carte à partir
 * des champs de la réservation plutôt que du texte brut.
 */
function CarteDemande({
  reservation: r,
  horodatage,
  pourLeClient,
  uid,
  onChange,
  garderPosition,
  toutes,
}: {
  reservation: ReservationListee;
  horodatage: string;
  pourLeClient: boolean;
  uid?: string;
  onChange: () => void;
  /** Avant un changement de hauteur voulu (historique ouvert) : le fil ne saute pas en bas. */
  garderPosition?: () => void;
  /** Les réservations du fil, pour reconnaître la tête d'une série (D2). */
  toutes?: ReservationListee[];
}) {
  const { c } = useTheme();
  const adresse = useAdresse(r.id, r.statut);
  const [annulation, setAnnulation] = useState<{ encours: boolean; erreur?: string }>({ encours: false });

  // Tant que le prestataire n'a pas répondu, le client peut retirer sa demande.
  async function annuler() {
    if (!(await confirmerAnnulation(r))) return;
    setAnnulation({ encours: true });
    const erreur = await annulerDemande(r.id);
    setAnnulation({ encours: false, erreur: erreur ?? undefined });
    onChange();
  }
  // La demande est figée à l'envoi : on lit ce qui a été demandé, pas la
  // prestation telle qu'elle est devenue depuis.
  const reponses = (r.reponses_libellees ?? []) as { libelle: string; valeur: string }[];
  const options = (r.options_choisies ?? []) as { libelle: string; quantite: number }[];

  const titre = natureDemande(r);
  const moment: [string, string] = [r.urgence ? t('Quand') : r.hors_calendrier ? t('Livraison') : t('Créneau'), momentDemande(r)];

  const estimation =
    r.estimation_fcfa !== null
      ? r.estimation_max_fcfa !== null
        ? t('{min} à {max}', { min: r.estimation_fcfa.toLocaleString(locale()).replace(/[\u202f\u00a0]/g, ' '), max: fcfa(r.estimation_max_fcfa) })
        : fcfa(r.estimation_fcfa)
      : null;

  const lignes: [string, string][] = [
    ...(r.prestation_titre ? [[t('Prestation'), tc(r.prestation_titre)] as [string, string]] : []),
    moment,
    ...(libelleSerie(r.serie_frequence, r.serie_occurrences)
      ? [[t('Répétition'), libelleSerie(r.serie_frequence, r.serie_occurrences)!] as [string, string]]
      : []),
    // Questions et réponses du modèle de métier, dans la langue de l'interface.
    ...reponses.map((x) => [tm(x.libelle), tm(x.valeur)] as [string, string]),
    // Lieu (D4) : la zone dès la demande ; l'adresse précise si on peut la lire, sinon la mention
    // qu'elle viendra à la confirmation. Une demande d'avant le 28/10 n'a que `lieu`.
    ...(r.zone ? [[t('Quartier'), r.zone] as [string, string]] : []),
    ...(adresse
      ? [[t('Adresse'), adresse] as [string, string]]
      : !r.zone && r.lieu
        ? [[t('Lieu'), r.lieu] as [string, string]]
        : !pourLeClient && r.statut === 'en_attente'
          ? [[t('Adresse'), t('communiquée à la confirmation')] as [string, string]]
          : []),
    ...(!r.prestation_titre && r.nb_personnes ? [[t('Personnes'), String(r.nb_personnes)] as [string, string]] : []),
    ...(r.quantite ? [[t('Quantité'), String(r.quantite)] as [string, string]] : []),
    ...(options.length
      ? [[t('Options'), options.map((o) => (o.quantite > 1 ? `${tm(o.libelle)} × ${o.quantite}` : tm(o.libelle))).join(', ')] as [string, string]]
      : []),
    ...(estimation
      ? [[t('Estimation'), r.serie_occurrences ? t('{prix} par date', { prix: estimation }) : estimation] as [string, string]]
      : []),
  ];
  return (
    <View style={[styles.demande, { backgroundColor: c.surface, borderColor: c.bordure }]}>
      <View style={styles.demandeTitre}>
        <Icone nom="calendar-outline" taille={18} couleur={c.laitonTexte} />
        <Typo niveau="headline">{titre}</Typo>
      </View>
      {lignes.map(([libelle, valeur], i) => (
        <View key={`${i}-${libelle}`} style={styles.demandeLigne}>
          <Typo niveau="footnote" ton="secondaire" style={styles.demandeLibelle}>
            {libelle}
          </Typo>
          <Typo niveau="subheadline" chiffres style={styles.plein}>
            {valeur}
          </Typo>
        </View>
      ))}
      {r.message ? (
        <Typo niveau="body" style={styles.demandeMessage}>
          {r.message}
        </Typo>
      ) : null}
      <Typo niveau="caption1" ton="tertiaire" chiffres>
        {t('Envoyée le {date}', { date: new Date(horodatage).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}
        {pourLeClient && r.vue_le && r.statut === 'en_attente' ? t(' · Vue par le prestataire') : ''}
      </Typo>
      {pourLeClient && annulableParLeClient(r, uid, toutes) ? (
        <Button
          variante="discret"
          compact
          icone="close-circle-outline"
          label={t('Annuler ma demande')}
          loading={annulation.encours}
          onPress={annuler}
        />
      ) : null}
      {annulation.erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {annulation.erreur}
        </Typo>
      ) : null}
      <Report r={r} uid={uid} onChange={onChange} />
      <Historique reservationId={r.id} avantChangement={garderPosition} />
    </View>
  );
}


/**
 * Pièce jointe d'un message, montrée entière. Le bucket est privé : on
 * demande une URL signée, valable une heure, plutôt que d'exposer un lien
 * permanent. Une photo s'ouvre en grand, un document dans le navigateur
 * intégré. `onLongPress` garde le signalement du message.
 */
function PieceJointe({ message, onLongPress }: { message: Message; onLongPress?: () => void }) {
  const { c } = useTheme();
  const url = useUrlSignee(message.media_chemin);
  const lecteur = useVideoPlayer(message.media_type === 'video' ? url : null);
  const { videoTrack } = useEvent(lecteur, 'videoTrackChange', { videoTrack: lecteur.videoTrack });
  const [enGrand, setEnGrand] = useState(false);

  if (!url) {
    return (
      <View style={[styles.media, styles.mediaVide, { backgroundColor: c.surfaceAlt }]}>
        <ActivityIndicator color={c.laitonTexte} />
      </View>
    );
  }

  if (message.media_type === 'document') {
    const nom = message.contenu || t('Document PDF');
    return (
      <Pressable
        onPress={() => ouvrirDocument(url)}
        onLongPress={onLongPress}
        accessibilityRole="button"
        accessibilityLabel={t('Ouvrir le document {nom}', { nom })}
        style={styles.document}
      >
        <View style={[styles.documentIcone, { backgroundColor: c.surfaceAlt }]}>
          <Icone nom="document-text-outline" taille={24} couleur={c.laitonTexte} />
        </View>
        <View style={styles.plein}>
          <Typo niveau="subheadline" numberOfLines={2}>
            {nom}
          </Typo>
          <Typo niveau="caption1" ton="tertiaire">
            {t('PDF · toucher pour ouvrir')}
          </Typo>
        </View>
      </Pressable>
    );
  }

  if (message.media_type === 'video') {
    // Le cadre prend les proportions de la vidéo dès qu'on les connaît.
    const { width = 0, height = 0 } = videoTrack?.size ?? {};
    const ratio = width && height ? Math.min(1.8, Math.max(0.75, width / height)) : 4 / 3;
    return (
      <VideoView
        player={lecteur}
        style={[styles.video, { aspectRatio: ratio }]}
        nativeControls
        contentFit="contain"
        accessibilityLabel={t('Vidéo envoyée dans la conversation')}
      />
    );
  }

  return (
    <>
      <PhotoEntiere
        uri={url}
        largeurMax={LARGEUR_PIECE}
        hauteurMax={300}
        onPress={() => setEnGrand(true)}
        onLongPress={onLongPress}
        libelle={t('Photo envoyée dans la conversation, voir en grand')}
      />
      <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
    </>
  );
}

/**
 * Un devis dans le fil. Le client y répond ; tant qu'il attend, le prestataire
 * peut le remplacer depuis la barre de réponse.
 */
function CarteDevis({
  proposition: p,
  horodatage,
  pourLeClient,
  principale = 'primaire',
}: {
  proposition: Proposition;
  horodatage: string;
  pourLeClient: boolean;
  principale?: 'primaire' | 'secondaire';
}) {
  const { c } = useTheme();
  const [reponse, setReponse] = useState<{ encours: 'oui' | 'non' | null; erreur?: string }>({ encours: null });
  const ouvert = p.statut === 'envoyee' && !estExpiree(p);

  async function repondre(accepter: boolean) {
    setReponse({ encours: accepter ? 'oui' : 'non' });
    const erreur = await repondreDevis(p.id, accepter);
    // Le fil recharge le devis : un message de réponse vient d'y être écrit.
    setReponse({ encours: null, erreur: erreur ?? undefined });
  }

  return (
    <View
      style={[
        styles.demande,
        { backgroundColor: c.surface, borderColor: c.bordure, opacity: ouvert || p.statut === 'acceptee' ? 1 : 0.7 },
      ]}
    >
      <View style={styles.demandeTitre}>
        <Icone nom="document-text-outline" taille={18} couleur={c.laitonTexte} />
        <Typo niveau="headline" style={styles.plein}>
          {t('Devis')}</Typo>
        <Typo niveau="footnote" ton={p.statut === 'acceptee' ? 'laiton' : 'secondaire'}>
          {libelleStatutDevis(p)}
        </Typo>
      </View>
      {p.lignes.map((l, i) => (
        <View key={i} style={styles.demandeLigne}>
          <Typo niveau="subheadline" style={styles.plein}>
            {l.libelle}
          </Typo>
          <Typo niveau="subheadline" chiffres>
            {fcfa(l.montant_fcfa)}
          </Typo>
        </View>
      ))}
      <View style={[styles.demandeLigne, styles.total, { borderTopColor: c.separateur }]}>
        <Typo niveau="headline" style={styles.plein}>
          {t('Total')}</Typo>
        <Typo niveau="headline" ton="laiton" chiffres>
          {fcfa(p.total_fcfa)}
        </Typo>
      </View>
      {p.message ? (
        <Typo niveau="body" style={styles.demandeMessage}>
          {p.message}
        </Typo>
      ) : null}
      <Typo niveau="caption1" ton="tertiaire" chiffres>
        {t('Envoyé le {date}', { date: new Date(horodatage).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}
        {p.statut === 'envoyee'
          ? t(' · valable jusqu’au {date}', { date: new Date(p.valable_jusqu_au).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) })
          : ''}
      </Typo>
      {reponse.erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {reponse.erreur}
        </Typo>
      ) : null}
      {pourLeClient && ouvert ? (
        <View style={styles.actions}>
          <View style={styles.plein}>
            <Button
              variante={principale}
              label={t('Accepter')}
              icone="checkmark-circle-outline"
              loading={reponse.encours === 'oui'}
              disabled={reponse.encours !== null}
              onPress={() => repondre(true)}
            />
          </View>
          <View style={styles.plein}>
            <Button
              variante="secondaire"
              label={t('Refuser')}
              loading={reponse.encours === 'non'}
              disabled={reponse.encours !== null}
              onPress={() => repondre(false)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function JourDuFil({ date, precedente, children }: { date: string; precedente?: string; children: ReactNode }) {
  const jour = new Date(date);
  const separer = !precedente || jour.toDateString() !== new Date(precedente).toDateString();
  const maintenant = new Date();
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  const libelle = jour.toDateString() === maintenant.toDateString() ? t('Aujourd’hui')
    : jour.toDateString() === hier.toDateString() ? t('Hier')
      : jour.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', ...(jour.getFullYear() !== maintenant.getFullYear() ? { year: 'numeric' } : {}) });
  return <View>{separer ? <Typo niveau="caption1" ton="secondaire" centre style={styles.jour}>{libelle}</Typo> : null}{children}</View>;
}

export function FilScreen({ route, navigation, integre }: Props) {
  const params = route.params;
  const { c } = useTheme();
  // Intégré à un écran racine (iPad), l'onglet actif porte déjà la couleur d'action : les actions passent en secondaire.
  const principale = integre ? ('secondaire' as const) : ('primaire' as const);
  const insets = useSafeAreaInsets();
  // Venu d'une notification ou d'une réservation : on retrouve la conversation.
  const [conversationId, setConversationId] = useState<string | null>(
    'conversationId' in params ? params.conversationId : null,
  );
  const [conversation, setConversation] = useState<ConversationListee | null>(null);
  const [reservations, setReservations] = useState<ReservationListee[]>([]);
  const { messages, envoyer, uid, plusAnciens, toutCharge, enCours: chargementAnciens, echec, recharger: rechargerFil, marquerLus } = useFil(conversationId);
  const { viewabilityConfigCallbackPairs, visibles } = useLectureFil(marquerLus);
  const [auBas, setAuBas] = useState(true);
  const dernierVisible = (messages ?? []).reduce((dernier, message, index) => visibles.includes(message.id) ? index : dernier, -1);
  const nouveaux = (messages ?? []).slice(dernierVisible + 1).filter((m) => m.auteur_id !== uid && !m.lu_le).length;
  // Des messages précédents ajoutés en haut : la vue reste où elle est.
  const suivreBas = useRef(true);
  const gesteEnCours = useRef(false);
  const garderPosition = () => { suivreBas.current = false; setAuBas(false); };
  const suivrePosition = (position: Parameters<typeof presDuBas>[0]) => {
    const pres = presDuBas(position);
    suivreBas.current = pres;
    setAuBas(pres);
  };
  // Ouvert sur des messages non lus : le premier en haut de l'écran, sous un
  // séparateur, plutôt que le bas du fil, où ceux du dessus resteraient non lus.
  const [nonLuInitial, setNonLuInitial] = useState<{ fil: string | null; id: string | null } | null>(null);
  const aPlacer = useRef(false);
  const essaisPlacement = useRef(0);
  if (messages && uid && nonLuInitial?.fil !== conversationId) {
    setNonLuInitial({ fil: conversationId, id: messages.find((m) => m.auteur_id !== uid && !m.lu_le)?.id ?? null });
  }
  // Avant les événements de mise en page de la liste, qui descendraient au bas.
  useLayoutEffect(() => {
    aPlacer.current = !!nonLuInitial?.id;
    essaisPlacement.current = 0;
    if (nonLuInitial?.id) suivreBas.current = false;
  }, [nonLuInitial]);
  const allerAuMessage = (index: number) => {
    liste.current?.scrollToIndex({ index, viewPosition: 0, animated: false });
    // Un saut sans geste ne relance pas toujours le calcul de ce qui est visible.
    setTimeout(() => liste.current?.recordInteraction(), 120);
  };
  // Après un saut, le suivi du bas est coupé : si le dernier message était en vue,
  // celui qui arrive y reste, comme avant.
  const visiblesCourants = useRef(visibles);
  useEffect(() => { visiblesCourants.current = visibles; }, [visibles]);
  const dernierId = messages?.[messages.length - 1]?.id;
  const dernierPrecedent = useRef(dernierId);
  useEffect(() => {
    const avant = dernierPrecedent.current;
    dernierPrecedent.current = dernierId;
    if (!avant || !dernierId || avant === dernierId || suivreBas.current || gesteEnCours.current) return;
    if (!visiblesCourants.current.includes(avant)) return;
    suivreBas.current = true;
    setAuBas(true);
    requestAnimationFrame(() => liste.current?.scrollToEnd({ animated: false }));
  }, [dernierId]);
  const descendreSiSuivi = () => {
    if (aPlacer.current) {
      aPlacer.current = false;
      const index = (messages ?? []).findIndex((m) => m.id === nonLuInitial?.id);
      if (index >= 0) {
        setAuBas(false);
        requestAnimationFrame(() => allerAuMessage(index));
      }
      return;
    }
    if (!suivreBas.current || gesteEnCours.current) return;
    requestAnimationFrame(() => {
      if (suivreBas.current && !gesteEnCours.current) liste.current?.scrollToEnd({ animated: false });
    });
  };
  const [saisie, setSaisie] = useBrouillonFil(uid, conversationId);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [reponse, setReponse] = useState<{ encours: boolean; erreur?: string }>({ encours: false });
  const [envoiPiece, setEnvoiPiece] = useState(false);
  const liste = useRef<FlatList>(null);
  const signalement = useSignalement();
  const proposerSignalement = (id: string) =>
    Alert.alert(t('Signaler ce message ?'), t('Seul ce message sera transmis à l’équipe, pas la conversation.'), [
      { text: t('Annuler'), style: 'cancel' },
      { text: t('Signaler'), style: 'destructive', onPress: () => signalement.ouvrir('message', id) },
    ]);
  const margeTabBar = useMargeSousTabBar();
  const margeClavier = useMargeClavier(integre ? margeTabBar : insets.bottom);

  const reservationChoisie = 'reservationId' in params ? params.reservationId : undefined;
  const conversationChoisie = 'conversationId' in params ? params.conversationId : undefined;
  useEffect(() => {
    let actif = true;
    if (conversationChoisie) setConversationId(conversationChoisie);
    else {
      setConversationId(null);
      if (reservationChoisie) conversationDeReservation(reservationChoisie).then((id) => { if (actif) setConversationId(id); });
    }
    return () => { actif = false; };
  }, [conversationChoisie, reservationChoisie]);

  // Demande, devis, réponse au devis : tout s'écrit dans le fil. Un message de
  // plus, c'est peut-être une réservation ou un devis qui a changé.
  const nbMessages = messages?.length ?? 0;
  const chargementFil = messages === null;
  useEffect(() => {
    if (chargementFil) { suivreBas.current = true; gesteEnCours.current = false; setNonLuInitial(null); setAuBas(true); }
  }, [chargementFil]);
  const recharger = useCallback(() => {
    if (!conversationId) return;
    chargerConversation(conversationId).then(setConversation);
    chargerReservationsDe(conversationId).then(setReservations);
  }, [conversationId]);
  useEffect(recharger, [recharger, nbMessages]);
  const { propositions, recharger: rechargerPropositions } = usePropositions(
    reservations.map((r) => r.id),
    nbMessages,
  );
  // Le temps réel peut être interrompu en arrière-plan : relire le fil et
  // ses états métier au retour, même si le nombre de messages reste identique.
  useFocusEffect(
    useCallback(() => {
      const actualiser = () => {
        rechargerFil();
        recharger();
        rechargerPropositions();
      };
      actualiser();
      let dernierEtat = AppState.currentState;
      const abonnement = AppState.addEventListener('change', (etat) => {
        const retour = etat === 'active' && dernierEtat !== 'active';
        dernierEtat = etat;
        if (retour) actualiser();
      });
      return () => abonnement.remove();
    }, [rechargerFil, recharger, rechargerPropositions]),
  );
  const parProposition = new Map(propositions.map((p) => [p.id, p]));

  const parId = new Map(reservations.map((r) => [r.id, r]));
  const { courante, enCours, aRepondre, aValider, aCloturer, declaree, contestee } = contexteFil(
    reservations, uid, 'reservationId' in params ? params.reservationId : undefined,
  );
  const devisEnAttente = aRepondre
    ? propositions.find((p) => p.reservation_id === aRepondre.id && p.statut === 'envoyee' && !estExpiree(p)) ?? null
    : null;
  // Sur devis, on ne confirme pas sans avoir chiffré.
  const surDevis = aRepondre?.prestation_mecanique === 'devis';
  // Créneau déjà commencé : le serveur refuserait la confirmation (27/10/2026). Reste « Refuser ».
  const depassee = aRepondre ? demandeDepassee(aRepondre) : false;
  // Le jour venu, le prestataire déclare la prestation terminée ; le client la
  // confirme, ou signale un problème (docs/cloture/analyse.md).
  const jeSuisClient = !!conversation && conversation.client_id === uid;
  // L'autre personne de la conversation, que l'on peut bloquer.
  const autre = conversation ? (jeSuisClient ? conversation.prestataire?.profil_id : conversation.client_id) : null;
  const blocage = useBloqueParMoi(autre);
  const nomAutre = conversation ? interlocuteur(conversation, uid) : '';
  const changerBlocage = (bloquer: boolean) =>
    blocage.changer(bloquer).then((ok) => {
      if (!ok) Alert.alert(t('Action non enregistrée'), t('Vérifiez votre connexion, puis réessayez.'));
    });
  const options = () =>
    Alert.alert(nomAutre, undefined, [
      blocage.bloque
        ? { text: t('Débloquer'), onPress: () => void changerBlocage(false) }
        : {
            text: t('Bloquer'),
            style: 'destructive',
            onPress: () =>
              Alert.alert(
                t('Bloquer {nom} ?', { nom: nomAutre }),
                t('Vous ne recevrez plus ses messages ni ses demandes, et vous ne pourrez plus lui écrire. Vous pourrez le débloquer depuis Réglages, « Personnes bloquées ».'),
                [
                  { text: t('Annuler'), style: 'cancel' },
                  { text: t('Bloquer'), style: 'destructive', onPress: () => void changerBlocage(true) },
                ],
              ),
          },
      { text: t('Annuler'), style: 'cancel' },
    ]);

  async function repondre(statut: 'confirmee' | 'refusee') {
    if (!aRepondre) return;
    setReponse({ encours: true });
    const erreur = await repondreDemande(aRepondre.id, statut);
    setReponse({ encours: false, erreur: erreur ?? undefined });
    if (!erreur) recharger();
  }

  async function cloturer() {
    if (!aCloturer || !(await confirmerDeclaration())) return;
    setReponse({ encours: true });
    const erreur = await declarerTerminee(aCloturer.id);
    setReponse({ encours: false, erreur: erreur ?? undefined });
    if (!erreur) recharger();
  }

  async function valider() {
    if (!aValider || !(await confirmerConfirmation(aValider))) return;
    setReponse({ encours: true });
    const erreur = await confirmerPrestation(aValider.id);
    setReponse({ encours: false, erreur: erreur ?? undefined });
    if (!erreur) recharger();
  }
  const dernierDeMoi = [...(messages ?? [])].reverse().find((m) => m.auteur_id === uid);

  async function joindre() {
    if (!uid || !conversationId) return;
    const choix = await choisirPiecesJointes();
    if (!Array.isArray(choix)) return setErreur(choix.erreur);
    if (!choix.length) return;
    suivreBas.current = true;
    setEnvoiPiece(true);
    setErreur(null);
    // Plusieurs photos choisies ensemble : un message chacune, dans l'ordre.
    for (const piece of choix) {
      const probleme = await envoyerPieceJointe(piece, conversationId, uid);
      if (probleme) {
        setErreur(probleme);
        break;
      }
    }
    setEnvoiPiece(false);
  }

  async function soumettre() {
    suivreBas.current = true;
    setEnvoi(true);
    const envoye = saisie;
    // Ce qui est tapé pendant l'envoi reste dans le brouillon de ce fil, sauf déconnexion entre-temps.
    const finir = uid && conversationId ? apresEnvoiBrouillonFil(uid, conversationId) : null;
    const probleme = await envoyer(envoye);
    setEnvoi(false);
    setErreur(probleme);
    if (!probleme) finir?.(envoye);
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <View style={[styles.entete, { borderBottomColor: c.separateur }]}>
          <EnTete
            compact
            sansRetour={integre}
            titre={conversation ? interlocuteur(conversation, uid) : '…'}
            sousTitre={
              conversation
                ? [!reservationChoisie && reservations.length > 1 ? t('{nombre} réservations', { nombre: reservations.length }) : courante ? momentDemande(courante) : null, conversation.categorie].filter(Boolean).join(' · ')
                : undefined
            }
            droite={
              conversation ? (
                <View style={styles.actionsEntete}>
                  {/* Rien en cours : le client réserve sans quitter la conversation. */}
                  {jeSuisClient && !enCours && !blocage.bloque ? (
                    <Button
                      compact
                      variante="secondaire"
                      label={t('Réserver')}
                      onPress={() => navigation.navigate('Demande', { prestataireId: conversation.prestataire_id })}
                    />
                  ) : null}
                  <BoutonIcone icone="ellipsis-horizontal" libelle={t('Options de la conversation')} onPress={options} />
                </View>
              ) : undefined
            }
          />
          {courante && (reservationChoisie || reservations.length === 1) ? <PastilleStatut statut={courante.statut} /> : null}
        </View>

        {echec ? (
          <EtatEchec onReessayer={rechargerFil} />
        ) : messages === null ? (
          <Chargement />
        ) : (
          <FlatList
            ref={liste}
            data={messages}
            viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
            // Message pas encore rendu (hauteurs variables) : s'en approcher, puis réessayer.
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              liste.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
              if (essaisPlacement.current++ < 5) setTimeout(() => allerAuMessage(index), 80);
            }}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.messages}
            // La lecture et la pagination désactivent durablement le suivi du bas,
            // y compris pendant les changements de hauteur successifs des cartes.
            onContentSizeChange={descendreSiSuivi}
            onScrollBeginDrag={() => { gesteEnCours.current = true; suivreBas.current = false; }}
            onScrollEndDrag={({ nativeEvent }) => { gesteEnCours.current = false; suivrePosition(nativeEvent); }}
            onMomentumScrollBegin={() => { gesteEnCours.current = true; }}
            onMomentumScrollEnd={({ nativeEvent }) => { gesteEnCours.current = false; suivrePosition(nativeEvent); }}
            maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            ListHeaderComponent={
              !toutCharge && messages.length ? (
                <Button
                  variante="discret"
                  label={t('Messages précédents')}
                  loading={chargementAnciens}
                  onPress={() => {
                    garderPosition();
                    plusAnciens();
                  }}
                />
              ) : null
            }
            // La barre de réponse apparaît ou disparaît : le dernier message reste en vue.
            onLayout={descendreSiSuivi}
            ListEmptyComponent={
              <Typo niveau="subheadline" ton="tertiaire" centre style={styles.vide}>
                {t('Posez vos questions avant de réserver : disponibilités, tarif, lieu.')}</Typo>
            }
            renderItem={({ item, index }) => {
              const dater = (contenu: ReactNode) => (
                <JourDuFil date={item.created_at} precedente={messages[index - 1]?.created_at}>
                  {item.id === nonLuInitial?.id ? (
                    <View style={styles.separateurNonLus} accessibilityRole="header">
                      <View style={[styles.trait, { backgroundColor: c.accent }]} />
                      <Typo niveau="caption1" couleur={c.accent}>{t('Nouveaux messages')}</Typo>
                      <View style={[styles.trait, { backgroundColor: c.accent }]} />
                    </View>
                  ) : null}
                  {contenu}
                </JourDuFil>
              );
              if (item.type === 'demande') {
                const demandee = item.reservation_id ? parId.get(item.reservation_id) : undefined;
                return demandee ? dater(
                  <CarteDemande
                    reservation={demandee}
                    horodatage={item.created_at}
                    pourLeClient={jeSuisClient}
                    uid={uid}
                    onChange={recharger}
                    garderPosition={() => {
                      garderPosition();
                    }}
                    toutes={reservations}
                  />
                ) : null;
              }
              if (item.type === 'proposition') {
                const devis = item.proposition_id ? parProposition.get(item.proposition_id) : undefined;
                if (devis) {
                  return dater(<CarteDevis proposition={devis} horodatage={item.created_at} pourLeClient={jeSuisClient} principale={principale} />);
                }
                // Devis pas encore chargé : son texte le résume, comme dans les versions précédentes.
              }
              const deMoi = item.auteur_id === uid;
              return dater(
                <View style={[styles.rangee, deMoi && styles.rangeeMoi]}>
                  <Pressable
                    // Appui long sur un message reçu : le signaler (ce message seul part à l'équipe).
                    onLongPress={deMoi ? undefined : () => proposerSignalement(item.id)}
                    accessibilityHint={deMoi ? undefined : t('Appui long pour signaler ce message')}
                    style={[
                      styles.bulle,
                      item.type === 'media' && styles.bullePiece,
                      { backgroundColor: deMoi ? c.surfaceHaute : c.surface },
                      deMoi ? styles.bulleMoi : styles.bulleAutre,
                    ]}
                  >
                    {item.type === 'media' ? (
                      <PieceJointe message={item} onLongPress={deMoi ? undefined : () => proposerSignalement(item.id)} />
                    ) : (
                      <Typo niveau="body">{texteMessage(item.contenu)}</Typo>
                    )}
                  </Pressable>
                  <Typo niveau="caption1" ton="tertiaire" chiffres>
                    {new Date(item.created_at).toLocaleTimeString(locale(), {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {deMoi && item.id === dernierDeMoi?.id && item.lu_le ? t(' · Lu') : ''}
                  </Typo>
                </View>
              );
            }}
          />
        )}

        {!auBas && nouveaux > 0 ? (
          <View style={styles.nouveaux}>
            <Button
              compact
              icone="arrow-down"
              label={nouveaux === 1 ? t('Nouveau message') : t('{nombre} nouveaux messages', { nombre: nouveaux })}
              // Au premier message non lu sous l'écran, pas au bas du fil : on le lit en entier.
              onPress={() => {
                const tous = messages ?? [];
                const cible = tous.findIndex((m, i) => i > dernierVisible && m.auteur_id !== uid && !m.lu_le);
                essaisPlacement.current = 0;
                if (cible < 0 || cible === tous.length - 1) {
                  suivreBas.current = true;
                  setAuBas(true);
                  liste.current?.scrollToEnd({ animated: false });
                } else {
                  suivreBas.current = false;
                  allerAuMessage(cible);
                }
              }}
            />
          </View>
        ) : null}

        {aRepondre ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="headline">{momentDemande(aRepondre)}</Typo>
            <Typo niveau="footnote" ton="secondaire">
              {depassee
                ? t('La date de cette demande est passée : elle ne peut plus être confirmée. Refusez-la pour la clore, ou écrivez au client.')
                : devisEnAttente
                ? t('Devis envoyé. Le client peut l’accepter tant qu’il est valable.')
                : surDevis
                  ? t('Cette demande attend votre devis.')
                  : t('Cette demande attend votre réponse. Confirmer bloque le créneau dans votre planning.')}
            </Typo>
            {reponse.erreur ? (
              <Typo niveau="footnote" ton="erreur">
                {reponse.erreur}
              </Typo>
            ) : null}
            {depassee ? (
              <Button variante="secondaire" label={t('Refuser')} icone="close-circle-outline" loading={reponse.encours} onPress={() => repondre('refusee')} />
            ) : (
            <View style={styles.actions}>
              <View style={styles.plein}>
                {devisEnAttente || surDevis ? (
                  <Button
                    label={devisEnAttente ? t('Modifier le devis') : t('Envoyer un devis')}
                    variante={devisEnAttente ? 'secondaire' : principale}
                    onPress={() => navigation.navigate('Devis', { reservationId: aRepondre.id })}
                  />
                ) : (
                  <Button
                    variante={principale}
                    label={t('Confirmer')}
                    icone="checkmark-circle-outline"
                    loading={reponse.encours}
                    onPress={() => repondre('confirmee')}
                  />
                )}
              </View>
              <View style={devisEnAttente || surDevis ? undefined : styles.plein}>
                <Button
                  variante="secondaire"
                  label={t('Refuser')}
                  icone="close-circle-outline"
                  compact={!!(devisEnAttente || surDevis)}
                  onPress={() => repondre('refusee')}
                />
              </View>
            </View>
            )}
            {!depassee && !devisEnAttente && !surDevis ? (
              <Button
                variante="discret"
                compact
                label={t('Proposer un devis plutôt')}
                onPress={() => navigation.navigate('Devis', { reservationId: aRepondre.id })}
              />
            ) : null}
          </View>
        ) : aValider ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="headline">{momentDemande(aValider)}</Typo>
            <Typo niveau="footnote" ton="secondaire">
              {aValider.validation_echeance
                ? t('{nom} indique avoir terminé la prestation. Confirmez-la, ou signalez un problème avant le {echeance} : sans réponse, elle sera confirmée.', {
                    nom: nomAutre,
                    echeance: echeanceLue(aValider.validation_echeance),
                  })
                : t('{nom} indique avoir terminé la prestation. Confirmez-la, ou signalez un problème.', { nom: nomAutre })}
            </Typo>
            {reponse.erreur ? (
              <Typo niveau="footnote" ton="erreur">
                {reponse.erreur}
              </Typo>
            ) : null}
            <View style={styles.actions}>
              <View style={styles.plein}>
                <Button
                  variante={principale}
                  label={t('Confirmer la prestation')}
                  icone="checkmark-circle-outline"
                  loading={reponse.encours}
                  onPress={valider}
                />
              </View>
              <View style={styles.plein}>
                <Button
                  variante="secondaire"
                  label={t('Signaler un problème')}
                  icone="alert-circle-outline"
                  onPress={() => navigation.navigate('Litige', { reservationId: aValider.id })}
                />
              </View>
            </View>
          </View>
        ) : aCloturer ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="headline">{momentDemande(aCloturer)}</Typo>
            <Typo niveau="footnote" ton="secondaire">
              {t('Prestation faite ? Déclarez-la terminée : le client pourra la confirmer, puis laisser un avis.')}</Typo>
            {reponse.erreur ? (
              <Typo niveau="footnote" ton="erreur">
                {reponse.erreur}
              </Typo>
            ) : null}
            <Button
              variante="secondaire"
              label={t('Déclarer la prestation terminée')}
              icone="checkmark-done-outline"
              loading={reponse.encours}
              onPress={cloturer}
            />
          </View>
        ) : declaree?.validation_echeance ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Prestation déclarée terminée. Le client a jusqu’au {echeance} pour la confirmer ou signaler un problème.', {
                echeance: echeanceLue(declaree.validation_echeance),
              })}
            </Typo>
          </View>
        ) : contestee ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Un litige est en cours sur cette prestation : l’équipe Presta Konnect l’examine.')}
            </Typo>
          </View>
        ) : null}

        {blocage.bloque ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond, paddingBottom: insets.bottom + spacing.xs }]}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Vous avez bloqué {nom} : plus de message ni de demande entre vous.', { nom: nomAutre })}
            </Typo>
            <Button variante="secondaire" label={t('Débloquer')} onPress={() => void changerBlocage(false)} />
          </View>
        ) : (
        <View
          style={[
            styles.composeur,
            { borderTopColor: c.separateur, paddingBottom: margeClavier + spacing.xs },
          ]}
        >
          {erreur ? (
            <Typo niveau="footnote" ton="erreur" style={styles.erreur}>
              {erreur}
            </Typo>
          ) : null}
          {/* Contre le contournement (09/10/2026) : le serveur masque les coordonnées
              tant qu'aucune réservation n'est confirmée ; on le dit avant qu'on écrive. */}
          {!reservations.some((r) => r.statut === 'confirmee' || r.statut === 'terminee') ? (
            <Typo niveau="caption1" ton="tertiaire" style={styles.erreur}>
              {t('Numéros, e-mails et réseaux sociaux sont masqués jusqu’à la confirmation d’une réservation : réservez ici pour être protégé.')}
            </Typo>
          ) : null}
          <View style={styles.ligneSaisie}>
            <Pressable
              onPress={joindre}
              disabled={envoiPiece}
              accessibilityRole="button"
              accessibilityLabel={t('Joindre une photo, une vidéo ou un document')}
              style={[styles.joindre, { backgroundColor: c.surface, borderColor: c.bordure }]}
            >
              {envoiPiece ? (
                <ActivityIndicator color={c.laitonTexte} />
              ) : (
                <Icone nom="attach" taille={24} couleur={c.texteSecondaire} />
              )}
            </Pressable>
            <TextInput
              value={saisie}
              onChangeText={setSaisie}
              placeholder={t('Écrire un message')}
              placeholderTextColor={c.texteTertiaire}
              multiline
              maxLength={2000}
              accessibilityLabel={t('Message')}
              style={[
                typeScale.body,
                styles.saisie,
                { color: c.texte, backgroundColor: c.surface, borderColor: c.bordure },
              ]}
            />
            <Pressable
              onPress={soumettre}
              disabled={envoi || saisie.trim().length === 0}
              accessibilityRole="button"
              accessibilityLabel={t('Envoyer')}
              style={[
                styles.envoyer,
                {
                  backgroundColor: saisie.trim().length === 0 ? c.surfaceAlt : integre ? c.surface : c.cta,
                },
                integre && saisie.trim().length > 0 && { borderWidth: 1, borderColor: c.bordure },
              ]}
            >
              <Icone
                nom="arrow-up"
                taille={22}
                couleur={saisie.trim().length === 0 ? c.texteDesactive : integre ? c.texte : c.surCta}
              />
            </Pressable>
          </View>
        </View>
        )}
      </KeyboardAvoidingView>
      {signalement.feuille}
    </Screen>
  );
}

const styles = StyleSheet.create({
  jour: { paddingVertical: spacing.sm },
  separateurNonLus: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  trait: { flex: 1, height: StyleSheet.hairlineWidth },
  nouveaux: { alignItems: 'center', paddingHorizontal: spacing.ecran, paddingVertical: spacing.xxs },
  actionsEntete: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  reponse: {
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  plein: { flex: 1 },
  demande: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  demandeTitre: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  demandeLigne: { gap: spacing.xxs },
  demandeLibelle: { paddingTop: 2 },
  demandeMessage: { marginTop: spacing.xxs },
  total: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs, marginTop: spacing.xxs },
  entete: {
    paddingHorizontal: spacing.ecran,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  messages: { padding: spacing.ecran, gap: spacing.sm, flexGrow: 1 },
  vide: { marginTop: spacing.xxxl },
  rangee: { alignItems: 'flex-start', gap: 2, maxWidth: '82%' },
  rangeeMoi: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bulle: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.feuille },
  bulleMoi: { borderBottomRightRadius: radius.chip / 2 },
  bulleAutre: { borderBottomLeftRadius: radius.chip / 2 },
  composeur: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.xs,
    gap: spacing.xxs,
  },
  erreur: { paddingHorizontal: spacing.xxs },
  ligneSaisie: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  saisie: {
    flex: 1,
    maxHeight: 120,
    minHeight: size.cible,
    borderWidth: 1,
    borderRadius: radius.feuille,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  bullePiece: { padding: 4 },
  media: { width: LARGEUR_PIECE, height: 165, borderRadius: radius.champ, overflow: 'hidden' },
  mediaVide: { alignItems: 'center', justifyContent: 'center' },
  video: { width: LARGEUR_PIECE, borderRadius: radius.champ, overflow: 'hidden' },
  document: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, width: LARGEUR_PIECE, padding: spacing.xs },
  documentIcone: { width: 44, height: 52, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  joindre: {
    width: size.cible, height: size.cible, borderRadius: radius.pilule, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  envoyer: {
    width: size.cible,
    height: size.cible,
    borderRadius: size.cible / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
