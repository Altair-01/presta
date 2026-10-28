import { StyleSheet, Switch, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { t } from '../lib/langue';
import { Champ } from './Champ';
import { Typo } from './Typo';

/**
 * Zone et partage de l'adresse (D4, 28/10/2026). La zone (quartier, commune) part avec la demande ;
 * l'adresse précise n'est donnée au prestataire qu'à la confirmation, sauf si le client la partage
 * dès maintenant (dépannage, devis sur place). Le serveur applique la règle, quoi que l'écran envoie.
 */
export function ChampsAdresse({
  zone,
  onZone,
  partage,
  onPartage,
}: {
  zone: string;
  onZone: (v: string) => void;
  partage: boolean;
  onPartage: (v: boolean) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.pile}>
      <Champ
        libelle={t('Quartier ou commune')}
        requis={false}
        value={zone}
        onChangeText={onZone}
        placeholder={t('Ex. : Mermoz, Pikine, Thiès')}
        maxLength={120}
      />
      <View style={styles.ligne}>
        <View style={styles.plein}>
          <Typo niveau="subheadline">{t('Partager mon adresse dès la demande')}</Typo>
          <Typo niveau="footnote" ton="tertiaire">
            {partage
              ? t('Le prestataire voit votre adresse précise dès maintenant.')
              : t('Le prestataire voit le quartier ; l’adresse précise lui est donnée à la confirmation.')}
          </Typo>
        </View>
        <Switch
          value={partage}
          onValueChange={onPartage}
          trackColor={{ true: c.laiton, false: c.surfaceAlt }}
          thumbColor={c.texte}
          accessibilityLabel={t('Partager mon adresse dès la demande')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pile: { gap: spacing.sm },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  plein: { flex: 1, gap: 2 },
});
