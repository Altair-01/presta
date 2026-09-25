import { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  FlatList,
  View,
  Image,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  LayoutAnimation,
  Platform,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Icone, Button, EnTete, PastilleStatut, Chargement } from '../components';
import { radius, size, spacing, typeScale, useTheme } from '../theme';
import {
  useFil,
  interlocuteur,
  chargerConversation,
  conversationDeReservation,
  type ConversationListee,
} from '../lib/messagerie';
import {
  chargerReservationsDe,
  natureDemande,
  momentDemande,
  repondreDemande,
  estLePrestataire,
  type ReservationListee,
} from '../lib/reservations';
import { fcfa } from '../lib/format';
import { choisirPieceJointe, envoyerPieceJointe, useUrlSignee } from '../lib/pieceJointe';
import type { Message } from '@presta/types';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Fil'>;

/**
 * Premier message du fil : la demande elle-même, affichée en carte à partir
 * des champs de la réservation plutôt que du texte brut.
 */
function CarteDemande({ reservation: r, horodatage }: { reservation: ReservationListee; horodatage: string }) {
  const { c } = useTheme();
  // La demande est figée à l'envoi : on lit ce qui a été demandé, pas la
  // prestation telle qu'elle est devenue depuis.
  const reponses = (r.reponses_libellees ?? []) as { libelle: string; valeur: string }[];
  const options = (r.options_choisies ?? []) as { libelle: string; quantite: number }[];

  const titre = natureDemande(r);
  const moment: [string, string] = [r.urgence ? 'Quand' : r.hors_calendrier ? 'Livraison' : 'Créneau', momentDemande(r)];

  const estimation =
    r.estimation_fcfa !== null
      ? r.estimation_max_fcfa !== null
        ? `${r.estimation_fcfa.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} à ${fcfa(r.estimation_max_fcfa)}`
        : fcfa(r.estimation_fcfa)
      : null;

  const lignes: [string, string][] = [
    ...(r.prestation_titre ? [['Prestation', r.prestation_titre] as [string, string]] : []),
    moment,
    ...reponses.map((x) => [x.libelle, x.valeur] as [string, string]),
    // Demande libre, sans prestation : les anciens champs.
    ...(!r.prestation_titre && r.lieu ? [['Lieu', r.lieu] as [string, string]] : []),
    ...(!r.prestation_titre && r.nb_personnes ? [['Personnes', String(r.nb_personnes)] as [string, string]] : []),
    ...(r.quantite ? [['Quantité', String(r.quantite)] as [string, string]] : []),
    ...(options.length
      ? [['Options', options.map((o) => (o.quantite > 1 ? `${o.libelle} × ${o.quantite}` : o.libelle)).join(', ')] as [string, string]]
      : []),
    ...(estimation ? [['Estimation', estimation] as [string, string]] : []),
  ];
  return (
    <View style={[styles.demande, { backgroundColor: c.surface, borderColor: c.laiton }]}>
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
        Envoyée le {new Date(horodatage).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
      </Typo>
    </View>
  );
}

/**
 * Pièce jointe d'un message. Le bucket est privé : on demande une URL signée,
 * valable une heure, plutôt que d'exposer un lien permanent.
 */
function PieceJointe({ message }: { message: Message }) {
  const { c } = useTheme();
  const url = useUrlSignee(message.media_chemin);
  const lecteur = useVideoPlayer(message.media_type === 'video' ? url : null);

  if (!url) {
    return (
      <View style={[styles.media, styles.mediaVide, { backgroundColor: c.surfaceAlt }]}>
        <ActivityIndicator color={c.laitonTexte} />
      </View>
    );
  }

  if (message.media_type === 'video') {
    return (
      <VideoView
        player={lecteur}
        style={styles.media}
        nativeControls
        contentFit="cover"
        accessibilityLabel="Vidéo envoyée dans la conversation"
      />
    );
  }

  return (
    <Image
      source={{ uri: url }}
      style={styles.media}
      resizeMode="cover"
      accessibilityLabel="Photo envoyée dans la conversation"
    />
  );
}

export function FilScreen({ route, navigation }: Props) {
  const params = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Venu d'une notification ou d'une réservation : on retrouve la conversation.
  const [conversationId, setConversationId] = useState<string | null>(
    'conversationId' in params ? params.conversationId : null,
  );
  const [conversation, setConversation] = useState<ConversationListee | null>(null);
  const [reservations, setReservations] = useState<ReservationListee[]>([]);
  const { messages, envoyer, uid } = useFil(conversationId);
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [reponse, setReponse] = useState<{ encours: boolean; erreur?: string }>({ encours: false });
  const [envoiPiece, setEnvoiPiece] = useState(false);
  const liste = useRef<FlatList>(null);
  // Sur iOS, la saisie se pose au-dessus du clavier à la hauteur qu'il annonce.
  // KeyboardAvoidingView la laissait en partie dessous : son calcul se trompe
  // quand la mise en page change pendant l'ouverture.
  const [clavier, setClavier] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const ouvert = Keyboard.addListener('keyboardWillShow', (e) => {
      LayoutAnimation.configureNext(LayoutAnimation.create(e.duration, 'keyboard', 'opacity'));
      setClavier(e.endCoordinates.height);
    });
    const ferme = Keyboard.addListener('keyboardWillHide', (e) => {
      LayoutAnimation.configureNext(LayoutAnimation.create(e.duration, 'keyboard', 'opacity'));
      setClavier(0);
    });
    return () => {
      ouvert.remove();
      ferme.remove();
    };
  }, []);

  useEffect(() => {
    if ('reservationId' in params) conversationDeReservation(params.reservationId).then(setConversationId);
  }, [params]);

  // Une nouvelle carte de demande dans le fil : une réservation de plus à relire.
  const nbDemandes = messages?.filter((m) => m.type === 'demande').length ?? 0;
  const recharger = useCallback(() => {
    if (!conversationId) return;
    chargerConversation(conversationId).then(setConversation);
    chargerReservationsDe(conversationId).then(setReservations);
  }, [conversationId]);
  useEffect(recharger, [recharger, nbDemandes]);

  const parId = new Map(reservations.map((r) => [r.id, r]));
  const enCours = reservations.find((r) => r.statut === 'en_attente' || r.statut === 'confirmee') ?? null;
  // En tête : la réservation en cours, sinon la dernière.
  const courante = enCours ?? reservations[0] ?? null;
  // Le prestataire répond depuis la conversation, sans repasser par la liste.
  const aRepondre = reservations.find((r) => r.statut === 'en_attente' && estLePrestataire(r, uid)) ?? null;
  const jeSuisClient = !!conversation && conversation.client_id === uid;

  async function repondre(statut: 'confirmee' | 'refusee') {
    if (!aRepondre) return;
    setReponse({ encours: true });
    const erreur = await repondreDemande(aRepondre.id, statut);
    setReponse({ encours: false, erreur: erreur ?? undefined });
    if (!erreur) recharger();
  }
  const dernierDeMoi = [...(messages ?? [])].reverse().find((m) => m.auteur_id === uid);

  async function joindre() {
    if (!uid || !conversationId) return;
    const choix = await choisirPieceJointe();
    if (!choix) return;
    setEnvoiPiece(true);
    setErreur(null);
    const probleme = await envoyerPieceJointe(choix, conversationId, uid);
    setEnvoiPiece(false);
    if (probleme) setErreur(probleme);
  }

  async function soumettre() {
    setEnvoi(true);
    const probleme = await envoyer(saisie);
    setEnvoi(false);
    setErreur(probleme);
    if (!probleme) setSaisie('');
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.plein}>
        <View style={[styles.entete, { borderBottomColor: c.separateur }]}>
          <EnTete
            titre={conversation ? interlocuteur(conversation, uid) : '…'}
            sousTitre={
              conversation
                ? [courante ? momentDemande(courante) : null, conversation.categorie].filter(Boolean).join(' · ')
                : undefined
            }
            droite={
              // Rien en cours : le client réserve sans quitter la conversation.
              jeSuisClient && conversation && !enCours ? (
                <Button
                  compact
                  variante="secondaire"
                  label="Réserver"
                  onPress={() => navigation.navigate('Demande', { prestataireId: conversation.prestataire_id })}
                />
              ) : undefined
            }
          />
          {courante ? <PastilleStatut statut={courante.statut} /> : null}
        </View>

        {messages === null ? (
          <Chargement />
        ) : (
          <FlatList
            ref={liste}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.messages}
            onContentSizeChange={() => liste.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <Typo niveau="subheadline" ton="tertiaire" centre style={styles.vide}>
                Posez vos questions avant de réserver : disponibilités, tarif, lieu.
              </Typo>
            }
            renderItem={({ item }) => {
              if (item.type === 'demande') {
                const demandee = item.reservation_id ? parId.get(item.reservation_id) : undefined;
                return demandee ? <CarteDemande reservation={demandee} horodatage={item.created_at} /> : null;
              }
              const deMoi = item.auteur_id === uid;
              return (
                <View style={[styles.rangee, deMoi && styles.rangeeMoi]}>
                  <View
                    style={[
                      styles.bulle,
                      item.type === 'media' && styles.bullePiece,
                      { backgroundColor: deMoi ? c.surfaceHaute : c.surface },
                      deMoi ? styles.bulleMoi : styles.bulleAutre,
                    ]}
                  >
                    {item.type === 'media' ? (
                      <PieceJointe message={item} />
                    ) : (
                      <Typo niveau="body">{item.contenu}</Typo>
                    )}
                  </View>
                  <Typo niveau="caption1" ton="tertiaire" chiffres>
                    {new Date(item.created_at).toLocaleTimeString('fr-FR', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {deMoi && item.id === dernierDeMoi?.id && item.lu_le ? ' · Lu' : ''}
                  </Typo>
                </View>
              );
            }}
          />
        )}

        {aRepondre ? (
          <View style={[styles.reponse, { borderTopColor: c.separateur, backgroundColor: c.fond }]}>
            <Typo niveau="footnote" ton="secondaire">
              Cette demande attend votre réponse. Confirmer bloque le créneau dans votre planning.
            </Typo>
            {reponse.erreur ? (
              <Typo niveau="footnote" ton="erreur">
                {reponse.erreur}
              </Typo>
            ) : null}
            <View style={styles.actions}>
              <View style={styles.plein}>
                <Button
                  label="Confirmer"
                  icone="checkmark-circle-outline"
                  loading={reponse.encours}
                  onPress={() => repondre('confirmee')}
                />
              </View>
              <View style={styles.plein}>
                <Button
                  variante="secondaire"
                  label="Refuser"
                  icone="close-circle-outline"
                  onPress={() => repondre('refusee')}
                />
              </View>
            </View>
          </View>
        ) : null}

        <View
          style={[
            styles.composeur,
            { borderTopColor: c.separateur, paddingBottom: (clavier || insets.bottom) + spacing.xs },
          ]}
        >
          {erreur ? (
            <Typo niveau="footnote" ton="erreur" style={styles.erreur}>
              {erreur}
            </Typo>
          ) : null}
          <View style={styles.ligneSaisie}>
            <Pressable
              onPress={joindre}
              disabled={envoiPiece}
              accessibilityRole="button"
              accessibilityLabel="Joindre une photo ou une vidéo"
              style={[styles.joindre, { backgroundColor: c.surface, borderColor: c.bordure }]}
            >
              {envoiPiece ? (
                <ActivityIndicator color={c.laitonTexte} />
              ) : (
                <Icone nom="image-outline" taille={22} couleur={c.texteSecondaire} />
              )}
            </Pressable>
            <TextInput
              value={saisie}
              onChangeText={setSaisie}
              placeholder="Écrire un message"
              placeholderTextColor={c.texteTertiaire}
              multiline
              maxLength={2000}
              accessibilityLabel="Message"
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
              accessibilityLabel="Envoyer"
              style={[
                styles.envoyer,
                {
                  backgroundColor: saisie.trim().length === 0 ? c.surfaceAlt : c.cta,
                },
              ]}
            >
              <Icone
                nom="arrow-up"
                taille={22}
                couleur={saisie.trim().length === 0 ? c.texteDesactive : c.surCta}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  reponse: {
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: { flexDirection: 'row', gap: spacing.xs },
  plein: { flex: 1 },
  demande: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  demandeTitre: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  demandeLigne: { flexDirection: 'row', gap: spacing.sm },
  demandeLibelle: { width: 80, paddingTop: 2 },
  demandeMessage: { marginTop: spacing.xxs },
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
  media: { width: 220, height: 165, borderRadius: radius.champ, overflow: 'hidden' },
  mediaVide: { alignItems: 'center', justifyContent: 'center' },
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
