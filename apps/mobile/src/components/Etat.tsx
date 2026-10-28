import { useEffect, useState } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { Button } from './Button';
import { spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

interface EtatProps {
  icone: NomIcone;
  titre: string;
  explication?: string;
  action?: { label: string; onPress: () => void };
  recours?: { label: string; onPress: () => void };
}

/**
 * États vides, d'erreur et système — même anatomie partout : marque, titre,
 * explication, action, recours secondaire. L'action est en secondaire : ces
 * états vivent souvent sur des écrans racine, où la couleur d'action appartient à l'onglet.
 */
export function Etat({ icone, titre, explication, action, recours }: EtatProps) {
  const { c } = useTheme();
  return (
    <View style={styles.etat}>
      <View style={[styles.marque, { backgroundColor: c.surface }]}>
        <Icone nom={icone} taille={28} couleur={c.laitonTexte} />
      </View>
      <Typo niveau="title3" centre>
        {titre}
      </Typo>
      {explication ? (
        <Typo niveau="subheadline" ton="secondaire" centre>
          {explication}
        </Typo>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button variante="secondaire" label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
      {recours ? <Button variante="discret" label={recours.label} onPress={recours.onPress} /> : null}
    </View>
  );
}

/**
 * `differe` : rien pendant 400 ms, puis l'indicateur. Un chargement court passe inaperçu au lieu
 * d'apparaître comme une page de plus avant l'écran attendu (« Réserver à nouveau », 28/10/2026).
 */
export function Chargement({ differe }: { differe?: boolean }) {
  const { c } = useTheme();
  const [visible, setVisible] = useState(!differe);
  useEffect(() => {
    if (!differe) return;
    const minuteur = setTimeout(() => setVisible(true), 400);
    return () => clearTimeout(minuteur);
  }, [differe]);
  return <View style={styles.etat}>{visible ? <ActivityIndicator color={c.laitonTexte} /> : null}</View>;
}

const styles = StyleSheet.create({
  etat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxxl,
  },
  marque: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  action: { alignSelf: 'stretch', marginTop: spacing.md },
});

/**
 * Chargement raté : on le dit, avec de quoi réessayer. Une liste vide à la
 * place ferait croire que les données n'existent plus (audit, ANO-002).
 */
export function EtatEchec({ onReessayer }: { onReessayer: () => void }) {
  return (
    <Etat
      icone="cloud-offline-outline"
      titre={t('Impossible de charger ces informations.')}
      explication={t('Rien n’a été modifié. Vérifiez votre connexion, puis réessayez.')}
      action={{ label: t('Réessayer'), onPress: onReessayer }}
    />
  );
}
