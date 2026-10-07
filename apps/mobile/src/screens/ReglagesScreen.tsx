import { useState } from 'react';
import Constants from 'expo-constants';
import { View, StyleSheet } from 'react-native';
import { Screen, Typo, Rangee, Button, EnTete, Champ } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { changerNom, useProfil } from '../lib/profil';
import { useNav } from '../navigation/hooks';
import { nomLangue, proposerLangues, t } from '../lib/langue';
import { proposerDeconnexionGlobale, proposerSuppressionCompte } from '../lib/deconnexion';

/** Réglages du compte : ce qui se règle, et ce qui se demande à l'équipe. */
export function ReglagesScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil, recharger } = useProfil();
  const version = Constants.expoConfig?.version ?? '—';
  // Le nom en cours de modification ; null hors modification.
  const [nom, setNom] = useState<string | null>(null);
  const [nomEnvoi, setNomEnvoi] = useState<{ encours: boolean; erreur?: string }>({ encours: false });

  async function enregistrerNom() {
    if (!session || nom === null) return;
    setNomEnvoi({ encours: true });
    const erreur = await changerNom(session.user.id, nom);
    setNomEnvoi({ encours: false, erreur: erreur ?? undefined });
    if (erreur) return;
    setNom(null);
    recharger();
  }

  return (
    <Screen scroll>
      <EnTete titre={t('Réglages')} />

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('COMPTE')}</Typo>
        <View style={styles.rangees}>
          {nom === null ? (
            <Rangee
              titre={t('Nom')}
              valeur={profil?.nom_complet || t('À renseigner')}
              onPress={() => {
                setNomEnvoi({ encours: false });
                setNom(profil?.nom_complet ?? '');
              }}
            />
          ) : (
            <View style={[styles.edition, { backgroundColor: c.surface }]}>
              <Champ
                libelle={t('Votre nom')}
                value={nom}
                onChangeText={setNom}
                autoFocus
                autoCapitalize="words"
                textContentType="name"
                maxLength={120}
              />
              <Typo niveau="footnote" ton="tertiaire">
                {t('C’est le nom que voient les personnes avec qui vous échangez.')}
              </Typo>
              {nomEnvoi.erreur ? (
                <Typo niveau="footnote" ton="erreur">
                  {nomEnvoi.erreur}
                </Typo>
              ) : null}
              <View style={styles.boutons}>
                <Button compact variante="discret" label={t('Annuler')} onPress={() => setNom(null)} />
                <Button compact label={t('Enregistrer')} loading={nomEnvoi.encours} onPress={enregistrerNom} />
              </View>
            </View>
          )}
          <Rangee titre={t('Adresse e-mail')} valeur={session?.user.email ?? '—'} onPress={() => navigation.navigate('Adresse')} />
          <Rangee
            titre={t('Mot de passe')}
            valeur={t('Modifier')}
            onPress={() => navigation.navigate('MotDePasseOublie')}
          />
          <Rangee titre={t('Notifications')} onPress={() => navigation.navigate('ReglagesNotifications')} />
          <Rangee titre={t('Appareils connectés')} onPress={() => navigation.navigate('Appareils')} />
          <Rangee titre={t('Personnes bloquées')} onPress={() => navigation.navigate('Blocages')} />
          <Rangee titre={t('Déconnecter tous les appareils')} onPress={proposerDeconnexionGlobale} />
        </View>
      </View>

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('APPLICATION')}</Typo>
        <View style={styles.rangees}>
          <Rangee titre={t('Langue')} valeur={nomLangue()} onPress={proposerLangues} />
          <Rangee titre={t('Apparence')} valeur={t('Sombre')} />
          <Rangee titre={t('Version')} valeur={version} />
        </View>
      </View>

      <View style={[styles.bloc, { backgroundColor: c.surface }]}>
        <Typo niveau="headline">{t('Supprimer mon compte')}</Typo>
        <Typo niveau="subheadline" ton="secondaire">
          {t('Vos coordonnées, votre fiche, vos photos et vos favoris sont effacés. Les réservations passées restent visibles par l’autre partie, sous « Compte supprimé ».')}
        </Typo>
        <Typo niveau="footnote" ton="tertiaire">
          {profil?.role === 'prestataire'
            ? t('Les réservations en cours doivent d’abord être soldées ou annulées ; votre fiche est retirée de la recherche.')
            : t('Les réservations en cours doivent d’abord être soldées ou annulées.')}
        </Typo>
        <Button
          variante="secondaire"
          label={t('Supprimer mon compte')}
          onPress={() => proposerSuppressionCompte(() => navigation.popToTop())}
        />
      </View>

      <Button variante="discret" label={t('Retour')} onPress={() => navigation.goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: spacing.xs },
  rangees: { gap: 2 },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  edition: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  boutons: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.xs },
});
