import { useMiseEnPage } from '../lib/miseEnPage';
import { useCallback, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { ADRESSE_CONTACT, completionProfil } from '@presta/schemas';
import { Screen, Typo, Rangee, Button, EnTete, PhotoProfil, Banniere, Chargement, EtatEchec, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useCoordonnees, useProfil, useSmsActif } from '../lib/profil';
import { useMaFiche } from '../lib/prestataire';
import { ICONES_ETAPE, etapesPreparation, prochaineEtape, type CleEtape, type EtatEtape } from '../lib/etapes-preparation';
import { usePreparation } from '../lib/preparation';
import type { Verification } from '@presta/types';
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

const TITRES_ETAPE: Record<CleEtape, string> = {
  fiche: t('Ma fiche'),
  prestations: t('Mes prestations'),
  disponibilites: t('Mes disponibilités'),
  verification: t('Vérification'),
};
const ECRANS_ETAPE = { fiche: 'MaFiche', prestations: 'MesPrestations', disponibilites: 'MesDisponibilites', verification: 'Verification' } as const;
const MOTS_ETAT: Record<EtatEtape, string> = {
  fait: t('Fait'),
  a_faire: t('À faire'),
  en_cours: t('En cours'),
  conseille: t('Conseillé'),
  bloque: t('Plus tard'),
  // Le mot est dans la valeur (« Chargement… », « Lecture impossible »).
  inconnu: '',
};

/**
 * L'activité du prestataire, à part de son profil personnel : quatre étapes et
 * leur état réel (forme, mot et couleur), puis la prochaine à faire.
 */
function PreparationActivite({ fiche, statutDossier, preparation, onReessayer }: {
  fiche: { verifie: boolean } | null;
  statutDossier: Verification['statut'] | null | undefined;
  preparation: { prestationsActives: number | undefined; horairesPublies: boolean | undefined; echec: boolean };
  onReessayer: () => void;
}) {
  const navigation = useNav();
  const { c } = useTheme();
  const etapes = etapesPreparation({ fiche, statutDossier, ...preparation }, {
    aCreer: t('À créer'),
    creee: fiche?.verifie ? t('Publiée') : t('Non publiée'),
    ficheDabord: t('Créez d’abord votre fiche'),
    aucunePrestation: t('Aucune active'),
    prestationsActives: (n) => (n === 1 ? t('1 active') : t('{n} actives', { n })),
    ajouterPrestation: t('Ce que vos clients peuvent réserver'),
    horairesPublies: t('Horaires publiés'),
    horairesAbsents: t('Sans horaires'),
    aConfirmer: t('Publiez vos jours et heures d’ouverture : sans eux, vos jours s’affichent « À confirmer » aux clients.'),
    verifiee: t('Vérifiée'),
    dossier: LIBELLES_STATUT_VERIFICATION,
    invisible: t('Les clients voient votre fiche une fois vérifiée par l’équipe.'),
    enLecture: t('Chargement…'),
    illisible: t('Lecture impossible'),
  });
  const faites = etapes.filter((e) => e.etat === 'fait').length;
  const suivante = prochaineEtape(etapes);
  const couleur: Record<EtatEtape, string> = {
    fait: c.succes, a_faire: c.accent, en_cours: c.laitonTexte, conseille: c.texteSecondaire, bloque: c.texteTertiaire, inconnu: c.texteTertiaire,
  };
  return (
    <Groupe titre={t('Espace prestataire')}>
      <View style={[styles.carte, { backgroundColor: c.surface }]}>
        <Typo niveau="headline">{faites === etapes.length ? t('Votre activité est en place') : t('Préparez votre activité')}</Typo>
        <Typo niveau="footnote" ton="secondaire" chiffres>
          {t('{n} sur {total} étapes terminées', { n: faites, total: etapes.length })}
          {fiche && !fiche.verifie ? ` · ${t('Fiche non visible des clients pour l’instant')}` : ''}
        </Typo>
        {preparation.echec ? (
          // Lecture ratée : un nouvel essai, pas une étape tirée de données non lues.
          <View style={styles.actions} accessibilityLiveRegion="polite">
            <Typo niveau="footnote" ton="secondaire">{t('Impossible de charger ces informations.')}</Typo>
            <Button variante="secondaire" label={t('Réessayer')} onPress={onReessayer} />
          </View>
        ) : suivante ? (
          <View style={styles.actions}>
            <Button
              label={t('Continuer : {etape}', { etape: TITRES_ETAPE[suivante.cle] })}
              onPress={() => navigation.navigate(ECRANS_ETAPE[suivante.cle])}
            />
          </View>
        ) : null}
      </View>
      {etapes.map((e) => (
        <Rangee
          key={e.cle}
          titre={e.cle === 'fiche' && !fiche ? t('Créer ma fiche') : TITRES_ETAPE[e.cle]}
          avant={<Icone nom={ICONES_ETAPE[e.etat]} taille={22} couleur={couleur[e.etat]} />}
          detail={[MOTS_ETAT[e.etat], e.valeur, e.detail].filter(Boolean).join(' · ')}
          onPress={e.etat === 'bloque' ? undefined : () => navigation.navigate(ECRANS_ETAPE[e.cle])}
        />
      ))}
    </Groupe>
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
  const { verification, echec: echecVerification, recharger: rechargerVerification } = useMaVerification(fiche?.id);
  const preparation = usePreparation(profil?.role === 'prestataire' ? fiche?.id : undefined);
  const rechargerPreparation = preparation.recharger;
  // L'équipe se reconnaît comme sur le site (admin_moi) : consulter les
  // prestataires suffit pour voir les dossiers à examiner.
  const { equipe, peut, recharger: rechargerEquipe } = useMonEquipe();
  const facteurAValider = equipe?.second_facteur && equipe.second_facteur !== 'valide' ? equipe.second_facteur : null;
  const voitDossiers = peut('providers.read');
  const { dossiers, recharger: rechargerDossiers } = useDossiersAExaminer(voitDossiers);
  // Retour de « Ma fiche », du dossier ou des réglages : l'état (fiche créée,
  // dossier soumis, nom changé) doit suivre.
  // « Réessayer » relit tout, comme le retour sur l'écran : un seul geste après une coupure.
  const toutRecharger = useCallback(() => {
    rechargerProfil();
    rechargerContact();
    recharger();
    rechargerVerification();
    rechargerPreparation();
    rechargerEquipe();
    if (voitDossiers) rechargerDossiers();
  }, [rechargerProfil, rechargerContact, recharger, rechargerVerification, rechargerPreparation, rechargerEquipe, rechargerDossiers, voitDossiers]);
  useFocusEffect(toutRecharger);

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
          {erreurProfil ? <EtatEchec onReessayer={toutRecharger} /> : <Chargement />}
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
    prestataire: null,
  });
  const libelleCompletion = profil.role === 'prestataire'
    ? t('Profil personnel complété à {n} %', { n: completion.pourcentage })
    : t('Profil complété à {n} %', { n: completion.pourcentage });
  // Deux colonnes quand il y a de quoi remplir la gauche (prestataire, équipe).
  const deuxColonnes = mep.large && (profil?.role === 'prestataire' || !!facteurAValider || voitDossiers);

  return (
    <Screen scroll sousTabBar largeur={deuxColonnes ? 'large' : 'lecture'} style={styles.sansEcart}>
      <EnTete racine titre={t('Profil')} />
      {profil.role === 'prestataire' && erreurFiche ? <EtatEchec onReessayer={toutRecharger} /> : null}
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
            <View style={styles.completion} accessible accessibilityLabel={libelleCompletion}>
              <View style={styles.ligneCompletion}>
                <Typo niveau="footnote" style={styles.gras}>
                  {libelleCompletion}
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
            <PreparationActivite fiche={fiche ?? null} statutDossier={verification === undefined ? undefined : verification?.statut ?? null} preparation={{ ...preparation, echec: preparation.echec || echecVerification }} onReessayer={toutRecharger} />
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
            <PreparationActivite fiche={fiche ?? null} statutDossier={verification === undefined ? undefined : verification?.statut ?? null} preparation={{ ...preparation, echec: preparation.echec || echecVerification }} onReessayer={toutRecharger} />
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
