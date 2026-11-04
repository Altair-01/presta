import { useEffect, useState } from 'react';
import { Platform, View, ScrollView, TextInput, StyleSheet, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, EnTete, Etoiles, Etat, Chargement } from '../components';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { chargerReservation, resumeCreneau, type ReservationListee } from '../lib/reservations';
import { deposerAvis, useMonAvis } from '../lib/avis';
import { useSession } from '../lib/useSession';
import type { RootStackParamList } from '../navigation/types';
import { useHauteurClavier } from '../lib/clavier';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Avis'>;

/** Dépôt de l'avis, après une prestation terminée. Un seul avis par réservation. */
export function AvisScreen({ route, navigation }: Props) {
  const { reservationId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const { session } = useSession();
  const dejaDepose = useMonAvis(reservationId);

  const [reservation, setReservation] = useState<ReservationListee | null | undefined>(undefined);
  const [note, setNote] = useState(0);
  const [commentaire, setCommentaire] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    chargerReservation(reservationId).then(setReservation);
  }, [reservationId]);

  async function envoyer() {
    if (!reservation || !session) return;
    if (note === 0) return setErreur(t('Choisissez une note.'));
    setEnvoi(true);
    setErreur(null);
    const probleme = await deposerAvis({
      reservationId,
      prestataireId: reservation.prestataire_id,
      clientId: session.user.id,
      note,
      commentaire,
    });
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    navigation.goBack();
  }

  if (reservation === undefined || dejaDepose === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Votre avis')} />
        <Chargement />
      </Screen>
    );
  }

  if (!reservation) {
    return (
      <Screen>
        <EnTete titre={t('Votre avis')} />
        <Etat icone="alert-circle-outline" titre={t('Réservation introuvable')} explication={t('Elle a peut-être été supprimée.')} />
      </Screen>
    );
  }

  if (dejaDepose) {
    return (
      <Screen>
        <EnTete titre={t('Votre avis')} sousTitre={reservation.prestataire?.nom_entreprise ?? undefined} />
        <View style={[styles.depose, { backgroundColor: c.surface }]}>
          <Etoiles note={dejaDepose.note} taille={22} />
          {dejaDepose.commentaire ? <Typo niveau="body">{dejaDepose.commentaire}</Typo> : null}
          <Typo niveau="footnote" ton="secondaire">
            {t('Merci : votre avis est publié sur la fiche du prestataire.')}</Typo>
        </View>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete
            titre={t('Votre avis')}
            sousTitre={`${reservation.prestataire?.nom_entreprise ?? t('Prestataire')} · ${resumeCreneau(reservation)}`}
          />

          <View style={[styles.bloc, { backgroundColor: c.surface }]}>
            <Etoiles note={note} onChoisir={setNote} />
          </View>

          <View style={styles.champ}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Votre commentaire (facultatif)')}</Typo>
            <TextInput
              value={commentaire}
              onChangeText={setCommentaire}
              placeholder={t('Ponctualité, qualité, rapport qualité-prix…')}
              placeholderTextColor={c.texteTertiaire}
              multiline
              maxLength={2000}
              accessibilityLabel={t('Votre commentaire')}
              style={[
                typeScale.body,
                styles.saisie,
                { color: c.texte, backgroundColor: c.surface, borderColor: c.bordure },
              ]}
            />
            <Typo niveau="caption1" ton="tertiaire">
              {t('Publié avec votre prénom et vos initiales. Il ne peut plus être retiré ensuite.')}</Typo>
          </View>
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={t('Publier mon avis')} onPress={envoyer} loading={envoi} disabled={note === 0} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  bloc: { borderRadius: radius.carte, padding: spacing.md, alignItems: 'center' },
  depose: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs, alignItems: 'center' },
  champ: { gap: spacing.xs },
  saisie: { minHeight: 110, borderRadius: radius.champ, borderWidth: 1, padding: spacing.sm, textAlignVertical: 'top' },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
