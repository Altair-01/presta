import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, Typo, Button, Icone, type NomIcone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

type Etape = { icone: NomIcone; titre: string; corps: string };

const ETAPES: Etape[] = [
  {
    icone: 'shield-checkmark-outline',
    titre: t('Des prestataires vérifiés'),
    corps:
      t('Identité, activité et réalisations sont contrôlées par l’équipe avant qu’un profil soit publié.'),
  },
  {
    icone: 'calendar-outline',
    titre: t('Des dates qui existent vraiment'),
    corps:
      t('Chaque prestataire tient son planning à jour. Vous ne demandez que des créneaux réellement ouverts.'),
  },
  {
    icone: 'chatbubbles-outline',
    titre: t('Tout au même endroit'),
    corps:
      t('Votre demande ouvre la conversation avec le prestataire, et vous suivez la réservation jusqu’au bout.'),
  },
];

/** Trois écrans d'accueil, vus une seule fois. On peut les passer. */
export function OnboardingScreen({ onTermine }: { onTermine: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const etape = ETAPES[index];
  const dernier = index === ETAPES.length - 1;

  return (
    <Screen padded={false}>
      {/* Le haut est déjà dans la zone sûre de Screen : seul le bas en a besoin (27/10/2026). */}
      <View style={[styles.contenu, { paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.barre}>
          <Pressable onPress={onTermine} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Passer l’introduction')}>
            <Typo niveau="subheadline" ton="secondaire">
              {t('Passer')}</Typo>
          </Pressable>
        </View>

        <View style={styles.centre}>
          <View style={[styles.vignette, { backgroundColor: c.surface, borderColor: c.laiton }]}>
            <Icone nom={etape.icone} taille={54} couleur={c.laitonTexte} />
          </View>
          <Typo niveau="title1" centre accessibilityRole="header">
            {etape.titre}
          </Typo>
          <Typo niveau="body" ton="secondaire" centre>
            {etape.corps}
          </Typo>
        </View>

        <View style={styles.bas}>
          <View style={styles.points} accessible accessibilityLabel={t('Étape {n} sur {total}', { n: index + 1, total: ETAPES.length })}>
            {ETAPES.map((e, i) => (
              <View
                key={e.titre}
                style={[
                  styles.point,
                  i === index
                    ? { backgroundColor: c.laiton, width: 22 }
                    : { backgroundColor: c.surfaceAlt },
                ]}
              />
            ))}
          </View>
          <Button
            label={dernier ? t('Découvrir les prestataires') : t('Continuer')}
            onPress={() => (dernier ? onTermine() : setIndex(index + 1))}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { flex: 1, paddingHorizontal: spacing.ecran, width: '100%', maxWidth: 640, alignSelf: 'center' },
  barre: { flexDirection: 'row', justifyContent: 'flex-end', minHeight: 44, alignItems: 'center' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  vignette: {
    width: 124,
    height: 124,
    borderRadius: radius.conteneur,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  bas: { gap: spacing.md },
  points: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  point: { width: 8, height: 8, borderRadius: 4 },
});
