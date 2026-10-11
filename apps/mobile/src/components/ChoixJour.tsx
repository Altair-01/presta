import { useFeuille } from '../lib/miseEnPage';
import { useState } from 'react';
import { Modal, View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typo } from './Typo';
import { Chip } from './Badge';
import { Calendrier } from './Calendrier';
import { BoutonIcone } from './EnTete';
import { radius, spacing, useTheme } from '../theme';
import { iso } from '../lib/calendrier';
import { dateCourte } from '../lib/format';
import { t } from '../lib/langue';

const AUCUN_ETAT = {};

function decaler(jours: number) {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  return iso(d);
}

/** Prochain samedi (aujourd'hui si on est samedi). */
function samedi() {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  return iso(d);
}

/** « Aujourd'hui », « Demain », « sam. 26 sept. » ou « Peu importe ». */
export function libelleJour(jour: string | null): string {
  if (!jour) return t('Peu importe');
  if (jour === decaler(0)) return t('Aujourd’hui');
  if (jour === decaler(1)) return t('Demain');
  return dateCourte(jour);
}

export const aujourdhui = () => decaler(0);

/** Feuille « Quand ? » : raccourcis, puis calendrier pour une date précise. */
export function ChoixJour({
  visible,
  jour,
  onChoisir,
  onFermer,
}: {
  visible: boolean;
  jour: string | null;
  onChoisir: (jour: string | null) => void;
  onFermer: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const feuille = useFeuille(radius.feuille);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [mois, setMois] = useState(new Date().getMonth());

  const choisir = (j: string | null) => {
    onChoisir(j);
    onFermer();
  };
  const raccourcis: { libelle: string; jour: string | null }[] = [
    { libelle: t('Aujourd’hui'), jour: decaler(0) },
    { libelle: t('Demain'), jour: decaler(1) },
    { libelle: t('Samedi'), jour: samedi() },
    { libelle: t('Peu importe'), jour: null },
  ];

  return (
    <Modal visible={visible} transparent animationType={feuille.animation} onRequestClose={onFermer}>
      <Pressable style={styles.voile} onPress={onFermer} accessibilityLabel={t('Fermer')} />
      <View style={[styles.feuille, feuille.style, { backgroundColor: c.surface, paddingBottom: (feuille.tablette ? 0 : insets.bottom) + spacing.md }]}>
        <View style={styles.entete}>
          <Typo niveau="title3" style={styles.plein}>
            {t('Quand ?')}</Typo>
          <BoutonIcone icone="close" libelle={t('Fermer')} onPress={onFermer} />
        </View>
        <View style={styles.chips}>
          {raccourcis.map((r) => (
            <Chip key={r.libelle} libelle={r.libelle} actif={r.jour === jour} onPress={() => choisir(r.jour)} />
          ))}
        </View>
        <Calendrier
          annee={annee}
          mois={mois}
          jours={AUCUN_ETAT}
          debut={jour}
          sansLegende
          onChoisir={choisir}
          onMois={(d) => {
            const x = new Date(annee, mois + d, 1);
            setAnnee(x.getFullYear());
            setMois(x.getMonth());
          }}
        />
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
    borderTopLeftRadius: radius.feuille,
    borderTopRightRadius: radius.feuille,
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  entete: { flexDirection: 'row', alignItems: 'center' },
  plein: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
