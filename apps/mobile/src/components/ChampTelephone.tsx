import { useState } from 'react';
import { Modal, View, Pressable, ScrollView, StyleSheet, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INDICATIFS } from '@presta/schemas';
import { useFeuille } from '../lib/miseEnPage';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { Champ } from './Champ';
import { BoutonIcone } from './EnTete';
import { radius, size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

/**
 * Numéro de portable : l'indicatif se choisit dans une liste (bouton « +221 ▾ » en tête du champ),
 * le numéro se tape à côté. Remplace la rangée d'indicatifs qui défilait (retour du 17/10/2026).
 */
export function ChampTelephone({
  indicatif,
  onIndicatif,
  libelle,
  erreur,
  aide,
  ...rest
}: {
  indicatif: string;
  onIndicatif: (code: string) => void;
  libelle?: string;
  erreur?: string;
  aide?: string;
} & Omit<TextInputProps, 'keyboardType'>) {
  const { c } = useTheme();
  const [ouvert, setOuvert] = useState(false);
  const pays = INDICATIFS.find((i) => i.code === indicatif)?.pays;

  return (
    <>
      <Champ
        libelle={libelle}
        erreur={erreur}
        aide={aide}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={20}
        placeholder={indicatif === '+221' ? '77 123 45 67' : undefined}
        prefixe={
          <Pressable
            onPress={() => setOuvert(true)}
            accessibilityRole="button"
            accessibilityLabel={t('Indicatif : {pays} ({code}). Changer', { pays: pays ? t(pays) : indicatif, code: indicatif })}
            style={[styles.indicatif, { borderRightColor: c.bordure }]}
          >
            <Typo niveau="body">{indicatif}</Typo>
            <Icone nom="chevron-down" taille={16} couleur={c.texteSecondaire} />
          </Pressable>
        }
        {...rest}
      />
      <ChoixIndicatif
        visible={ouvert}
        indicatif={indicatif}
        onChoisir={onIndicatif}
        onFermer={() => setOuvert(false)}
      />
    </>
  );
}

/** Feuille de choix de l'indicatif (même présentation que le choix de la région). */
function ChoixIndicatif({
  visible,
  indicatif,
  onChoisir,
  onFermer,
}: {
  visible: boolean;
  indicatif: string;
  onChoisir: (code: string) => void;
  onFermer: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const feuille = useFeuille(radius.feuille);

  return (
    <Modal visible={visible} transparent animationType={feuille.animation} onRequestClose={onFermer}>
      <Pressable style={[styles.voile, { backgroundColor: c.voile }]} onPress={onFermer} accessibilityLabel={t('Fermer')} />
      <View style={[styles.feuille, feuille.style, { backgroundColor: c.surface, paddingBottom: (feuille.tablette ? 0 : insets.bottom) + spacing.sm }]}>
        <View style={styles.entete}>
          <Typo niveau="title3" style={styles.plein}>
            {t('Indicatif')}
          </Typo>
          <BoutonIcone icone="close" libelle={t('Fermer')} onPress={onFermer} />
        </View>
        <ScrollView style={styles.liste} contentContainerStyle={styles.contenu}>
          {INDICATIFS.map((i) => {
            const actif = i.code === indicatif;
            return (
              <Pressable
                key={i.code}
                onPress={() => {
                  onChoisir(i.code);
                  onFermer();
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: actif }}
                style={({ pressed }) => [styles.ligne, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
              >
                <Typo niveau="body" style={styles.plein}>
                  {t(i.pays)}
                </Typo>
                <Typo niveau="body" ton="secondaire" style={styles.code}>
                  {i.code}
                </Typo>
                <View style={styles.coche}>{actif ? <Icone nom="checkmark" taille={20} couleur={c.laitonTexte} /> : null}</View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  indicatif: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    alignSelf: 'stretch',
    minWidth: size.cible,
    paddingHorizontal: spacing.md,
    marginRight: spacing.xs,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  voile: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  feuille: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    marginTop: 'auto',
    maxHeight: '75%',
    borderTopLeftRadius: radius.feuille,
    borderTopRightRadius: radius.feuille,
    paddingTop: spacing.sm,
  },
  entete: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.ecran },
  plein: { flex: 1 },
  liste: { flexGrow: 0 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.md },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.cible,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
    marginHorizontal: -spacing.xs,
    borderRadius: radius.champ,
  },
  code: { fontVariant: ['tabular-nums'] },
  coche: { width: 20 },
});
