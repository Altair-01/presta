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
import { Screen, Typo, Icone, EnTete, PastilleStatut, Chargement } from '../components';
import { radius, size, spacing, typeScale, useTheme } from '../theme';
import { useFil, filOuvert, interlocuteur } from '../lib/messagerie';
import { chargerReservation, type ReservationListee } from '../lib/reservations';
import { dateCourte } from '../lib/format';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Fil'>;

export function FilScreen({ route }: Props) {
  const { reservationId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { messages, envoyer, uid } = useFil(reservationId);
  const [reservation, setReservation] = useState<ReservationListee | null>(null);
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const liste = useRef<FlatList>(null);

  useEffect(() => {
    chargerReservation(reservationId).then(setReservation);
  }, [reservationId]);

  const ouvert = reservation ? filOuvert(reservation.statut) : false;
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
                ? [dateCourte(reservation.date_evenement), reservation.categorie]
                    .filter(Boolean)
                    .join(' · ')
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
  plein: { flex: 1 },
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
