import { useFeuille } from '../lib/miseEnPage';
import { Modal, View, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { BoutonIcone } from './EnTete';
import { Chargement } from './Etat';
import { radius, size, spacing, useTheme } from '../theme';
import type { Region } from '../lib/regions';
import { t } from '../lib/langue';

/** Feuille de choix de la région, ou de tout le pays. */
export function ChoixRegion({
  visible,
  regions,
  region,
  onChoisir,
  onFermer,
}: {
  visible: boolean;
  regions: Region[] | null;
  region: string | null | undefined;
  onChoisir: (code: string | null) => void;
  onFermer: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const feuille = useFeuille(radius.feuille);

  const choisir = (code: string | null) => {
    onChoisir(code);
    onFermer();
  };

  const ligne = (code: string | null, nom: string, detail?: string) => {
    const actif = region === code || (code === null && region === null);
    return (
      <Pressable
        key={code ?? 'tout'}
        onPress={() => choisir(code)}
        accessibilityRole="radio"
        accessibilityState={{ selected: actif }}
        style={({ pressed }) => [styles.ligne, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
      >
        <View style={styles.texte}>
          <Typo niveau="body">{nom}</Typo>
          {detail ? (
            <Typo niveau="footnote" ton="tertiaire">
              {detail}
            </Typo>
          ) : null}
        </View>
        {actif ? <Icone nom="checkmark" taille={20} couleur={c.laitonTexte} /> : null}
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType={feuille.animation} onRequestClose={onFermer}>
      <Pressable style={styles.voile} onPress={onFermer} accessibilityLabel={t('Fermer')} />
      <View style={[styles.feuille, feuille.style, { backgroundColor: c.surface, paddingBottom: (feuille.tablette ? 0 : insets.bottom) + spacing.sm }]}>
        <View style={styles.entete}>
          <Typo niveau="title3" style={styles.plein}>
            {t('Votre région')}</Typo>
          <BoutonIcone icone="close" libelle={t('Fermer')} onPress={onFermer} />
        </View>
        {regions === null ? (
          <Chargement />
        ) : (
          <ScrollView style={styles.liste} contentContainerStyle={styles.contenu}>
            {ligne(null, t('Tout le Sénégal'), t('Chercher dans les 14 régions'))}
            <View style={[styles.separateur, { backgroundColor: c.separateur }]} />
            {regions.map((r) => ligne(r.code, r.nom))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Le voile couvre tout l'écran, derrière la feuille (sur tablette, de part et d'autre d'elle aussi).
  voile: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  // Tablette : une feuille de la largeur d'un téléphone, centrée (sans effet sur iPhone, plus étroit).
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
  texte: { flex: 1 },
  separateur: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
});
