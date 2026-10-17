import { useState, type ReactNode } from 'react';
import { View, TextInput, Pressable, StyleSheet, type TextInputProps } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { Mention, texteMention } from './Mention';
import { radius, size, spacing, typeScale, useTheme } from '../theme';
import { t } from '../lib/langue';

interface ChampProps extends TextInputProps {
  libelle?: string;
  icone?: NomIcone;
  erreur?: string;
  /** Règle à respecter, sous le champ ; l'erreur, quand il y en a une, la remplace. */
  aide?: string;
  /** Recherche en tête d'écran : forme pilule, 48 pt. */
  pilule?: boolean;
  /** Dans un formulaire qui mêle les deux : « obligatoire » ou « facultatif » à côté du libellé. */
  requis?: boolean;
  /** Élément en tête du champ, dans son cadre (l'indicatif d'un numéro de téléphone). */
  prefixe?: ReactNode;
}

/**
 * Champ de saisie. Un mot de passe (`secureTextEntry`) est masqué par défaut,
 * avec un bouton Afficher / Masquer (retour des testeurs, 05/10/2026) : la
 * valeur ne bouge pas, le clavier reste ouvert.
 */
export function Champ({ libelle, icone, erreur, aide, pilule, requis, prefixe, style, secureTextEntry, ...rest }: ChampProps) {
  const { c } = useTheme();
  const [visible, setVisible] = useState(false);
  const motDePasse = !!secureTextEntry;
  const annonce = libelle && requis !== undefined ? `${libelle}, ${texteMention(requis)}` : libelle;
  // iOS viderait le champ à la première frappe après le masquage : le module
  // local modules/mot-de-passe l'en empêche.
  return (
    <View style={styles.bloc}>
      {libelle ? (
        <View style={styles.libelle}>
          <Typo niveau="footnote" ton="secondaire">
            {libelle}
          </Typo>
          {requis !== undefined ? <Mention requis={requis} /> : null}
        </View>
      ) : null}
      <View
        style={[
          styles.champ,
          pilule && styles.pilule,
          motDePasse && styles.avecBouton,
          prefixe ? styles.avecPrefixe : null,
          { backgroundColor: c.surface, borderColor: erreur ? c.erreur : c.bordure },
        ]}
      >
        {prefixe}
        {icone ? <Icone nom={icone} taille={18} couleur={c.texteTertiaire} /> : null}
        <TextInput
          placeholderTextColor={c.texteTertiaire}
          style={[typeScale.body, styles.saisie, { color: c.texte }, style]}
          accessibilityLabel={annonce}
          secureTextEntry={motDePasse && !visible}
          // Affiché en clair, un mot de passe ne doit être ni corrigé ni mis en majuscule.
          {...(motDePasse ? { autoCapitalize: 'none' as const, autoCorrect: false, spellCheck: false } : {})}
          {...rest}
        />
        {motDePasse ? (
          <Pressable
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? t('Masquer le mot de passe') : t('Afficher le mot de passe')}
            style={styles.oeil}
          >
            <Icone nom={visible ? 'eye-off-outline' : 'eye-outline'} taille={22} couleur={c.texteSecondaire} />
          </Pressable>
        ) : null}
      </View>
      {erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {erreur}
        </Typo>
      ) : aide ? (
        <Typo niveau="footnote" ton="secondaire">
          {aide}
        </Typo>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: spacing.xs },
  libelle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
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
  // Le bouton touche le bord droit : sa cible fait 44 pt de côté.
  avecBouton: { paddingRight: 0 },
  avecPrefixe: { paddingLeft: 0 },
  saisie: { flex: 1, paddingVertical: spacing.sm },
  oeil: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
