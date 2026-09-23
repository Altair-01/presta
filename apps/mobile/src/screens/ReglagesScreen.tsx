import Constants from 'expo-constants';
import { View, StyleSheet } from 'react-native';
import { Screen, Typo, Rangee, Button, EnTete } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useProfil } from '../lib/profil';
import { useNav } from '../navigation/hooks';

/** Réglages du compte : ce qui se règle, et ce qui se demande à l'équipe. */
export function ReglagesScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <Screen scroll>
      <EnTete titre="Réglages" />

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          COMPTE
        </Typo>
        <View style={styles.rangees}>
          <Rangee titre="Adresse e-mail" valeur={session?.user.email ?? '—'} />
          <Rangee
            titre="Mot de passe"
            valeur="Modifier"
            onPress={() => navigation.navigate('MotDePasseOublie')}
          />
          <Rangee titre="Notifications" onPress={() => navigation.navigate('Notifications')} />
        </View>
      </View>

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          APPLICATION
        </Typo>
        <View style={styles.rangees}>
          <Rangee titre="Langue" valeur="Français" />
          <Rangee titre="Apparence" valeur="Sombre" />
          <Rangee titre="Version" valeur={version} />
        </View>
      </View>

      <View style={[styles.bloc, { backgroundColor: c.surface }]}>
        <Typo niveau="headline">Supprimer mon compte</Typo>
        <Typo niveau="subheadline" ton="secondaire">
          Écrivez à l’équipe depuis l’adresse du compte{session?.user.email ? ` (${session.user.email})` : ''}. Vos
          réservations passées sont conservées le temps imposé par la loi, puis effacées.
        </Typo>
        <Typo niveau="footnote" ton="tertiaire">
          {profil?.role === 'prestataire'
            ? 'Votre fiche est dépubliée dès la demande ; les réservations en cours doivent d’abord être soldées.'
            : 'Les réservations en cours doivent d’abord être soldées ou annulées.'}
        </Typo>
      </View>

      <Button variante="discret" label="Retour" onPress={() => navigation.goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: spacing.xs },
  rangees: { gap: 2 },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
});
