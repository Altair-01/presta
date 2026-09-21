import { useCallback } from 'react';
import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Screen,
  Typo,
  Etat,
  Chargement,
  EnTete,
  PastilleStatut,
  FiletStatut,
} from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { useSession } from '../lib/useSession';
import { useMesReservations, type ReservationListee } from '../lib/reservations';
import { interlocuteur } from '../lib/messagerie';
import { dateCourte } from '../lib/format';
import { useNav } from '../navigation/hooks';

/** Ligne d'état sous la carte : ce qu'on attend, et de qui. */
function noteDe(r: ReservationListee): string {
  switch (r.statut) {
    case 'en_attente':
      return r.signalee_sans_reponse_le
        ? 'Sans réponse sous 48 h · l’équipe Presta Konnect est prévenue'
        : `Réponse attendue avant ${new Date(r.reponse_attendue_avant).toLocaleString('fr-FR', {
            weekday: 'short',
            hour: 'numeric',
            minute: '2-digit',
          })}`;
    case 'confirmee':
      return r.acompte_statut === 'paye' ? 'Acompte réglé · date sécurisée' : 'Acompte à régler';
    case 'refusee':
      return 'Date indisponible chez ce prestataire';
    case 'annulee':
      return 'Réservation annulée';
    case 'terminee':
      return 'Prestation terminée';
  }
}

export function ReservationsScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session } = useSession();
  const { reservations, erreur, recharger } = useMesReservations();
  const uid = session?.user.id;

  useFocusEffect(useCallback(() => recharger(), [recharger]));

  if (!session) {
    return (
      <Screen sousTabBar>
        <EnTete racine titre="Réservations" />
        <Etat
          icone="calendar-outline"
          titre="Vos réservations apparaîtront ici"
          explication="Parcourez le catalogue librement : le compte n’est demandé qu’au moment de réserver."
          action={{ label: 'Se connecter', onPress: () => navigation.navigate('Auth') }}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <FlatList
        data={reservations ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={<EnTete racine titre="Réservations" />}
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre="Réservations indisponibles"
              explication="Vérifiez votre connexion, puis réessayez."
              action={{ label: 'Réessayer', onPress: recharger }}
            />
          ) : reservations === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="calendar-outline"
              titre="Aucune réservation"
              explication="Choisissez un prestataire dans Découvrir pour envoyer votre première demande."
              action={{
                label: 'Découvrir les prestataires',
                onPress: () => navigation.navigate('Onglets', { screen: 'Decouvrir' }),
              }}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => navigation.navigate('Fil', { reservationId: item.id })}
            accessibilityRole="button"
            accessibilityHint="Ouvre la conversation liée à cette réservation"
            style={({ pressed }) => [
              styles.carte,
              { backgroundColor: pressed ? c.surfaceAlt : c.surface },
            ]}
          >
            <FiletStatut statut={item.statut} />
            <View style={styles.corps}>
              <View style={styles.ligne}>
                <Typo niveau="headline" style={styles.nom} numberOfLines={1}>
                  {interlocuteur(item, uid)}
                </Typo>
                <PastilleStatut statut={item.statut} />
              </View>
              <Typo niveau="subheadline" ton="secondaire">
                {[dateCourte(item.date_evenement), item.categorie].filter(Boolean).join(' · ')}
              </Typo>
              <Typo niveau="footnote" ton="tertiaire">
                {noteDe(item)}
              </Typo>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: size.sousTabBar, flexGrow: 1 },
  carte: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.carte,
    padding: spacing.md,
    paddingLeft: spacing.sm,
  },
  corps: { flex: 1, gap: spacing.xxs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  nom: { flex: 1 },
});
