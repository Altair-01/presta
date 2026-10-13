import { useCallback, useState } from 'react';
import { View, StyleSheet, Switch, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen, Typo, Button, EnTete, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useNav } from '../navigation/hooks';
import { useProfil } from '../lib/profil';
import { autoriserNotifications, etatNotificationsTelephone, type EtatTelephone } from '../lib/push';
import { usePreferencesNotifications, type CategorieNotification } from '../lib/preferencesNotifications';
import { t } from '../lib/langue';

/**
 * Ce que l'on reçoit sur ce téléphone. Deux niveaux : l'autorisation du
 * téléphone (le système en décide), puis les catégories (le serveur s'y
 * tient). Tout reste consultable dans l'écran Notifications.
 */
export function ReglagesNotificationsScreen() {
  const { c } = useTheme();
  const navigation = useNav();
  const { profil, uid } = useProfil();
  const { preferences, changer } = usePreferencesNotifications();
  const [telephone, setTelephone] = useState<EtatTelephone | null>(null);
  const [demande, setDemande] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Au retour des réglages du téléphone, l'autorisation a pu changer.
  useFocusEffect(
    useCallback(() => {
      etatNotificationsTelephone().then(setTelephone);
    }, []),
  );

  async function autoriser() {
    if (!uid) return;
    setDemande(true);
    setTelephone(await autoriserNotifications(uid));
    setDemande(false);
  }

  async function basculer(categorie: CategorieNotification, valeur: boolean) {
    setErreur(await changer(categorie, valeur));
  }

  const categories: { cle: CategorieNotification; titre: string; detail: string }[] = [
    { cle: 'messages', titre: t('Messages'), detail: t('Un nouveau message dans une conversation.') },
    ...(profil?.role === 'prestataire'
      ? [{ cle: 'demandes' as const, titre: t('Demandes reçues'), detail: t('Une nouvelle demande de client, à traiter dans les délais.') }]
      : []),
    { cle: 'reservations', titre: t('Réservations'), detail: t('Confirmation, refus, annulation, rappel la veille, fin de prestation.') },
    { cle: 'litiges', titre: t('Litiges'), detail: t('Les échanges et les décisions de l’équipe.') },
  ];

  const interrupteur = ({ cle, titre, detail }: { cle: CategorieNotification; titre: string; detail: string }) => (
    <View key={cle} style={[styles.rangee, { backgroundColor: c.surface }]}>
      <View style={styles.plein}>
        <Typo niveau="body">{titre}</Typo>
        <Typo niveau="footnote" ton="tertiaire">
          {detail}
        </Typo>
      </View>
      <Switch
        value={preferences?.[cle] ?? true}
        disabled={!preferences}
        onValueChange={(v) => basculer(cle, v)}
        trackColor={{ true: c.laiton, false: c.surfaceAlt }}
        thumbColor={c.texte}
        accessibilityLabel={titre}
        accessibilityHint={detail}
      />
    </View>
  );

  const etat = {
    autorisees: {
      icone: 'notifications' as const,
      titre: t('Autorisées sur ce téléphone'),
      explication: t('Pour tout couper d’un coup, passez par les réglages du téléphone.'),
    },
    a_demander: {
      icone: 'notifications-outline' as const,
      titre: t('Pas encore autorisées'),
      explication: t('Autorisez-les pour savoir tout de suite qu’un message ou une demande vous attend.'),
    },
    refusees: {
      icone: 'notifications-off-outline' as const,
      titre: t('Refusées dans les réglages du téléphone'),
      explication: t('Rien ne s’affiche sur le téléphone tant qu’elles restent refusées là-bas.'),
    },
    indisponibles: {
      icone: 'notifications-off-outline' as const,
      titre: t('Pas encore actives dans cette version'),
      explication: t('Les notifications sur le téléphone arrivent avec une prochaine version de l’application.'),
    },
  }[telephone ?? 'indisponibles'];

  return (
    <Screen scroll>
      <EnTete titre={t('Notifications')} sousTitre={t('Ce que vous recevez sur ce téléphone.')} />

      {telephone ? (
        <View style={[styles.bloc, { backgroundColor: c.surface }]}>
          <View style={styles.ligne}>
            <Icone nom={etat.icone} taille={22} couleur={c.texte} />
            <Typo niveau="headline" style={styles.plein}>
              {etat.titre}
            </Typo>
          </View>
          <Typo niveau="subheadline" ton="secondaire">
            {etat.explication}
          </Typo>
          {telephone === 'a_demander' ? (
            <Button label={t('Autoriser les notifications')} loading={demande} onPress={autoriser} />
          ) : telephone === 'refusees' || telephone === 'autorisees' ? (
            <Button
              variante={telephone === 'refusees' ? 'secondaire' : 'discret'}
              compact={telephone === 'autorisees'}
              label={t('Ouvrir les réglages du téléphone')}
              onPress={() => Linking.openSettings()}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('ME PRÉVENIR POUR')}
        </Typo>
        {categories.map(interrupteur)}
        {erreur ? (
          <Typo niveau="footnote" ton="erreur">
            {erreur}
          </Typo>
        ) : null}
        <Typo niveau="footnote" ton="tertiaire">
          {t('Tout reste consultable dans l’écran Notifications, même ce que vous ne recevez pas sur le téléphone.')}
        </Typo>
      </View>

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('PAR E-MAIL')}
        </Typo>
        {interrupteur({
          cle: 'emails_reservations',
          titre: t('Réservations'),
          detail: t('Demande reçue, réservation confirmée, rappel la veille. Les e-mails de sécurité du compte partent toujours.'),
        })}
      </View>

      <Button variante="discret" label={t('Voir mes notifications')} onPress={() => navigation.navigate('Notifications')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  groupe: { gap: spacing.xs, marginTop: spacing.xs },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.carte,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
