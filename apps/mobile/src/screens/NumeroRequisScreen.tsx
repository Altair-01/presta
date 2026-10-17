import { StyleSheet, View } from 'react-native';
import { Screen, Typo, Button, SaisieNumero } from '../components';
import { spacing } from '../theme';
import { seDeconnecter } from '../lib/deconnexion';
import { t } from '../lib/langue';

/**
 * Numéro de portable obligatoire (17/10/2026) : un compte sans numéro — créé avant qu'on le
 * demande à l'inscription, ou dont le numéro était déjà pris — passe ici avant toute chose.
 * On n'en sort qu'en l'enregistrant ou en se déconnectant.
 */
export function NumeroRequisScreen({ uid, onEnregistre }: { uid: string; onEnregistre: () => void }) {
  return (
    <Screen scroll style={styles.pile}>
      <View style={styles.tete}>
        <Typo niveau="title1" accessibilityRole="header">
          {t('Votre numéro de portable')}
        </Typo>
        <Typo niveau="body" ton="secondaire">
          {t('Il est désormais demandé à chaque compte : l’équipe peut vous joindre au sujet d’une réservation, et vous pouvez vous connecter avec lui.')}
        </Typo>
      </View>
      <SaisieNumero uid={uid} onEnregistre={onEnregistre} />
      <Button variante="discret" label={t('Se déconnecter')} onPress={() => seDeconnecter('local')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pile: { gap: spacing.lg },
  tete: { gap: spacing.sm, paddingTop: spacing.xl },
});
