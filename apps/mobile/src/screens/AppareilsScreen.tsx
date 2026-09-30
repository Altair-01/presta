import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { decrireAppareil } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Chargement } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { locale, t } from '../lib/langue';

type Session = { id: string; creee_le: string; active_le: string; appareil: string | null; adresse: string | null; courante: boolean };

function nom(agent: string | null): string {
  const a = decrireAppareil(agent);
  if (a.genre === 'application') return a.systeme ? t('Application sur {systeme}', { systeme: a.systeme }) : t('Application Presta Konnect');
  if (a.genre === 'navigateur') return a.systeme ? t('{navigateur} sur {systeme}', { navigateur: a.navigateur!, systeme: a.systeme }) : a.navigateur!;
  return t('Navigateur, site prestakonnect.com');
}

/**
 * Appareils connectés au compte : téléphones et navigateurs, avec leur
 * dernière activité. On en déconnecte un à distance (téléphone perdu,
 * ordinateur partagé) ; il perd l'accès au plus tard dans l'heure.
 */
export function AppareilsScreen() {
  const { c } = useTheme();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [fermeture, setFermeture] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(() => {
    supabase.rpc('mes_sessions').then(({ data }) => setSessions((data ?? []) as Session[]));
  }, []);
  useFocusEffect(charger);

  async function fermer(id: string) {
    setFermeture(id);
    setErreur(null);
    const { error } = await supabase.rpc('fermer_une_session', { session: id });
    setFermeture(null);
    if (error) setErreur(t('Appareil non déconnecté. Vérifiez votre connexion, puis réessayez.'));
    charger();
  }

  return (
    <Screen scroll>
      <EnTete titre={t('Appareils connectés')} sousTitre={t('Où votre compte est ouvert en ce moment.')} />
      {sessions === null ? (
        <Chargement />
      ) : (
        <View style={styles.liste}>
          {sessions.map((s) => (
            <View key={s.id} style={[styles.rangee, { backgroundColor: c.surface }]}>
              <View style={styles.plein}>
                <Typo niveau="body">
                  {nom(s.appareil)}
                  {s.courante ? <Typo niveau="body" ton="secondaire">{` · ${t('cet appareil')}`}</Typo> : null}
                </Typo>
                <Typo niveau="footnote" ton="tertiaire">
                  {t('Dernière activité : {date}', {
                    date: new Date(s.active_le).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
                  })}
                  {s.adresse ? ` · ${s.adresse}` : ''}
                </Typo>
              </View>
              {s.courante ? null : (
                <Button compact variante="discret" label={t('Déconnecter')} loading={fermeture === s.id} onPress={() => fermer(s.id)} />
              )}
            </View>
          ))}
        </View>
      )}
      {erreur ? (
        <Typo niveau="footnote" ton="erreur">
          {erreur}
        </Typo>
      ) : null}
      <Typo niveau="footnote" ton="tertiaire">
        {t('Un appareil déconnecté ici perd l’accès au compte dans l’heure. Pour tout fermer d’un coup : Réglages, « Déconnecter tous les appareils ».')}
      </Typo>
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
