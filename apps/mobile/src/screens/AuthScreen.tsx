import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { z } from 'zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { connexionIdentifiant, inscription, numeroInternational, VERSION_CONDITIONS, type RoleInscription } from '@presta/schemas';
import { Typo, Button, Champ, ChampTelephone, Icone, useCaptcha, ZoneCaptcha, messageCaptcha } from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';
import { ouvrirTexteJuridique } from '../lib/juridique';
import { connexionParTelephone } from '../lib/profil';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;
type Erreurs = Partial<Record<'nom_complet' | 'telephone' | 'email' | 'identifiant' | 'password' | 'general', string>>;

const ROLES: { value: RoleInscription; label: string; hint: string }[] = [
  { value: 'client', label: t('Je réserve'), hint: t('Je cherche un prestataire') },
  { value: 'prestataire', label: t('Je suis prestataire'), hint: t('Je propose mes services') },
];

/**
 * Feuille d'authentification, appelée au besoin : le catalogue reste
 * consultable sans compte.
 */
export function AuthScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  // Modale en plein écran sur Android (bord à bord) : la croix passerait sous la barre d'état.
  const insets = useSafeAreaInsets();
  const haut = Platform.OS === 'android' ? insets.top : 0;
  const [mode, setMode] = useState(route.params?.mode ?? 'connexion');
  const [nom, setNom] = useState('');
  const [indicatif, setIndicatif] = useState('+221');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<RoleInscription>('client');
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [loading, setLoading] = useState(false);
  const estInscription = mode === 'inscription';
  const captcha = useCaptcha();

  // Depuis le Profil, se connecter n'a pas d'autre but : on ouvre l'accueil.
  // Ailleurs (fiche, demande, onglet), on revient là où l'on était.
  function terminer() {
    if (route.params?.versAccueil) navigation.popTo('Onglets', { screen: 'Decouvrir' });
    else navigation.goBack();
  }

  async function submit() {
    // Validation côté client — jamais de donnée non validée envoyée au backend.
    const saisie = estInscription
      ? inscription.safeParse({
          nom_complet: nom,
          // Indicatif choisi + numéro saisi ; une saisie illisible part telle quelle et le schéma la refuse.
          telephone: numeroInternational(indicatif, telephone) ?? telephone,
          email,
          password,
          role,
        })
      : connexionIdentifiant.safeParse({ identifiant: email, password });

    if (!saisie.success) {
      const parChamp: Erreurs = {};
      for (const probleme of saisie.error.issues) {
        const champ = probleme.path[0] as keyof Erreurs;
        parChamp[champ] ??= t(probleme.message);
      }
      setErreurs(parChamp);
      return;
    }
    setErreurs({});
    setLoading(true);
    const captchaToken = await captcha.obtenirJeton();
    if (captchaToken === null) {
      setLoading(false);
      setErreurs({ general: messageCaptcha(captcha.etat) });
      return;
    }

    if (!estInscription) {
      // E-mail : Supabase Auth directement. Numéro : la fonction serveur retrouve le compte.
      const lu = saisie.data as ReturnType<typeof connexionIdentifiant.parse>;
      const resultat =
        lu.mode === 'email'
          ? await supabase.auth
              .signInWithPassword({ email: lu.email, password: lu.password, options: { captchaToken } })
              .then(({ error }) => (!error ? 'ok' : error.code === 'captcha_failed' ? 'captcha' : 'identifiants'))
          : await connexionParTelephone(lu.telephone, lu.password, captchaToken);
      captcha.consommer();
      setLoading(false);
      if (resultat !== 'ok') {
        setErreurs({
          general:
            resultat === 'captcha'
              ? t('La vérification anti-robot n’a pas abouti. Réessayez.')
              : resultat === 'patienter'
                ? t('Trop de tentatives. Patientez quelques minutes avant de réessayer.')
                : resultat === 'erreur'
                  ? t('Connexion impossible pour le moment. Vérifiez votre connexion, puis réessayez.')
                  : lu.mode === 'email'
                    ? t('E-mail ou mot de passe incorrect.')
                    : t('Numéro ou mot de passe incorrect.'),
        });
        return;
      }
      terminer();
      return;
    }

    const donnees = saisie.data as ReturnType<typeof inscription.parse>;
    // Le rôle et le nom voyagent dans les métadonnées ; le trigger
    // handle_new_user les applique, avec une liste blanche pour le rôle.
    const { data, error } = await supabase.auth.signUp({
      email: donnees.email,
      password: donnees.password,
      // Créer son compte vaut acceptation de cette version des conditions.
      options: {
        data: {
          role: donnees.role,
          nom_complet: donnees.nom_complet,
          // Portable, au format international (gardé en privé, profils_contact).
          telephone: donnees.telephone,
          conditions: VERSION_CONDITIONS,
        },
        captchaToken,
      },
    });
    captcha.consommer();
    setLoading(false);

    if (error?.code === 'captcha_failed') {
      setErreurs({ general: t('La vérification anti-robot n’a pas abouti. Réessayez.') });
      return;
    }
    if (error) {
      // Message volontairement neutre : dire « cette adresse a déjà un
      // compte » reviendrait à confirmer qui est inscrit chez nous.
      setErreurs({
        general:
          t('Inscription impossible pour le moment. Vérifiez votre adresse, ou connectez-vous si vous avez déjà un compte.'),
      });
      return;
    }
    if (data.session) {
      terminer();
      return;
    }
    setErreurs({
      general: t('Compte créé. Confirmez votre adresse depuis l’e-mail reçu, puis connectez-vous.'),
    });
    setMode('connexion');
  }

  return (
    <KeyboardAvoidingView
      style={[styles.plein, { backgroundColor: c.fond }]}
      behavior="padding"
    >
      <ScrollView contentContainerStyle={[styles.contenu, { paddingTop: haut }]} keyboardShouldPersistTaps="handled">
        <View style={styles.barre}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('Fermer')}
            style={styles.fermer}
          >
            <Icone nom="close" taille={24} couleur={c.texteSecondaire} />
          </Pressable>
        </View>

        <Typo niveau="title1" accessibilityRole="header">
          {estInscription ? t('Créer un compte') : t('Se connecter')}
        </Typo>
        <Typo niveau="subheadline" ton="secondaire">
          {t('Les meilleurs prestataires du Sénégal, au bon moment.')}</Typo>

        <View style={styles.formulaire}>
          {estInscription ? (
            <Champ
              libelle={t('Nom complet')}
              value={nom}
              onChangeText={setNom}
              placeholder={t('Aïssatou Diop')}
              autoComplete="name"
              textContentType="name"
              erreur={erreurs.nom_complet}
            />
          ) : null}
          {estInscription ? (
            <ChampTelephone
              libelle={t('Téléphone portable')}
              indicatif={indicatif}
              onIndicatif={setIndicatif}
              value={telephone}
              onChangeText={setTelephone}
              erreur={erreurs.telephone}
              aide={t('Jamais affiché aux autres utilisateurs. Il vous permet aussi de vous connecter.')}
            />
          ) : null}
          <Champ
            libelle={estInscription ? t('E-mail') : t('E-mail ou téléphone')}
            value={email}
            onChangeText={setEmail}
            placeholder={estInscription ? t('vous@exemple.sn') : t('vous@exemple.sn ou 77 123 45 67')}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete={estInscription ? 'email' : 'username'}
            textContentType={estInscription ? 'emailAddress' : 'username'}
            erreur={erreurs.email ?? erreurs.identifiant}
          />
          <Champ
            libelle={t('Mot de passe')}
            value={password}
            onChangeText={setPassword}
            placeholder={estInscription ? undefined : t('Votre mot de passe')}
            aide={estInscription ? t('8 caractères, une majuscule, un chiffre') : undefined}
            secureTextEntry
            autoComplete={estInscription ? 'new-password' : 'current-password'}
            textContentType={estInscription ? 'newPassword' : 'password'}
            erreur={erreurs.password}
          />

          {estInscription ? (
            <View style={styles.roles} accessibilityRole="radiogroup">
              {ROLES.map((option) => {
                const choisi = option.value === role;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setRole(option.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: choisi }}
                    accessibilityLabel={`${option.label}. ${option.hint}`}
                    style={[
                      styles.role,
                      {
                        backgroundColor: choisi ? c.surfaceAlt : c.surface,
                        borderColor: choisi ? c.laiton : c.bordure,
                      },
                    ]}
                  >
                    <Icone
                      nom={choisi ? 'radio-button-on' : 'radio-button-off'}
                      taille={20}
                      couleur={choisi ? c.laitonTexte : c.texteTertiaire}
                    />
                    <Typo niveau="headline">{option.label}</Typo>
                    <Typo niveau="footnote" ton="secondaire">
                      {option.hint}
                    </Typo>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <ZoneCaptcha captcha={captcha} />
          {erreurs.general ? (
            <Typo niveau="footnote" ton={erreurs.general.startsWith(t('Compte créé')) ? 'succes' : 'erreur'}>
              {erreurs.general}
            </Typo>
          ) : null}

          {estInscription ? (
            <Typo niveau="footnote" ton="secondaire" style={styles.acceptation}>
              {t('En créant un compte, vous acceptez les')}{' '}
              <Text
                accessibilityRole="link"
                onPress={() => ouvrirTexteJuridique('conditions')}
                style={[styles.lien, { color: c.laitonTexte }]}
              >
                {t('conditions d’utilisation')}
              </Text>{' '}
              {t('et la')}{' '}
              <Text
                accessibilityRole="link"
                onPress={() => ouvrirTexteJuridique('confidentialite')}
                style={[styles.lien, { color: c.laitonTexte }]}
              >
                {t('politique de confidentialité')}
              </Text>
              .
            </Typo>
          ) : null}

          <View style={styles.action}>
            <Button
              label={estInscription ? t('Créer mon compte') : t('Se connecter')}
              onPress={submit}
              loading={loading}
            />
          </View>
          {estInscription ? null : (
            <Button
              variante="discret"
              label={t('Mot de passe oublié')}
              onPress={() => navigation.navigate('MotDePasseOublie', z.email().safeParse(email.trim()).success ? { adresse: email.trim() } : undefined)}
            />
          )}
          <Button
            variante="discret"
            label={estInscription ? t('Déjà un compte ? Se connecter') : t('Pas encore de compte ? S’inscrire')}
            onPress={() => {
              setErreurs({});
              setMode(estInscription ? 'connexion' : 'inscription');
            }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  acceptation: { marginTop: spacing.xs },
  lien: { textDecorationLine: 'underline' },
  // Tablette : formulaire centré à une largeur lisible (sans effet sur iPhone).
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.xxs, width: '100%', maxWidth: 560, alignSelf: 'center' },
  barre: { alignItems: 'center', height: size.cible + spacing.xs, justifyContent: 'center' },
  fermer: {
    position: 'absolute',
    right: -spacing.sm,
    top: spacing.xs,
    width: size.cible,
    height: size.cible,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formulaire: { marginTop: spacing.lg, gap: spacing.md },
  roles: { flexDirection: 'row', gap: spacing.sm },
  role: {
    flex: 1,
    gap: spacing.xxs,
    borderWidth: 1,
    borderRadius: radius.carte,
    padding: spacing.md,
    minHeight: size.cible,
  },
  action: { marginTop: spacing.xs },
});
