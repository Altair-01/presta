import { useMiseEnPage } from '../lib/miseEnPage';
import { useCallback, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { ADRESSE_CONTACT, completionProfil } from '@presta/schemas';
import { Screen, Typo, Rangee, Button, EnTete, PhotoProfil, Banniere, Chargement, EtatEchec } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useCoordonnees, useProfil, useSmsActif } from '../lib/profil';
import { useMaFiche } from '../lib/prestataire';
import { seDeconnecter } from '../lib/deconnexion';
import { LIBELLES_STATUT_VERIFICATION, useDossiersAExaminer, useMaVerification, useMonEquipe } from '../lib/verification';
import { useNav } from '../navigation/hooks';
import { nomLangue, proposerLangues, t } from '../lib/langue';
import { ouvrirTexteJuridique } from '../lib/juridique';

const libellesRole = { client: t('Client'), prestataire: t('Prestataire'), admin: t('Équipe Presta Konnect') };

/** Ouvre la messagerie du téléphone ; sans messagerie configurée, donne l'adresse. */
function ecrireALEquipe() {
  Linking.openURL(`mailto:${ADRESSE_CONTACT}`).catch(() =>
    Alert.alert(
      t('Nous contacter'),
      t('Aucune messagerie n’est configurée sur cet appareil. Écrivez-nous à {adresse}.', { adresse: ADRESSE_CONTACT }),
    ),
  );
}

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
  const mep = useMiseEnPage();
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil, erreur: erreurProfil, recharger: rechargerProfil } = useProfil();
  const { fiche, erreur: erreurFiche, recharger } = useMaFiche();
  const { contact, recharger: rechargerContact } = useCoordonnees(session?.user.id);
  const smsActif = useSmsActif();
  const { verification, recharger: rechargerVerification } = useMaVerification(fiche?.id);
  // L'équipe se reconnaît comme sur le site (admin_moi) : consulter les
  // prestataires suffit pour voir les dossiers à examiner.
  const { equipe, peut, recharger: rechargerEquipe } = useMonEquipe();
  const facteurAValider = equipe?.second_facteur && equipe.second_facteur !== 'valide' ? equipe.second_facteur : null;
  const voitDossiers = peut('providers.read');
  const { dossiers, recharger: rechargerDossiers } = useDossiersAExaminer(voitDossiers);
  // Retour de « Ma fiche », du dossier ou des réglages : l'état (fiche créée,
  // dossier soumis, nom changé) doit suivre.
  useFocusEffect(
    useCallback(() => {
      rechargerProfil();
      rechargerContact();
      recharger();
      rechargerVerification();
      rechargerEquipe();
      if (voitDossiers) rechargerDossiers();
    }, [rechargerProfil, rechargerContact, recharger, rechargerVerification, rechargerEquipe, rechargerDossiers, voitDossiers]),
  );

  const preferences = (
    <Groupe titre={t('Préférences')}>
      <Rangee titre={t('Langue')} valeur={nomLangue()} onPress={proposerLangues} />
    </Groupe>
  );
  // Avec ou sans compte : l'équipe reste joignable.
  const aide = (
    <Groupe titre={t('Aide')}>
      <Rangee titre={t('Nous contacter')} detail={ADRESSE_CONTACT} onPress={ecrireALEquipe} />
      <Rangee titre={t('Conditions d’utilisation')} onPress={() => ouvrirTexteJuridique('conditions')} />
      <Rangee titre={t('Politique de confidentialité')} onPress={() => ouvrirTexteJuridique('confidentialite')} />
      <Rangee titre={t('Mentions légales')} onPress={() => ouvrirTexteJuridique('mentions-legales')} />
    </Groupe>
  );

  if (!session) {
    return (
      <Screen scroll sousTabBar style={styles.sansEcart}>
        <EnTete racine titre={t('Profil')} />
        <View style={[styles.carte, { backgroundColor: c.surface }]}>
          <Typo niveau="title3">{t('Bienvenue sur Presta Konnect')}</Typo>
          <Typo niveau="subheadline" ton="secondaire">
            {t('Créez un compte pour réserver, échanger avec les prestataires et suivre vos demandes.')}</Typo>
          <View style={styles.actions}>
            <Button
              variante="secondaire"
              label={t('Se connecter')}
              onPress={() => navigation.navigate('Auth', { mode: 'connexion', versAccueil: true })}
            />
            <Button
              variante="discret"
              label={t('Créer un compte')}
              onPress={() => navigation.navigate('Auth', { mode: 'inscription', versAccueil: true })}
            />
          </View>
        </View>
        {preferences}
        {aide}
      </Screen>
    );
  }

  // Une session restaurée n'est pas encore une identité lue. Ne pas fabriquer
  // de nom ou d'initiales à partir de son e-mail pendant cette attente.
  if (!profil) {
    return (
      <Screen scroll sousTabBar style={styles.sansEcart}>
        <EnTete racine titre={t('Profil')} />
        <View style={styles.carte}>
          {erreurProfil ? <EtatEchec onReessayer={rechargerProfil} /> : <Chargement />}
        </View>
        {preferences}
        {aide}
        <View style={styles.deconnexion}>
          <Button variante="destructif" label={t('Se déconnecter')} onPress={() => seDeconnecter('local')} />
        </View>
      </Screen>
    );
  }

  const nom = profil.nom_complet || t('Mon compte');
  const ficheEnLecture = profil.role === 'prestataire' && (fiche === undefined || (erreurFiche && !fiche));
  const completion = completionProfil({
    ...profil,
    telephone_verifie: smsActif ? !!contact?.verifie : undefined,
    prestataire: profil?.role === 'prestataire' ? { fiche: !!fiche, verifiee: !!fiche?.verifie } : null,
  });
  // Deux colonnes quand il y a de quoi remplir la gauche (prestataire, équipe).
  const deuxColonnes = mep.large && (profil?.role === 'prestataire' || !!facteurAValider || voitDossiers);

  return (
    <Screen scroll sousTabBar largeur={deuxColonnes ? 'large' : 'lecture'} style={styles.sansEcart}>
      <EnTete racine titre={t('Profil')} />
      {profil.role === 'prestataire' && erreurFiche ? <EtatEchec onReessayer={recharger} /> : null}
      <View style={[styles.identite, { backgroundColor: c.surface }]}>
        <Banniere url={profil?.banniere_url} />
        <View style={styles.identiteCorps}>
          <View style={styles.avatar}>
            <PhotoProfil url={profil?.avatar_url} nom={nom} taille={84} bordure />
          </View>
          <View style={styles.noms}>
            <Typo niveau="title3">{profil?.nom_affichage || nom}</Typo>
            {profil?.nom_affichage && profil.nom_complet ? (
              <Typo niveau="subheadline" ton="secondaire">
                {profil.nom_complet}
              </Typo>
            ) : null}
            <Typo niveau="footnote" ton="secondaire">
              {[profil ? libellesRole[profil.role as keyof typeof libellesRole] : null, profil?.ville, session.user.email].filter(Boolean).join(' · ')}
            </Typo>
            {profil && profil.statut_compte !== 'actif' ? (
              <Typo niveau="footnote" ton="erreur">
                {profil.statut_compte === 'suspendu' ? t('Compte suspendu') : t('Compte bloqué')}
              </Typo>
            ) : null}
            {profil?.bio ? (
              <Typo niveau="subheadline" style={styles.bio}>
                {profil.bio}
              </Typo>
            ) : null}
          </View>
          {profil && !ficheEnLecture && completion.pourcentage < 100 ? (
            <View style={styles.completion} accessible accessibilityLabel={t('Profil complété à {n} %', { n: completion.pourcentage })}>
              <View style={styles.ligneCompletion}>
                <Typo niveau="footnote" style={styles.gras}>
                  {t('Profil complété à {n} %', { n: completion.pourcentage })}
                </Typo>
              </View>
              <View style={[styles.jauge, { backgroundColor: c.surfaceAlt }]}>
                <View style={[styles.jaugePleine, { width: `${completion.pourcentage}%`, backgroundColor: c.laiton }]} />
              </View>
              <Typo niveau="footnote" ton="tertiaire">
                {t('À compléter : {liste}', { liste: completion.manque.map((m) => t(m)).join(', ') })}
              </Typo>
            </View>
          ) : null}
          <Button variante="secondaire" label={t('Modifier mon profil')} onPress={() => navigation.navigate('ModifierProfil')} />
        </View>
      </View>

      {deuxColonnes ? (
        // Grand écran : ce qu'on gère (espace prestataire, équipe) à gauche, le compte et l'aide à droite.
        <View style={styles.colonnes}>
          <View style={styles.colonne}>
          {profil?.role === 'prestataire' && !ficheEnLecture ? (
            <Groupe titre={t('Espace prestataire')}>
              <Rangee
                titre={fiche ? t('Ma fiche') : t('Créer ma fiche')}
                valeur={fiche ? (fiche.verifie ? t('Publiée') : t('Non publiée')) : undefined}
                onPress={() => navigation.navigate('MaFiche')}
              />
              <Rangee
                titre={t('Vérification')}
                valeur={fiche ? (fiche.verifie ? t('Vérifiée') : LIBELLES_STATUT_VERIFICATION[verification?.statut ?? 'brouillon']) : undefined}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('Verification') : undefined}
              />
              <Rangee
                titre={t('Mes prestations')}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('MesPrestations') : undefined}
              />
              <Rangee
                titre={t('Mes disponibilités')}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('MesDisponibilites') : undefined}
              />
            </Groupe>
          ) : null}

          {facteurAValider ? (
            <Groupe titre={t('Équipe')}>
              <Rangee
                titre={t('Second facteur')}
                detail={facteurAValider === 'a_verifier' ? t('Code à saisir pour agir au nom de l’équipe') : t('À configurer sur le site')}
                onPress={() => navigation.navigate('SecondFacteur', { etat: facteurAValider })}
              />
            </Groupe>
          ) : voitDossiers ? (
            <Groupe titre={t('Équipe')}>
              <Rangee
                titre={t('Dossiers à examiner')}
                valeur={dossiers ? String(dossiers.length) : undefined}
                onPress={() => navigation.navigate('Verifications')}
              />
            </Groupe>
          ) : null}
          </View>
          <View style={styles.colonne}>
          <Groupe titre={t('Compte')}>
            <Rangee titre={t('Mes favoris')} onPress={() => navigation.navigate('Favoris')} />
            <Rangee titre={t('Mes litiges')} onPress={() => navigation.navigate('Litiges')} />
            <Rangee titre={t('Notifications')} onPress={() => navigation.navigate('Notifications')} />
            <Rangee titre={t('Réglages')} onPress={() => navigation.navigate('Reglages')} />
          </Groupe>

          {aide}
          </View>
        </View>
      ) : (
        <>
          {profil?.role === 'prestataire' && !ficheEnLecture ? (
            <Groupe titre={t('Espace prestataire')}>
              <Rangee
                titre={fiche ? t('Ma fiche') : t('Créer ma fiche')}
                valeur={fiche ? (fiche.verifie ? t('Publiée') : t('Non publiée')) : undefined}
                onPress={() => navigation.navigate('MaFiche')}
              />
              <Rangee
                titre={t('Vérification')}
                valeur={fiche ? (fiche.verifie ? t('Vérifiée') : LIBELLES_STATUT_VERIFICATION[verification?.statut ?? 'brouillon']) : undefined}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('Verification') : undefined}
              />
              <Rangee
                titre={t('Mes prestations')}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('MesPrestations') : undefined}
              />
              <Rangee
                titre={t('Mes disponibilités')}
                detail={fiche ? undefined : t('Créez d’abord votre fiche')}
                onPress={fiche ? () => navigation.navigate('MesDisponibilites') : undefined}
              />
            </Groupe>
          ) : null}

          {facteurAValider ? (
            <Groupe titre={t('Équipe')}>
              <Rangee
                titre={t('Second facteur')}
                detail={facteurAValider === 'a_verifier' ? t('Code à saisir pour agir au nom de l’équipe') : t('À configurer sur le site')}
                onPress={() => navigation.navigate('SecondFacteur', { etat: facteurAValider })}
              />
            </Groupe>
          ) : voitDossiers ? (
            <Groupe titre={t('Équipe')}>
              <Rangee
                titre={t('Dossiers à examiner')}
                valeur={dossiers ? String(dossiers.length) : undefined}
                onPress={() => navigation.navigate('Verifications')}
              />
            </Groupe>
          ) : null}
          <Groupe titre={t('Compte')}>
            <Rangee titre={t('Mes favoris')} onPress={() => navigation.navigate('Favoris')} />
            <Rangee titre={t('Mes litiges')} onPress={() => navigation.navigate('Litiges')} />
            <Rangee titre={t('Notifications')} onPress={() => navigation.navigate('Notifications')} />
            <Rangee titre={t('Réglages')} onPress={() => navigation.navigate('Reglages')} />
          </Groupe>

          {aide}
        </>
      )}

      <View style={styles.deconnexion}>
        <Button variante="destructif" label={t('Se déconnecter')} onPress={() => seDeconnecter('local')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  // Écarts réglés bloc par bloc (marges des groupes).
  sansEcart: { gap: 0 },
  carte: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  actions: { marginTop: spacing.sm, gap: spacing.xs },
  identite: { borderRadius: radius.carte, overflow: 'hidden' },
  identiteCorps: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  avatar: { marginTop: -42 },
  noms: { gap: 2 },
  bio: { marginTop: spacing.xxs },
  completion: { gap: spacing.xxs },
  ligneCompletion: { flexDirection: 'row', justifyContent: 'space-between' },
  gras: { fontWeight: '700' },
  jauge: { height: 6, borderRadius: 3, overflow: 'hidden' },
  jaugePleine: { height: 6, borderRadius: 3 },
  groupe: { marginTop: spacing.lg, gap: spacing.xs },
  titreGroupe: { paddingHorizontal: spacing.xxs, textTransform: 'uppercase', letterSpacing: 0.4 },
  rangees: { gap: spacing.xxs },
  deconnexion: { marginTop: spacing.xl },
  colonnes: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  colonne: { flex: 1, minWidth: 0 },
});
