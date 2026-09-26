import Constants from 'expo-constants';
import { View, StyleSheet } from 'react-native';
import { Screen, Typo, Rangee, Button, EnTete } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useProfil } from '../lib/profil';
import { useNav } from '../navigation/hooks';
import { nomLangue, proposerLangues, t } from '../lib/langue';
import { proposerDeconnexionGlobale } from '../lib/deconnexion';

/** Réglages du compte : ce qui se règle, et ce qui se demande à l'équipe. */
export function ReglagesScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <Screen scroll>
      <EnTete titre={t('Réglages')} />

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('COMPTE')}</Typo>
        <View style={styles.rangees}>
          <Rangee titre={t('Adresse e-mail')} valeur={session?.user.email ?? '—'} />
          <Rangee
            titre={t('Mot de passe')}
            valeur={t('Modifier')}
            onPress={() => navigation.navigate('MotDePasseOublie')}
          />
          <Rangee titre={t('Notifications')} onPress={() => navigation.navigate('Notifications')} />
          <Rangee titre={t('Déconnecter tous les appareils')} onPress={proposerDeconnexionGlobale} />
        </View>
      </View>

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('APPLICATION')}</Typo>
        <View style={styles.rangees}>
          <Rangee titre={t('Langue')} valeur={nomLangue()} onPress={proposerLangues} />
          <Rangee titre={t('Apparence')} valeur={t('Sombre')} />
          <Rangee titre={t('Version')} valeur={version} />
        </View>
      </View>

      <View style={[styles.bloc, { backgroundColor: c.surface }]}>
        <Typo niveau="headline">{t('Supprimer mon compte')}</Typo>
        <Typo niveau="subheadline" ton="secondaire">
          {t('Écrivez à l’équipe depuis l’adresse du compte{adresse}. Vos réservations passées sont conservées le temps imposé par la loi, puis effacées.', { adresse: session?.user.email ? ` (${session.user.email})` : '' })}
        </Typo>
        <Typo niveau="footnote" ton="tertiaire">
          {profil?.role === 'prestataire'
            ? t('Votre fiche est dépubliée dès la demande ; les réservations en cours doivent d’abord être soldées.')
            : t('Les réservations en cours doivent d’abord être soldées ou annulées.')}
        </Typo>
      </View>

      <Button variante="discret" label={t('Retour')} onPress={() => navigation.goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: spacing.xs },
  rangees: { gap: 2 },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
});
