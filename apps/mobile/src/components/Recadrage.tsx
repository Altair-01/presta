import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typo } from './Typo';
import { Button } from './Button';
import { Icone } from './Icone';
import { spacing, useTheme } from '../theme';
import { dimensions, type Cadre } from '../lib/image';
import { t } from '../lib/langue';

const ZOOM_MAX = 4;
const PAS_ZOOM = 1.25;

type Etat = { zoom: number; x: number; y: number };

/**
 * Recadrage de la photo de profil (carré, guide rond) et de la bannière (3:1), 15/10/2026.
 * L'image arrive déjà recadrée au centre, à la plus petite taille qui remplit le cadre : valider
 * tout de suite suffit. Un doigt déplace, deux doigts zooment ; les boutons − et + font de même
 * pour qui ne peut pas pincer. Rien ne sort du cadre : l'image le couvre toujours.
 */
export function Recadrage({
  uri,
  ratio,
  rond,
  titre,
  onValider,
  onAnnuler,
}: {
  uri: string | null;
  ratio: number;
  rond?: boolean;
  titre: string;
  onValider: (cadre: Cadre) => void;
  onAnnuler: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [taille, setTaille] = useState<{ width: number; height: number } | null>(null);
  const [zone, setZone] = useState<{ width: number; height: number } | null>(null);
  const [etat, setEtat] = useState<Etat>({ zoom: 1, x: 0, y: 0 });

  useEffect(() => {
    setTaille(null);
    setEtat({ zoom: 1, x: 0, y: 0 });
    if (uri) dimensions(uri).then(setTaille).catch(() => onAnnuler());
  }, [uri, onAnnuler]);

  // Le cadre : toute la largeur disponible (600 au plus), à la hauteur que donne le rapport.
  const cadre = useMemo(() => {
    if (!zone) return null;
    let largeur = Math.min(zone.width - 2 * spacing.ecran, 600);
    let hauteur = largeur / ratio;
    if (hauteur > zone.height * 0.8) {
      hauteur = zone.height * 0.8;
      largeur = hauteur * ratio;
    }
    return { largeur, hauteur };
  }, [zone, ratio]);

  // Échelle de base : l'image couvre juste le cadre (recadrage centré par défaut).
  const base = taille && cadre ? Math.max(cadre.largeur / taille.width, cadre.hauteur / taille.height) : 1;

  const borner = (e: Etat): Etat => {
    if (!taille || !cadre) return e;
    const zoom = Math.min(ZOOM_MAX, Math.max(1, e.zoom));
    const echelle = base * zoom;
    const margeX = (taille.width * echelle - cadre.largeur) / 2;
    const margeY = (taille.height * echelle - cadre.hauteur) / 2;
    return { zoom, x: Math.max(-margeX, Math.min(margeX, e.x)), y: Math.max(-margeY, Math.min(margeY, e.y)) };
  };
  const bornerRef = useRef(borner);
  bornerRef.current = borner;

  const depart = useRef<{ etat: Etat; ecart: number | null }>({ etat, ecart: null });
  const etatRef = useRef(etat);
  etatRef.current = etat;

  const ecart = (e: GestureResponderEvent) => {
    const [a, b] = e.nativeEvent.touches;
    return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : null;
  };

  const geste = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          depart.current = { etat: etatRef.current, ecart: ecart(e) };
        },
        onPanResponderMove: (e, g) => {
          const d = ecart(e);
          // Un deuxième doigt arrive en cours de geste : on repart de là.
          if (d && !depart.current.ecart) depart.current = { etat: etatRef.current, ecart: d };
          const { etat: e0, ecart: d0 } = depart.current;
          const zoom = d && d0 ? e0.zoom * (d / d0) : e0.zoom;
          setEtat(bornerRef.current({ zoom, x: e0.x + g.dx, y: e0.y + g.dy }));
        },
      }),
    [],
  );

  const zoomer = (facteur: number) => setEtat((e) => borner({ ...e, zoom: e.zoom * facteur }));

  function valider() {
    if (!taille || !cadre) return;
    const echelle = base * etat.zoom;
    // Bord gauche et haut du cadre, mesurés depuis le coin de l'image affichée.
    const gauche = (taille.width * echelle - cadre.largeur) / 2 - etat.x;
    const haut = (taille.height * echelle - cadre.hauteur) / 2 - etat.y;
    const width = Math.min(taille.width, Math.round(cadre.largeur / echelle));
    const height = Math.min(taille.height, Math.round(cadre.hauteur / echelle));
    onValider({
      originX: Math.max(0, Math.min(taille.width - width, Math.round(gauche / echelle))),
      originY: Math.max(0, Math.min(taille.height - height, Math.round(haut / echelle))),
      width,
      height,
    });
  }

  const echelle = base * etat.zoom;
  const place =
    taille && cadre
      ? ({
          position: 'absolute',
          width: taille.width * echelle,
          height: taille.height * echelle,
          left: (cadre.largeur - taille.width * echelle) / 2 + etat.x,
          top: (cadre.hauteur - taille.height * echelle) / 2 + etat.y,
        } as const)
      : undefined;

  return (
    <Modal visible={!!uri} animationType="slide" presentationStyle="fullScreen" onRequestClose={onAnnuler}>
      <View style={[styles.ecran, { backgroundColor: c.texte, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
        <Typo niveau="headline" couleur={c.fond} centre accessibilityRole="header">
          {titre}
        </Typo>
        <Typo niveau="footnote" couleur={c.fond} centre style={styles.aide}>
          {t('Déplacez la photo et zoomez pour choisir ce qui s’affiche.')}
        </Typo>

        <View style={styles.zone} onLayout={(e: LayoutChangeEvent) => setZone(e.nativeEvent.layout)} {...geste.panHandlers}>
          {uri && taille && cadre ? (
            <View
              style={{ width: cadre.largeur, height: cadre.hauteur }}
              accessible
              accessibilityLabel={t('Cadre de recadrage')}
              accessibilityHint={t('Utilisez les boutons Zoom avant et Zoom arrière, ou pincez avec deux doigts.')}
            >
              {/* Hors du cadre, la photo reste visible, voilée : on voit ce qu'on laisse. */}
              <Image source={{ uri }} style={[place, styles.voilee]} accessibilityIgnoresInvertColors />
              <View style={[StyleSheet.absoluteFill, styles.coupe, { borderRadius: rond ? cadre.hauteur / 2 : 0 }]}>
                <Image source={{ uri }} style={place} />
              </View>
              <View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: c.fond, borderRadius: rond ? cadre.hauteur / 2 : 0 }]}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.zoom}>
          <Pressable
            onPress={() => zoomer(1 / PAS_ZOOM)}
            accessibilityRole="button"
            accessibilityLabel={t('Zoom arrière')}
            style={[styles.boutonZoom, { backgroundColor: c.fond }]}
          >
            <Icone nom="remove" taille={24} couleur={c.texte} />
          </Pressable>
          <Typo niveau="subheadline" couleur={c.fond} chiffres style={styles.niveau}>
            {`${Math.round(etat.zoom * 100)} %`}
          </Typo>
          <Pressable
            onPress={() => zoomer(PAS_ZOOM)}
            accessibilityRole="button"
            accessibilityLabel={t('Zoom avant')}
            style={[styles.boutonZoom, { backgroundColor: c.fond }]}
          >
            <Icone nom="add" taille={24} couleur={c.texte} />
          </Pressable>
        </View>
        <View style={styles.actions}>
          <Button label={t('Valider le cadrage')} onPress={valider} disabled={!taille || !cadre} />
          <Button variante="secondaire" label={t('Annuler')} onPress={onAnnuler} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, paddingHorizontal: spacing.ecran, gap: spacing.sm },
  aide: { opacity: 0.85 },
  zone: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  coupe: { overflow: 'hidden' },
  voilee: { opacity: 0.3 },
  zoom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  niveau: { minWidth: 56, textAlign: 'center' },
  boutonZoom: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.xs, width: '100%', maxWidth: 520, alignSelf: 'center' },
});
