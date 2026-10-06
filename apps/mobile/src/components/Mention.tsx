import { View, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { radius, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

/** Le mot lu à côté du libellé, et par les lecteurs d'écran. */
export function texteMention(requis: boolean): string {
  return requis ? t('obligatoire') : t('facultatif');
}

/**
 * « obligatoire » ou « facultatif », écrit à côté d'un libellé : un champ
 * obligatoire ne se devine pas (retour du 06/10/2026). Le mot et le cadre de
 * l'obligatoire le disent, pas la couleur seule.
 */
export function Mention({ requis }: { requis: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.mention, requis && { borderColor: c.bordure, borderWidth: 1 }]}>
      <Typo niveau="caption1" ton={requis ? 'primaire' : 'tertiaire'}>
        {texteMention(requis)}
      </Typo>
    </View>
  );
}

const styles = StyleSheet.create({
  mention: { borderRadius: radius.pilule, paddingHorizontal: spacing.xs },
});
