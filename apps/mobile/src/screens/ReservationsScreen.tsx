import { useCallback, useState } from 'react';
import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Screen,
  Typo,
  Button,
  Etat,
  Chargement,
  EnTete,
  PastilleStatut,
  FiletStatut,
} from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { useSession } from '../lib/useSession';
import {
  useMesReservations,
  resumeCreneau,
  repondreDemande,
  estLePrestataire,
  type ReservationListee,
} from '../lib/reservations';
import { interlocuteur } from '../lib/messagerie';
import { fcfa } from '../lib/format';
import { useNav } from '../navigation/hooks';

/** Ligne d'état sous la carte : ce qu'on attend, et de qui. */
function noteDe(r: ReservationListee, pourLePrestataire: boolean): string {
  // Dates suivantes d'une série : elles suivent la première.
  if (r.serie_rang && r.serie_rang > 1 && r.serie_occurrences) {
    const rang = `Date ${r.serie_rang} sur ${r.serie_occurrences}`;
    if (r.statut === 'en_attente') return `${rang} · suit la réponse à la première date`;
    if (r.statut === 'confirmee') return `${rang} · date confirmée`;
  }
  switch (r.statut) {
    case 'en_attente':
      if (pourLePrestataire) {
        return r.signalee_sans_reponse_le
          ? 'Sans réponse depuis 48 h · le client et l’équipe sont prévenus'
          : `À répondre avant ${new Date(r.reponse_attendue_avant).toLocaleString('fr-FR', {
              weekday: 'short',
              hour: 'numeric',
              minute: '2-digit',
            })}`;
      }
      return r.signalee_sans_reponse_le
        ? 'Sans réponse sous 48 h · l’équipe Presta Konnect est prévenue'
        : `${r.vue_le ? 'Vue par le prestataire · ' : ''}Réponse attendue avant ${new Date(r.reponse_attendue_avant).toLocaleString('fr-FR', {
            weekday: 'short',
            hour: 'numeric',
            minute: '2-digit',
          })}`;
    case 'confirmee':
      if (pourLePrestataire) {
        return [
          r.acompte_statut === 'paye' ? 'Acompte réglé' : null,
          'Créneau bloqué dans votre planning',
          r.prix_convenu_fcfa !== null ? `devis de ${fcfa(r.prix_convenu_fcfa)}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
      }
      return [
        r.acompte_statut === 'paye' ? 'Acompte réglé' : 'Date confirmée',
        r.prix_convenu_fcfa !== null ? `prix convenu : ${fcfa(r.prix_convenu_fcfa)}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'refusee':
      return pourLePrestataire ? 'Demande refusée' : 'Date indisponible chez ce prestataire';
    case 'annulee':
      return 'Réservation annulée';
    case 'terminee':
      if (pourLePrestataire) return 'Prestation terminée';
      return r.avis ? `Prestation terminée · votre avis : ${r.avis.note}/5` : 'Prestation terminée';
  }
}

export function ReservationsScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session } = useSession();
  const { reservations, erreur, recharger } = useMesReservations();
  const uid = session?.user.id;

  const [reponse, setReponse] = useState<{ id: string; erreur?: string } | null>(null);

  // Les demandes reçues encore sans réponse passent en tête : c'est la seule
  // chose que le prestataire doit traiter.
  // Une série se décide sur sa première date : les suivantes suivent.
  const aRepondre = (r: ReservationListee) =>
    estLePrestataire(r, uid) && r.statut === 'en_attente' && (r.serie_rang ?? 1) === 1;
  const aTraiter = (reservations ?? []).filter(aRepondre);
  const triees = [...aTraiter, ...(reservations ?? []).filter((r) => !aRepondre(r))];

  useFocusEffect(useCallback(() => recharger(), [recharger]));

  async function repondre(r: ReservationListee, statut: 'confirmee' | 'refusee') {
    setReponse({ id: r.id });
    const erreur = await repondreDemande(r.id, statut);
    setReponse(erreur ? { id: r.id, erreur } : null);
    recharger();
  }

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
        data={triees}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <EnTete
            racine
            titre="Réservations"
            sousTitre={
              aTraiter.length
                ? `${aTraiter.length} demande${aTraiter.length > 1 ? 's attendent' : ' attend'} votre réponse`
                : undefined
            }
          />
        }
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
                {[resumeCreneau(item), item.categorie].filter(Boolean).join(' · ')}
              </Typo>
              <Typo niveau="footnote" ton="tertiaire">
                {noteDe(item, estLePrestataire(item, uid))}
              </Typo>

              {item.statut === 'terminee' && !estLePrestataire(item, uid) && !item.avis ? (
                <View style={styles.actions}>
                  <View style={styles.plein}>
                    <Button
                      variante="secondaire"
                      compact
                      icone="star-outline"
                      label="Laisser un avis"
                      onPress={() => navigation.navigate('Avis', { reservationId: item.id })}
                    />
                  </View>
                </View>
              ) : null}

              {aRepondre(item) ? (
                <View style={styles.actions}>
                  <View style={styles.plein}>
                    {item.prestation_mecanique === 'devis' ? (
                      // Sur devis, on chiffre avant de confirmer.
                      <Button
                        variante="secondaire"
                        compact
                        icone="document-text-outline"
                        label="Devis"
                        onPress={() => navigation.navigate('Devis', { reservationId: item.id })}
                      />
                    ) : (
                      <Button
                        variante="secondaire"
                        compact
                        icone="checkmark-circle-outline"
                        label="Confirmer"
                        loading={reponse?.id === item.id && !reponse.erreur}
                        onPress={() => repondre(item, 'confirmee')}
                      />
                    )}
                  </View>
                  <View style={styles.plein}>
                    <Button
                      variante="discret"
                      compact
                      icone="close-circle-outline"
                      label="Refuser"
                      onPress={() => repondre(item, 'refusee')}
                    />
                  </View>
                </View>
              ) : null}
              {reponse?.id === item.id && reponse.erreur ? (
                <Typo niveau="footnote" ton="erreur">
                  {reponse.erreur}
                </Typo>
              ) : null}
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
  actions: { flexDirection: 'row', gap: spacing.xs, paddingTop: spacing.xs },
  plein: { flex: 1 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  nom: { flex: 1 },
});
