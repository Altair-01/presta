import { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  FlatList,
  View,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Icone, Button, EnTete, PastilleStatut, Chargement } from '../components';
import { radius, size, spacing, typeScale, useTheme } from '../theme';
import { useFil, filOuvert, interlocuteur } from '../lib/messagerie';
import {
  chargerReservation,
  resumeCreneau,
  repondreDemande,
  estLePrestataire,
  type ReservationListee,
} from '../lib/reservations';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Fil'>;

/**
 * Premier message du fil : la demande elle-même, affichée en carte à partir
 * des champs de la réservation plutôt que du texte brut.
 */
function CarteDemande({ reservation, horodatage }: { reservation: ReservationListee; horodatage: string }) {
  const { c } = useTheme();
  const lignes: [string, string][] = [
    ['Créneau', resumeCreneau(reservation)],
    ...(reservation.lieu ? [['Lieu', reservation.lieu] as [string, string]] : []),
    ...(reservation.nb_personnes ? [['Personnes', String(reservation.nb_personnes)] as [string, string]] : []),
  ];
  return (
    <View style={[styles.demande, { backgroundColor: c.surface, borderColor: c.laiton }]}>
      <View style={styles.demandeTitre}>
        <Icone nom="calendar-outline" taille={18} couleur={c.laitonTexte} />
        <Typo niveau="headline">Demande de réservation</Typo>
      </View>
      {lignes.map(([libelle, valeur]) => (
        <View key={libelle} style={styles.demandeLigne}>
          <Typo niveau="footnote" ton="secondaire" style={styles.demandeLibelle}>
            {libelle}
          </Typo>
          <Typo niveau="subheadline" chiffres style={styles.plein}>
            {valeur}
          </Typo>
        </View>
      ))}
      {reservation.message ? (
        <Typo niveau="body" style={styles.demandeMessage}>
          {reservation.message}
        </Typo>
      ) : null}
      <Typo niveau="caption1" ton="tertiaire" chiffres>
        Envoyée le {new Date(horodatage).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
      </Typo>
    </View>
  );
}

export function FilScreen({ route }: Props) {
  const { reservationId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { messages, envoyer, uid } = useFil(reservationId);
  const [reservation, setReservation] = useState<ReservationListee | null>(null);
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [reponse, setReponse] = useState<{ encours: boolean; erreur?: string }>({ encours: false });
  const liste = useRef<FlatList>(null);

  useEffect(() => {
    chargerReservation(reservationId).then(setReservation);
  }, [reservationId]);

  const ouvert = reservation ? filOuvert(reservation.statut) : false;
  // Le prestataire répond depuis la conversation, sans repasser par la liste.
  const aRepondre = !!reservation && estLePrestataire(reservation, uid) && reservation.statut === 'en_attente';

  async function repondre(statut: 'confirmee' | 'refusee') {
    setReponse({ encours: true });
    const erreur = await repondreDemande(reservationId, statut);
    setReponse({ encours: false, erreur: erreur ?? undefined });
    if (!erreur) chargerReservation(reservationId).then(setReservation);
  }
  const dernierDeMoi = [...(messages ?? [])].reverse().find((m) => m.auteur_id === uid);

  async function soumettre() {
    setEnvoi(true);
    const probleme = await envoyer(saisie);
    setEnvoi(false);
    setErreur(probleme);
    if (!probleme) setSaisie('');
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.entete, { borderBottomColor: c.separateur }]}>
          <EnTete
            titre={reservation ? interlocuteur(reservation, uid) : '…'}
            sousTitre={
              reservation
                ? [resumeCreneau(reservation), reservation.categorie].filter(Boolean).join(' · ')
                : undefined
            }
          />
          {reservation ? <PastilleStatut statut={reservation.statut} /> : null}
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
                Posez vos questions avant la prestation : lieu, horaires, installation.
              </Typo>
            }
            renderItem={({ item }) => {
              if (item.type === 'demande' && reservation) {
                return <CarteDemande reservation={reservation} horodatage={item.created_at} />;
              }
              const deMoi = item.auteur_id === uid;
              return (
                <View style={[styles.rangee, deMoi && styles.rangeeMoi]}>
                  <View
                    style={[
                      styles.bulle,
                      { backgroundColor: deMoi ? c.surfaceHaute : c.surface },
                      deMoi ? styles.bulleMoi : styles.bulleAutre,
                    ]}
                  >
                    <Typo niveau="body">{item.contenu}</Typo>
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

        {reservation && !ouvert ? (
          <View style={[styles.clos, { backgroundColor: c.surface, paddingBottom: insets.bottom + spacing.sm }]}>
            <Icone nom="lock-closed-outline" taille={16} couleur={c.texteTertiaire} />
            <Typo niveau="footnote" ton="secondaire" style={styles.plein}>
              Cette réservation est close. La conversation reste consultable.
            </Typo>
          </View>
        ) : (
          <View
            style={[
              styles.composeur,
              { borderTopColor: c.separateur, paddingBottom: insets.bottom + spacing.xs },
            ]}
          >
            {erreur ? (
              <Typo niveau="footnote" ton="erreur" style={styles.erreur}>
                {erreur}
              </Typo>
            ) : null}
            <View style={styles.ligneSaisie}>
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
        )}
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
  envoyer: {
    width: size.cible,
    height: size.cible,
    borderRadius: size.cible / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.sm,
  },
});
