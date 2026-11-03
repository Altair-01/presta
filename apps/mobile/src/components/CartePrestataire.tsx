import { useState } from 'react';
import { Animated, View, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { BadgeVerifie } from './Badge';
import { radius, spacing, useTheme } from '../theme';
import { fcfa } from '../lib/format';
import type { EtatJour, ResultatRecherche } from '../lib/recherche';
import { locale, t } from '../lib/langue';
import { vignette } from '../lib/photos';
import { useAppui, useFonduImage } from '../lib/mouvement';

/**
 * Disponibilité d'un jour donné : point plein, point creux ou mot barré —
 * l'état se lit sans distinguer le vert du laiton.
 */
export function IndicateurDispo({ etat, aujourdhui, horairesPublies }: { etat: EtatJour; aujourdhui: boolean; horairesPublies?: boolean | null }) {
  const { c } = useTheme();
  // Sans horaires publiés, « libre » n'est qu'une disponibilité supposée (27/10/2026).
  const aConfirmer = etat === 'libre' && horairesPublies === false;
  const libre = etat === 'libre' && !aConfirmer;
  const couleur = libre ? c.succes : etat === 'pris' ? c.erreur : c.texteSecondaire;
  const libelle = aConfirmer
    ? t('Date à confirmer')
    : libre
    ? aujourdhui
      ? t('Disponible aujourd’hui')
      : t('Disponible ce jour')
    : etat === 'pris'
      ? t('Complet')
      : etat === 'ferme'
        ? t('Fermé ce jour')
        : t('Date passée');

  return (
    <View
      style={[
        styles.dispo,
        { borderColor: libre ? c.succes : c.bordure, backgroundColor: libre ? c.statuts.confirmee.fond : 'transparent' },
      ]}
    >
      <View
        style={[
          styles.point,
          libre ? { backgroundColor: couleur } : { borderWidth: 2, borderColor: couleur },
        ]}
      />
      <Typo niveau="caption1" couleur={couleur} style={styles.gras}>
        {libelle}
      </Typo>
    </View>
  );
}

interface CarteProps {
  prestataire: ResultatRecherche;
  onOuvrir: () => void;
  /** Conservé pour les appelants ; la carte n'a plus de bouton (on réserve depuis la fiche). */
  onReserver?: () => void;
  /** Carrousel de l'accueil ou colonne d'une grille : largeur fixe. Sinon, pleine largeur. */
  largeur?: number;
  aujourdhui?: boolean;
}

/**
 * Disponibilité du jour recherché, en bas de carte : la forme change autant que la
 * couleur (rond vert « Libre », carré rouge « Complet », carré éteint « Fermé »).
 */
function Dispo({ etat, horairesPublies }: { etat: EtatJour; horairesPublies?: boolean | null }) {
  const { c } = useTheme();
  if (etat === 'passe') return null;
  // Sans horaires publiés : rond creux « À confirmer », jamais « Libre » (27/10/2026).
  const aConfirmer = etat === 'libre' && horairesPublies === false;
  const libre = etat === 'libre' && !aConfirmer;
  const couleur = libre ? c.succes : etat === 'pris' ? c.erreur : c.texteSecondaire;
  return (
    <View style={styles.dispoCarte}>
      <View
        style={[
          libre || aConfirmer ? styles.rond : styles.carre,
          aConfirmer ? { borderWidth: 1.5, borderColor: couleur } : { backgroundColor: couleur },
        ]}
      />
      <Typo niveau="footnote" couleur={couleur} style={styles.gras}>
        {aConfirmer ? t('À confirmer') : libre ? t('Libre') : etat === 'pris' ? t('Complet') : t('Fermé')}
      </Typo>
    </View>
  );
}

/**
 * Carte prestataire (charte « Orange », écran 02) : photo 104 × 120 à gauche ; à droite,
 * badge vérifié et note, nom, quartier, puis tarif et disponibilité du jour. Toute la carte
 * ouvre la fiche, d'où l'on réserve.
 */
export function CartePrestataire({ prestataire: p, onOuvrir, largeur }: CarteProps) {
  const { c } = useTheme();
  // La vignette (ANO-035) ; l'original si elle manque (photo d'une version antérieure).
  const [original, setOriginal] = useState(false);
  const { transformation, onPressIn, onPressOut } = useAppui();
  // Pas d'apparition animée de la carte : les listes se rouvrent souvent, elle se répéterait.
  const fondu = useFonduImage();
  const image = p.photo ? (original ? p.photo : vignette(p.photo)) : undefined;
  const lieu = p.quartier || p.ville || '';
  const note =
    p.note_moyenne !== null && p.nb_avis > 0
      ? Number(p.note_moyenne).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : null;

  return (
    <Animated.View style={[transformation, largeur ? { width: largeur } : styles.pleine]}>
    <Pressable
      onPress={onOuvrir}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={[p.nom_entreprise, p.metier, lieu, note ? t('note {note} sur 5', { note: note }) : t('Nouveau'), t('vérifié')]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.carte,
        { backgroundColor: c.surface, shadowColor: c.ombre },
        pressed && styles.presse,
      ]}
    >
      <View style={[styles.photo, { backgroundColor: c.surfaceAlt }]}>
        {image ? (
          <Animated.Image
            source={{ uri: image }}
            style={[StyleSheet.absoluteFill, { opacity: fondu.opacite }]}
            resizeMode="cover"
            onLoadStart={fondu.onLoadStart}
            onLoad={fondu.onLoad}
            onError={() => p.photo && image !== p.photo && setOriginal(true)}
          />
        ) : (
          <Icone nom="image-outline" taille={24} couleur={c.texteDesactive} />
        )}
      </View>

      <View style={styles.corps}>
        <View style={styles.ligne}>
          <BadgeVerifie taille="pilule" />
          {note ? (
            <View style={styles.note}>
              <Icone nom="star" taille={13} couleur={c.texte} />
              <Typo niveau="footnote" chiffres style={styles.gras}>
                {p.nb_avis ? `${note} (${p.nb_avis})` : note}
              </Typo>
            </View>
          ) : (
            <Typo niveau="footnote" style={styles.gras}>
              {t('Nouveau')}</Typo>
          )}
        </View>
        <Typo niveau="headline" numberOfLines={2}>
          {p.nom_entreprise}
        </Typo>
        <Typo niveau="footnote" ton="secondaire" numberOfLines={2}>
          {[p.metier, lieu].filter(Boolean).join(' · ')}
        </Typo>
        <View style={styles.bas}>
          {p.a_partir_de_fcfa !== null ? (
            <Typo niveau="callout" chiffres style={styles.tarif} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {fcfa(p.a_partir_de_fcfa)}
            </Typo>
          ) : (
            <View />
          )}
          {p.etat_jour ? <Dispo etat={p.etat_jour} horairesPublies={p.horaires_publies} /> : null}
        </View>
      </View>
    </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  carte: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: 10,
    borderRadius: 24,
    shadowOpacity: 0.35,
    shadowRadius: 11,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  pleine: { alignSelf: 'stretch' },
  presse: { opacity: 0.9 },
  photo: { width: 104, height: 120, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  corps: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 2 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 2 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bas: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  tarif: { fontWeight: '800', flexShrink: 1 },
  gras: { fontWeight: '600' },
  dispoCarte: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rond: { width: 8, height: 8, borderRadius: 4 },
  carre: { width: 8, height: 8, borderRadius: 1 },
  dispo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pilule,
    borderWidth: 1,
  },
  point: { width: 8, height: 8, borderRadius: 4 },
});
