import Constants from 'expo-constants';
import { useFocusEffect } from '@react-navigation/native';
import { View, StyleSheet } from 'react-native';
import { Screen, Typo, Rangee, Button, EnTete } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useCoordonnees, useProfil, useSmsActif } from '../lib/profil';
import { useNav } from '../navigation/hooks';
import { nomLangue, proposerLangues, t } from '../lib/langue';
import { proposerDeconnexionGlobale, proposerSuppressionCompte } from '../lib/deconnexion';

/** Réglages du compte : ce qui se règle, et ce qui se demande à l'équipe. */
export function ReglagesScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const version = Constants.expoConfig?.version ?? '—';
  const { contact, recharger } = useCoordonnees(session?.user.id);
  // Au retour de l'écran Téléphone, le numéro affiché suit.
  useFocusEffect(recharger);
  const smsActif = useSmsActif();

  return (
    <Screen scroll>
      <EnTete titre={t('Réglages')} />

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('COMPTE')}</Typo>
        <View style={styles.rangees}>
          <Rangee
            titre={t('Profil')}
            valeur={profil?.nom_complet || t('À renseigner')}
            onPress={() => navigation.navigate('ModifierProfil')}
          />
          <Rangee titre={t('Adresse e-mail')} valeur={session?.user.email ?? '—'} onPress={() => navigation.navigate('Adresse')} />
          <Rangee
            titre={t('Téléphone portable')}
            valeur={contact?.telephone ? (contact.verifie || !smsActif ? contact.telephone : t('À vérifier')) : t('À renseigner')}
            onPress={() => navigation.navigate('Telephone')}
          />
          <Rangee
            titre={t('Mot de passe')}
            valeur={t('Modifier')}
            onPress={() => navigation.navigate('MotDePasseOublie')}
          />
          <Rangee titre={t('Notifications')} onPress={() => navigation.navigate('ReglagesNotifications')} />
          <Rangee titre={t('Appareils connectés')} onPress={() => navigation.navigate('Appareils')} />
          <Rangee titre={t('Personnes bloquées')} onPress={() => navigation.navigate('Blocages')} />
          <Rangee titre={t('Déconnecter tous les appareils')} onPress={proposerDeconnexionGlobale} />
          <Rangee titre={t('Mes données')} detail={t('Accès, copie, rectification')} onPress={() => navigation.navigate('MesDonnees')} />
        </View>
      </View>

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('APPLICATION')}</Typo>
        <View style={styles.rangees}>
          <Rangee titre={t('Langue')} valeur={nomLangue()} onPress={proposerLangues} />
          <Rangee titre={t('Apparence')} valeur={t('Clair')} />
          <Rangee titre={t('Version')} valeur={version} />
        </View>
      </View>

      <View style={[styles.bloc, { backgroundColor: c.surface }]}>
        <Typo niveau="headline">{t('Supprimer mon compte')}</Typo>
        <Typo niveau="subheadline" ton="secondaire">
          {t('Vos coordonnées, votre fiche, vos photos et vos favoris sont effacés. Les réservations passées restent visibles par l’autre partie, sous « Compte supprimé ».')}
        </Typo>
        <Typo niveau="footnote" ton="tertiaire">
          {profil?.role === 'prestataire'
            ? t('Les réservations en cours doivent d’abord être soldées ou annulées ; votre fiche est retirée de la recherche.')
            : t('Les réservations en cours doivent d’abord être soldées ou annulées.')}
        </Typo>
        <Button
          variante="secondaire"
          label={t('Supprimer mon compte')}
          onPress={() => proposerSuppressionCompte(() => navigation.popToTop())}
        />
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
