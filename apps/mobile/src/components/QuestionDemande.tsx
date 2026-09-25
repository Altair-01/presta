import { View, StyleSheet, Switch } from 'react-native';
import type { ChampDemande } from '@presta/types';
import { Typo } from './Typo';
import { Champ } from './Champ';
import { Chip } from './Badge';
import { spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

interface QuestionProps {
  champ: ChampDemande;
  valeur: string;
  onChange: (valeur: string) => void;
}

/**
 * Une question posée au client, rendue selon son type. Chaque métier a les
 * siennes : un plombier demande la nature de la panne, un traiteur le nombre
 * d'invités. Les réponses voyagent en texte, le serveur les relit.
 */
export function QuestionDemande({ champ, valeur, onChange }: QuestionProps) {
  const { c } = useTheme();
  const indication = champ.requis ? champ.aide : champ.aide ?? t('Facultatif');

  switch (champ.type) {
    case 'choix':
      return (
        <View style={styles.bloc}>
          <Typo niveau="subheadline">{champ.libelle}</Typo>
          <View style={styles.chips}>
            {(champ.choix ?? []).map((choix) => (
              <Chip
                key={choix}
                libelle={choix}
                actif={valeur === choix}
                onPress={() => onChange(valeur === choix ? '' : choix)}
              />
            ))}
          </View>
        </View>
      );

    case 'oui_non':
      return (
        <View style={styles.bascule}>
          <View style={styles.plein}>
            <Typo niveau="body">{champ.libelle}</Typo>
            {champ.aide ? (
              <Typo niveau="footnote" ton="secondaire">
                {champ.aide}
              </Typo>
            ) : null}
          </View>
          <Switch
            value={valeur === 'true'}
            onValueChange={(v) => onChange(v ? 'true' : 'false')}
            trackColor={{ true: c.laiton, false: c.surfaceAlt }}
            thumbColor={c.texte}
            accessibilityLabel={champ.libelle}
          />
        </View>
      );

    case 'photos':
      // Pas de dépôt avant la demande : les photos rejoignent la conversation,
      // qui existe dès l'envoi et sait déjà les recevoir.
      return (
        <View style={styles.bloc}>
          <Typo niveau="subheadline">{champ.libelle}</Typo>
          <Typo niveau="footnote" ton="secondaire">
            {t('Vous pourrez joindre vos photos dans la conversation, juste après l’envoi.')}</Typo>
        </View>
      );

    case 'nombre':
      return (
        <Champ
          libelle={champ.libelle}
          value={valeur}
          onChangeText={(t) => onChange(t.replace(/\D/g, ''))}
          placeholder={indication}
          keyboardType="number-pad"
          maxLength={7}
        />
      );

    case 'texte_long':
      return (
        <Champ
          libelle={champ.libelle}
          value={valeur}
          onChangeText={onChange}
          placeholder={indication}
          multiline
          maxLength={1000}
          style={styles.long}
        />
      );

    default:
      // texte, lieu, et date quand elle n'est pas portée par le calendrier.
      return (
        <Champ
          libelle={champ.libelle}
          value={valeur}
          onChangeText={onChange}
          placeholder={champ.type === 'date' ? t('JJ/MM/AAAA') : indication}
          maxLength={champ.type === 'date' ? 10 : 200}
        />
      );
  }
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  bloc: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  bascule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  long: { minHeight: 88, textAlignVertical: 'top' },
});
