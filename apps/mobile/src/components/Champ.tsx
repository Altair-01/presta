import { View, TextInput, StyleSheet, type TextInputProps } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { radius, size, spacing, typeScale, useTheme } from '../theme';

interface ChampProps extends TextInputProps {
  libelle?: string;
  icone?: NomIcone;
  erreur?: string;
  /** Recherche en tête d'écran : forme pilule, 48 pt. */
  pilule?: boolean;
}

export function Champ({ libelle, icone, erreur, pilule, style, ...rest }: ChampProps) {
  const { c } = useTheme();
  return (
    <View style={styles.bloc}>
      {libelle ? (
        <Typo niveau="footnote" ton="secondaire">
          {libelle}
        </Typo>
      ) : null}
      <View
        style={[
          styles.champ,
          pilule && styles.pilule,
          { backgroundColor: c.surface, borderColor: erreur ? c.erreur : c.bordure },
        ]}
      >
        {icone ? <Icone nom={icone} taille={18} couleur={c.texteTertiaire} /> : null}
        <TextInput
          placeholderTextColor={c.texteTertiaire}
          style={[typeScale.body, styles.saisie, { color: c.texte }, style]}
          {...rest}
        />
      </View>
      {erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {erreur}
        </Typo>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: spacing.xs },
  champ: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.bouton,
    borderRadius: radius.champ,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  pilule: { minHeight: 48, borderRadius: radius.pilule, gap: spacing.sm },
  saisie: { flex: 1, paddingVertical: spacing.sm },
});
