import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen, Typo, Button, EnTete, Chargement, Etat } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useBlocages, debloquer } from '../lib/blocages';
import { useSession } from '../lib/useSession';
import { locale, t } from '../lib/langue';

/** Personnes bloquées : on les retrouve ici, et on lève le blocage. */
export function BlocagesScreen() {
  const { c } = useTheme();
  const { session } = useSession();
  const { blocages, recharger } = useBlocages();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useFocusEffect(useCallback(() => recharger(), [recharger]));

  async function lever(personne: string) {
    if (!session) return;
    setEnCours(personne);
    setErreur(null);
    const ok = await debloquer(personne, session.user.id);
    setEnCours(null);
    if (!ok) setErreur(t('Blocage non levé. Vérifiez votre connexion, puis réessayez.'));
    recharger();
  }

  return (
    <Screen scroll>
      <EnTete titre={t('Personnes bloquées')} sousTitre={t('Elles ne peuvent plus vous écrire ni vous envoyer de demande.')} />
      {blocages === null ? (
        <Chargement />
      ) : blocages.length === 0 ? (
        <Etat
          icone="hand-left-outline"
          titre={t('Personne n’est bloqué')}
          explication={t('Pour bloquer quelqu’un, ouvrez votre conversation avec cette personne, puis le menu en haut à droite.')}
        />
      ) : (
        <View style={styles.liste}>
          {blocages.map((b) => (
            <View key={b.personne} style={[styles.rangee, { backgroundColor: c.surface }]}>
              <View style={styles.plein}>
                <Typo niveau="body">{b.nom}</Typo>
                <Typo niveau="footnote" ton="tertiaire">
                  {t('Bloqué le {date}', { date: new Date(b.bloque_le).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) })}
                </Typo>
              </View>
              <Button compact variante="discret" label={t('Débloquer')} loading={enCours === b.personne} onPress={() => lever(b.personne)} />
            </View>
          ))}
        </View>
      )}
      {erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {erreur}
        </Typo>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  liste: { gap: spacing.xs },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.carte,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
