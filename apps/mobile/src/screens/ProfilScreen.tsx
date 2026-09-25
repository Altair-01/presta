import { useCallback, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Screen, Typo, Rangee, Button, EnTete } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useProfil } from '../lib/profil';
import { useMaFiche } from '../lib/prestataire';
import { LIBELLES_STATUT_VERIFICATION, useDossiersAExaminer, useMaVerification } from '../lib/verification';
import { useNav } from '../navigation/hooks';
import { Avatar } from './MessagesScreen';

const libellesRole = { client: 'Client', prestataire: 'Prestataire', admin: 'Équipe Presta Konnect' };

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={styles.groupe}>
      <Typo niveau="footnote" ton="secondaire" style={styles.titreGroupe}>
        {titre}
      </Typo>
      <View style={styles.rangees}>{children}</View>
    </View>
  );
}

export function ProfilScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const { fiche, recharger } = useMaFiche();
  const { verification, recharger: rechargerVerification } = useMaVerification(fiche?.id);
  const { dossiers, recharger: rechargerDossiers } = useDossiersAExaminer();
  // Retour de « Ma fiche » ou du dossier : l'état (créée, soumise, publiée) doit suivre.
  useFocusEffect(
    useCallback(() => {
      recharger();
      rechargerVerification();
      if (profil?.role === 'admin') rechargerDossiers();
    }, [recharger, rechargerVerification, rechargerDossiers, profil?.role]),
  );

  const preferences = (
    <Groupe titre="Préférences">
      <Rangee titre="Langue" valeur="Français" />
    </Groupe>
  );

  if (!session) {
    return (
      <Screen scroll sousTabBar>
        <EnTete racine titre="Profil" />
        <View style={[styles.carte, { backgroundColor: c.surface }]}>
          <Typo niveau="title3">Bienvenue sur Presta Konnect</Typo>
          <Typo niveau="subheadline" ton="secondaire">
            Créez un compte pour réserver, échanger avec les prestataires et suivre vos demandes.
          </Typo>
          <View style={styles.actions}>
            <Button
              variante="secondaire"
              label="Se connecter"
              onPress={() => navigation.navigate('Auth', { mode: 'connexion' })}
            />
            <Button
              variante="discret"
              label="Créer un compte"
              onPress={() => navigation.navigate('Auth', { mode: 'inscription' })}
            />
          </View>
        </View>
        {preferences}
      </Screen>
    );
  }

  const nom = profil?.nom_complet ?? session.user.email ?? 'Mon compte';

  return (
    <Screen scroll sousTabBar>
      <EnTete racine titre="Profil" />
      <View style={[styles.identite, { backgroundColor: c.surface }]}>
        <Avatar nom={nom} />
        <View style={styles.plein}>
          <Typo niveau="headline">{nom}</Typo>
          <Typo niveau="subheadline" ton="secondaire">
            {profil ? libellesRole[profil.role] : ' '}
            {session.user.email && profil?.nom_complet ? ` · ${session.user.email}` : ''}
          </Typo>
        </View>
      </View>

      {profil?.role === 'prestataire' ? (
        <Groupe titre="Espace prestataire">
          <Rangee
            titre={fiche ? 'Ma fiche' : 'Créer ma fiche'}
            valeur={fiche ? (fiche.verifie ? 'Publiée' : 'Non publiée') : undefined}
            onPress={() => navigation.navigate('MaFiche')}
          />
          <Rangee
            titre="Vérification"
            valeur={fiche ? (fiche.verifie ? 'Vérifiée' : LIBELLES_STATUT_VERIFICATION[verification?.statut ?? 'brouillon']) : undefined}
            detail={fiche ? undefined : 'Créez d’abord votre fiche'}
            onPress={fiche ? () => navigation.navigate('Verification') : undefined}
          />
          <Rangee
            titre="Mes prestations"
            detail={fiche ? undefined : 'Créez d’abord votre fiche'}
            onPress={fiche ? () => navigation.navigate('MesPrestations') : undefined}
          />
          <Rangee
            titre="Mes disponibilités"
            detail={fiche ? undefined : 'Créez d’abord votre fiche'}
            onPress={fiche ? () => navigation.navigate('MesDisponibilites') : undefined}
          />
        </Groupe>
      ) : null}

      {profil?.role === 'admin' ? (
        <Groupe titre="Équipe">
          <Rangee
            titre="Dossiers à examiner"
            valeur={dossiers ? String(dossiers.length) : undefined}
            onPress={() => navigation.navigate('Verifications')}
          />
        </Groupe>
      ) : null}

      <Groupe titre="Compte">
        <Rangee titre="Mes favoris" onPress={() => navigation.navigate('Favoris')} />
        <Rangee titre="Notifications" onPress={() => navigation.navigate('Notifications')} />
        <Rangee titre="Réglages" onPress={() => navigation.navigate('Reglages')} />
      </Groupe>

      <View style={styles.deconnexion}>
        <Button variante="destructif" label="Se déconnecter" onPress={() => supabase.auth.signOut()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  carte: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  actions: { marginTop: spacing.sm, gap: spacing.xs },
  identite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.carte,
    padding: spacing.md,
  },
  groupe: { marginTop: spacing.lg, gap: spacing.xs },
  titreGroupe: { paddingHorizontal: spacing.xxs, textTransform: 'uppercase', letterSpacing: 0.4 },
  rangees: { gap: spacing.xxs },
  deconnexion: { marginTop: spacing.xl },
});
