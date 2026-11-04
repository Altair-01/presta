import { useCallback, useState, type ComponentProps } from 'react';
import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { demandeDepassee, teteDeSerie } from '@presta/schemas';
import {
  Screen,
  Typo,
  Button,
  Etat,
  Chargement,
  EnTete,
  PastilleStatut,
  FiletStatut,
  Segment,
  MonActivite,
} from '../components';
import { useMargeSousTabBar } from '../lib/tabBar';
import { useMonActivite } from '../lib/activite';
import { mise, radius, spacing, useTheme } from '../theme';
import { useMiseEnPage } from '../lib/miseEnPage';
import { FilScreen } from './FilScreen';
import { useProfil } from '../lib/profil';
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
function noteDe(r: ReservationListee, pourLePrestataire: boolean, tete = true): string {
  // Fin de la prestation : déclarée, à confirmer, ou contestée.
  const fin = etatDeFin(r, pourLePrestataire);
  if (fin) return fin;
  // Dates suivantes d'une série : elles suivent la première.
  if (!tete && r.serie_rang && r.serie_occurrences) {
    const rang = t('Date {rang} sur {total}', { rang: r.serie_rang, total: r.serie_occurrences });
    if (r.statut === 'en_attente') return t('{rang} · suit la réponse à la première date', { rang: rang });
    if (r.statut === 'confirmee') return t('{rang} · date confirmée', { rang: rang });
  }
  switch (r.statut) {
    case 'en_attente':
      // Créneau commencé sans réponse : il ne se confirme plus (27/10/2026).
      if (demandeDepassee(r)) {
        return pourLePrestataire
          ? t('Date passée sans réponse · refusez la demande pour la clore')
          : t('Date passée sans réponse du prestataire · vous pouvez annuler la demande');
      }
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
    case 'expiree':
      return pourLePrestataire ? t('Expirée sans réponse') : t('Expirée sans réponse du prestataire · vous pouvez en faire une autre');
    case 'terminee':
      if (pourLePrestataire) return t('Prestation terminée');
      return r.avis ? t('Prestation terminée · votre avis : {note}/5', { note: r.avis.note }) : t('Prestation terminée');
  }
}

type FilProps = ComponentProps<typeof FilScreen>;

export function ReservationsScreen() {
  const margeTabBar = useMargeSousTabBar();
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const { reservations, erreur, recharger, plusAnciennes } = useMesReservations();
  const uid = session?.user.id;
  // « Mon activité » (D6) : pour un prestataire, le tableau de bord ouvre l'espace Réservations.
  const activite = useMonActivite();
  const prestataire = !!activite.activite || (activite.activite === undefined && profil?.role === 'prestataire');
  const [vue, setVue] = useState<'activite' | 'liste'>('activite');
  const surActivite = prestataire && vue === 'activite';

  const [reponse, setReponse] = useState<{ id: string; erreur?: string } | null>(null);
  // Grand écran : la liste à gauche, la réservation choisie à droite (son fil, qui
  // porte le détail, le devis et les actions), comme Messages.
  const { large } = useMiseEnPage();
  const [choisie, setChoisie] = useState<string | null>(null);

  // Les demandes reçues encore sans réponse passent en tête : c'est la seule
  // chose que le prestataire doit traiter.
  // Une série se décide sur sa première date : les suivantes suivent.
  // Une demande à date passée ne se confirme plus : elle ne compte pas parmi celles à traiter,
  // mais le prestataire peut la refuser pour la clore.
  const aRepondre = (r: ReservationListee) =>
    estLePrestataire(r, uid) && r.statut === 'en_attente' && teteDeSerie(r, reservations ?? []) && !demandeDepassee(r);
  const aClore = (r: ReservationListee) =>
    estLePrestataire(r, uid) && r.statut === 'en_attente' && teteDeSerie(r, reservations ?? []) && demandeDepassee(r);
  const aTraiter = (reservations ?? []).filter(aRepondre);
  const triees = [...aTraiter, ...(reservations ?? []).filter((r) => !aRepondre(r))];

  const rechargerActivite = activite.recharger;
  useFocusEffect(
    useCallback(() => {
      recharger();
      rechargerActivite();
    }, [recharger, rechargerActivite]),
  );

  async function repondre(r: ReservationListee, statut: 'confirmee' | 'refusee') {
    setReponse({ id: r.id });
    const erreur = await repondreDemande(r.id, statut);
    setReponse(erreur ? { id: r.id, erreur } : null);
    recharger();
    rechargerActivite();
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

  const selecteur = prestataire ? (
    <Segment
      options={[
        { valeur: 'activite', libelle: t('Mon activité') },
        { valeur: 'liste', libelle: t('Réservations') },
      ]}
      valeur={vue}
      onChange={setVue}
    />
  ) : null;

  // Tant que le serveur n'a pas établi l'activité, ne pas afficher une liste
  // client provisoire à la place du tableau de bord d'un prestataire.
  if (surActivite || (activite.activite === undefined && !profil && !activite.erreur && vue === 'activite')) {
    return (
      <Screen sousTabBar largeur="large">
        <EnTete racine titre={t('Réservations')} />
        <View style={styles.selecteur}>{selecteur}</View>
        <MonActivite
          activite={activite.activite ?? undefined}
          erreur={activite.erreur}
          onRecharger={activite.recharger}
          onOuvrir={(id) => navigation.navigate('Fil', { reservationId: id })}
          onDisponibilites={() => navigation.navigate('MesDisponibilites')}
          onStatistiques={() => navigation.navigate('Statistiques')}
          onToutes={() => setVue('liste')}
        />
      </Screen>
    );
  }

  const active = large ? choisie ?? triees[0]?.id ?? null : null;
  const liste = (
      <FlatList
        data={triees}
        keyExtractor={(r) => r.id}
        contentContainerStyle={[styles.liste, { paddingBottom: margeTabBar }]}
        onEndReached={plusAnciennes}
        onEndReachedThreshold={0.5}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <View>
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
            {selecteur ? <View style={styles.selecteur}>{selecteur}</View> : null}
          </View>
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
            onPress={() => (large ? setChoisie(item.id) : navigation.navigate('Fil', { reservationId: item.id }))}
            accessibilityRole="button"
            accessibilityState={large ? { selected: active === item.id } : undefined}
            accessibilityHint={t('Ouvre la conversation liée à cette réservation')}
            style={({ pressed }) => [
              styles.carte,
              { backgroundColor: pressed || active === item.id ? c.surfaceAlt : c.surface },
              active === item.id && { borderColor: c.laiton, borderWidth: 1 },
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
                {noteDe(item, estLePrestataire(item, uid), teteDeSerie(item, reservations ?? []))}
              </Typo>

              {aConfirmer(item, uid) ? (
                <View style={styles.actions}>
                  <View style={styles.plein}>
                    {/* Écran racine : l'action reste en bouton secondaire (une seule couleur d'action, l'onglet). */}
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

              {item.statut === 'terminee' && !estLePrestataire(item, uid) ? (
                <Button
                  variante="discret"
                  compact
                  icone="refresh-outline"
                  label={t('Réserver à nouveau')}
                  onPress={() => navigation.navigate('Demande', { prestataireId: item.prestataire_id, depuis: item.id })}
                />
              ) : null}

              {item.statut === 'confirmee' || item.statut === 'terminee' || item.statut === 'annulee' ? (
                <Button
                  variante="discret"
                  compact
                  label={t('Signaler un problème')}
                  onPress={() => navigation.navigate('Litige', { reservationId: item.id })}
                />
              ) : null}

              {annulableParLeClient(item, uid, reservations ?? []) ? (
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
              {aClore(item) ? (
                <Button
                  variante="discret"
                  compact
                  icone="close-circle-outline"
                  label={t('Refuser')}
                  loading={reponse?.id === item.id && !reponse.erreur}
                  onPress={() => repondre(item, 'refusee')}
                />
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
  );

  if (!large) return <Screen padded={false}>{liste}</Screen>;
  return (
    <Screen padded={false} largeur="large">
      <View style={styles.panneaux}>
        <View style={[styles.panneauListe, { borderRightColor: c.separateur }]}>{liste}</View>
        <View style={styles.panneauFil}>
          {active ? (
            <FilScreen
              key={active}
              integre
              route={{ key: `fil-${active}`, name: 'Fil', params: { reservationId: active } } as FilProps['route']}
              navigation={navigation as unknown as FilProps['navigation']}
            />
          ) : (
            <Etat icone="calendar-outline" titre={t('Choisissez une réservation')} explication={t('Elle s’ouvre ici, à côté de la liste.')} />
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  panneaux: { flex: 1, flexDirection: 'row' },
  panneauListe: { width: mise.panneau + 40, borderRightWidth: StyleSheet.hairlineWidth },
  panneauFil: { flex: 1 },
  liste: { paddingHorizontal: spacing.ecran, flexGrow: 1 },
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
  selecteur: { paddingBottom: spacing.sm },
  nom: { flex: 1 },
});
