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
  annulerDemande,
  confirmerAnnulation,
  annulableParLeClient,
  aConfirmer,
  confirmerConfirmation,
  confirmerPrestation,
  etatDeFin,
  type ReservationListee,
} from '../lib/reservations';
import { interlocuteur } from '../lib/messagerie';
import { fcfa } from '../lib/format';
import { useNav } from '../navigation/hooks';
import { locale, t } from '../lib/langue';

/** Ligne d'état sous la carte : ce qu'on attend, et de qui. */
function noteDe(r: ReservationListee, pourLePrestataire: boolean): string {
  // Fin de la prestation : déclarée, à confirmer, ou contestée.
  const fin = etatDeFin(r, pourLePrestataire);
  if (fin) return fin;
  // Dates suivantes d'une série : elles suivent la première.
  if (r.serie_rang && r.serie_rang > 1 && r.serie_occurrences) {
    const rang = t('Date {rang} sur {total}', { rang: r.serie_rang, total: r.serie_occurrences });
    if (r.statut === 'en_attente') return t('{rang} · suit la réponse à la première date', { rang: rang });
    if (r.statut === 'confirmee') return t('{rang} · date confirmée', { rang: rang });
  }
  switch (r.statut) {
    case 'en_attente':
      if (pourLePrestataire) {
        return r.signalee_sans_reponse_le
          ? t('Sans réponse depuis 48 h · le client et l’équipe sont prévenus')
          : t('À répondre avant {date}', { date: new Date(r.reponse_attendue_avant).toLocaleString(locale(), {
              weekday: 'short',
              hour: 'numeric',
              minute: '2-digit',
            }) });
      }
      return r.signalee_sans_reponse_le
        ? t('Sans réponse sous 48 h · l’équipe Presta Konnect est prévenue')
        : (r.vue_le ? `${t('Vue par le prestataire')} · ` : '') + t('Réponse attendue avant {date}', { date: new Date(r.reponse_attendue_avant).toLocaleString(locale(), {
            weekday: 'short',
            hour: 'numeric',
            minute: '2-digit',
          }) });
    case 'confirmee':
      if (pourLePrestataire) {
        return [
          r.acompte_statut === 'paye' ? t('Acompte réglé') : null,
          t('Créneau bloqué dans votre planning'),
          r.prix_convenu_fcfa !== null ? t('devis de {fcfa}', { fcfa: fcfa(r.prix_convenu_fcfa) }) : null,
        ]
          .filter(Boolean)
          .join(' · ');
      }
      return [
        r.acompte_statut === 'paye' ? t('Acompte réglé') : t('Date confirmée'),
        r.prix_convenu_fcfa !== null ? t('prix convenu : {fcfa}', { fcfa: fcfa(r.prix_convenu_fcfa) }) : null,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'refusee':
      return pourLePrestataire ? t('Demande refusée') : t('Date indisponible chez ce prestataire');
    case 'annulee':
      return t('Réservation annulée');
    case 'terminee':
      if (pourLePrestataire) return t('Prestation terminée');
      return r.avis ? t('Prestation terminée · votre avis : {note}/5', { note: r.avis.note }) : t('Prestation terminée');
  }
}

export function ReservationsScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session } = useSession();
  const { reservations, erreur, recharger, plusAnciennes } = useMesReservations();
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

  async function annuler(r: ReservationListee) {
    if (!(await confirmerAnnulation(r))) return;
    setReponse({ id: r.id });
    const erreur = await annulerDemande(r.id);
    setReponse(erreur ? { id: r.id, erreur } : null);
    recharger();
  }

  async function confirmer(r: ReservationListee) {
    if (!(await confirmerConfirmation(r))) return;
    setReponse({ id: r.id });
    const erreur = await confirmerPrestation(r.id);
    setReponse(erreur ? { id: r.id, erreur } : null);
    recharger();
  }

  if (!session) {
    return (
      <Screen sousTabBar>
        <EnTete racine titre={t('Réservations')} />
        <Etat
          icone="calendar-outline"
          titre={t('Vos réservations apparaîtront ici')}
          explication={t('Parcourez le catalogue librement : le compte n’est demandé qu’au moment de réserver.')}
          action={{ label: t('Se connecter'), onPress: () => navigation.navigate('Auth') }}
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
        onEndReached={plusAnciennes}
        onEndReachedThreshold={0.5}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <EnTete
            racine
            titre={t('Réservations')}
            sousTitre={
              aTraiter.length
                ? aTraiter.length > 1
                  ? t('{n} demandes attendent votre réponse', { n: aTraiter.length })
                  : t('{n} demande attend votre réponse', { n: aTraiter.length })
                : undefined
            }
          />
        }
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre={t('Réservations indisponibles')}
              explication={t('Vérifiez votre connexion, puis réessayez.')}
              action={{ label: t('Réessayer'), onPress: recharger }}
            />
          ) : reservations === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="calendar-outline"
              titre={t('Aucune réservation')}
              explication={t('Choisissez un prestataire dans Découvrir pour envoyer votre première demande.')}
              action={{
                label: t('Découvrir les prestataires'),
                onPress: () => navigation.navigate('Onglets', { screen: 'Decouvrir' }),
              }}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => navigation.navigate('Fil', { reservationId: item.id })}
            accessibilityRole="button"
            accessibilityHint={t('Ouvre la conversation liée à cette réservation')}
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

              {aConfirmer(item, uid) ? (
                <View style={styles.actions}>
                  <View style={styles.plein}>
                    {/* Écran racine : l'action reste en bouton secondaire (un seul rose, l'onglet). */}
                    <Button
                      variante="secondaire"
                      compact
                      icone="checkmark-circle-outline"
                      label={t('Confirmer la prestation')}
                      loading={reponse?.id === item.id && !reponse.erreur}
                      onPress={() => confirmer(item)}
                    />
                  </View>
                </View>
              ) : null}

              {item.statut === 'terminee' && !estLePrestataire(item, uid) && !item.avis ? (
                <View style={styles.actions}>
                  <View style={styles.plein}>
                    <Button
                      variante="secondaire"
                      compact
                      icone="star-outline"
                      label={t('Laisser un avis')}
                      onPress={() => navigation.navigate('Avis', { reservationId: item.id })}
                    />
                  </View>
                </View>
              ) : null}

              {item.statut === 'confirmee' || item.statut === 'terminee' || item.statut === 'annulee' ? (
                <Button
                  variante="discret"
                  compact
                  label={t('Signaler un problème')}
                  onPress={() => navigation.navigate('Litige', { reservationId: item.id })}
                />
              ) : null}

              {annulableParLeClient(item, uid) ? (
                <Button
                  variante="discret"
                  compact
                  icone="close-circle-outline"
                  label={t('Annuler ma demande')}
                  loading={reponse?.id === item.id && !reponse.erreur}
                  onPress={() => annuler(item)}
                />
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
                        label={t('Devis')}
                        onPress={() => navigation.navigate('Devis', { reservationId: item.id })}
                      />
                    ) : (
                      <Button
                        variante="secondaire"
                        compact
                        icone="checkmark-circle-outline"
                        label={t('Confirmer')}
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
                      label={t('Refuser')}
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
