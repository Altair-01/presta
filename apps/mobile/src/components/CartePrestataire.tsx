import { useMiseEnPage } from '../lib/miseEnPage';
import { useState } from 'react';
import { View, Image, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { Button } from './Button';
import { BadgeVerifie } from './Badge';
import { radius, spacing, useTheme } from '../theme';
import { fcfa } from '../lib/format';
import type { EtatJour, ResultatRecherche } from '../lib/recherche';
import { locale, t } from '../lib/langue';
import { vignette } from '../lib/photos';

/**
 * Disponibilité d'un jour donné : point plein, point creux ou mot barré —
 * l'état se lit sans distinguer le vert du laiton.
 */
export function IndicateurDispo({ etat, aujourdhui }: { etat: EtatJour; aujourdhui: boolean }) {
  const { c } = useTheme();
  const libre = etat === 'libre';
  const couleur = libre ? c.succes : etat === 'pris' ? c.erreur : c.texteSecondaire;
  const libelle = libre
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
  onReserver: () => void;
  /** Carrousel de l'accueil ou colonne d'une grille : largeur fixe. Sinon, pleine largeur. */
  largeur?: number;
  aujourdhui?: boolean;
}

/**
 * Carte prestataire : bandeau photo avec badge vérifié, nom et note, métier et
 * lieu, tarif, disponibilité du jour recherché, action Réserver.
 */
export function CartePrestataire({ prestataire: p, onOuvrir, onReserver, largeur, aujourdhui = false }: CarteProps) {
  const { c } = useTheme();
  // Tablette : la photo garde des proportions lisibles (un peu moins de la moitié de la largeur de la
  // carte, bornée) au lieu du bandeau de 68 points pensé pour le téléphone, et
  // l'action Réserver reste à sa taille plutôt que de s'étirer sur la carte.
  const { tablette } = useMiseEnPage();
  const hauteurBandeau = tablette && largeur ? Math.round(Math.min(170, Math.max(112, largeur * 0.42))) : 68;
  // La vignette (ANO-035) ; l'original si elle manque (photo d'une version antérieure).
  const [original, setOriginal] = useState(false);
  const image = p.photo ? (original ? p.photo : vignette(p.photo)) : undefined;
  const lieu = [p.quartier, p.ville].filter(Boolean).join(', ');
  const note =
    p.note_moyenne !== null && p.nb_avis > 0
      ? Number(p.note_moyenne).toLocaleString(locale(), { minimumFractionDigits: 1 })
      : null;

  return (
    <Pressable
      onPress={onOuvrir}
      accessibilityRole="button"
      accessibilityLabel={[p.nom_entreprise, p.metier, lieu, note ? t('note {note} sur 5', { note: note }) : 'nouveau', t('vérifié')]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.carte,
        largeur ? { width: largeur } : styles.pleine,
        { backgroundColor: pressed ? c.surfaceAlt : c.surface },
      ]}
    >
      <View style={[styles.bandeau, { height: hauteurBandeau, backgroundColor: c.surfaceHaute }]}>
        {p.photo ? (
          // La photo entière, sur un fond flou tiré d'elle-même : rien n'est rogné.
          <>
            <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={16} />
            <View style={[StyleSheet.absoluteFill, styles.voile, { backgroundColor: c.fond }]} />
            <Image
              source={{ uri: image }}
              style={StyleSheet.absoluteFill}
              resizeMode="contain"
              onError={() => p.photo && image !== p.photo && setOriginal(true)}
            />
          </>
        ) : (
          <Icone nom="image-outline" taille={22} couleur={c.texteDesactive} />
        )}
        <View style={styles.badge}>
          <BadgeVerifie taille="pilule" />
        </View>
      </View>

      <View style={[styles.corps, tablette && styles.corpsTablette]}>
        <View style={styles.ligne}>
          <Typo niveau="headline" numberOfLines={1} style={styles.nom}>
            {p.nom_entreprise}
          </Typo>
          {note ? (
            <View style={styles.note}>
              <Icone nom="star" taille={14} couleur={c.laiton} />
              <Typo niveau="subheadline" chiffres style={styles.gras}>
                {note}
              </Typo>
            </View>
          ) : (
            <Typo niveau="footnote" ton="tertiaire">
              {t('Nouveau')}</Typo>
          )}
        </View>
        <Typo niveau="footnote" ton="secondaire" numberOfLines={1}>
          {[p.metier, lieu].filter(Boolean).join(' · ')}
        </Typo>
        {p.a_partir_de_fcfa !== null ? (
          <Typo niveau="subheadline" couleur={c.laitonTexte} chiffres style={styles.gras}>
            {t('dès {prix}', { prix: fcfa(p.a_partir_de_fcfa) })}
          </Typo>
        ) : null}
        {p.etat_jour ? <IndicateurDispo etat={p.etat_jour} aujourdhui={aujourdhui} /> : null}
        {/* Sur tablette, l'action s'aligne en bas de chaque carte d'une même rangée. */}
        <View style={tablette ? styles.actionTablette : undefined}>
          <Button
            variante="secondaire"
            compact={tablette}
            label={t('Réserver')}
            onPress={onReserver}
            disabled={p.etat_jour === 'pris' || p.etat_jour === 'ferme'}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: 18, overflow: 'hidden' },
  pleine: { alignSelf: 'stretch' },
  bandeau: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  voile: { opacity: 0.35 },
  badge: { position: 'absolute', top: 10, left: 10 },
  corps: { padding: spacing.sm, gap: 6 },
  corpsTablette: { flexGrow: 1 },
  actionTablette: { marginTop: 'auto', paddingTop: spacing.xxs, alignSelf: 'flex-start' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  nom: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  gras: { fontWeight: '600' },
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
