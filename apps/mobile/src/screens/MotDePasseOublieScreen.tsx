import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, StyleSheet } from 'react-native';
import * as Linking from 'expo-linking';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { z } from 'zod';
import { Screen, Typo, Button, Champ, EnTete, Icone, useCaptcha, ZoneCaptcha, messageCaptcha } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'MotDePasseOublie'>;

const email = z.email(t('Adresse e-mail invalide'));
// Supabase refuse un second envoi vers la même adresse avant 60 s (`max_frequency`, par défaut) :
// un renvoi plus tôt serait accepté sans rien envoyer.
const ATTENTE = 60;

/**
 * Envoi du lien de réinitialisation. Le lien ouvre l'application sur
 * « Nouveau mot de passe » (schéma presta://).
 */
export function MotDePasseOublieScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const { session } = useSession();
  // Adresse déjà tapée sur l'écran de connexion (un numéro n'est pas repris).
  const [adresse, setAdresse] = useState(route.params?.adresse ?? '');
  const [renvoye, setRenvoye] = useState(false);
  const [touche, setTouche] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [attente, setAttente] = useState(0);
  const minuteur = useRef<ReturnType<typeof setInterval> | null>(null);
  const captcha = useCaptcha();

  useEffect(() => () => void (minuteur.current && clearInterval(minuteur.current)), []);

  // Depuis les réglages, l'adresse du compte est déjà connue : on la propose,
  // sans jamais écraser ce que la personne a commencé à écrire.
  const courriel = session?.user.email;
  useEffect(() => {
    if (courriel && !touche && !route.params?.adresse) setAdresse(courriel);
  }, [courriel, touche, route.params?.adresse]);

  async function envoyer() {
    const saisie = email.safeParse(adresse.trim());
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));

    setEnvoi(true);
    setErreur(null);
    const captchaToken = await captcha.obtenirJeton();
    if (captchaToken === null) {
      setEnvoi(false);
      return setErreur(messageCaptcha(captcha.etat));
    }
    // Flux PKCE : le vérificateur reste sur ce téléphone, seul lui pourra
    // utiliser le lien reçu.
    const { error } = await supabase.auth.resetPasswordForEmail(saisie.data, {
      redirectTo: Linking.createURL('nouveau-mot-de-passe'),
      captchaToken,
    });
    captcha.consommer();
    setEnvoi(false);

    if (error?.code === 'captcha_failed') return setErreur(t('La vérification anti-robot n’a pas abouti. Réessayez.'));
    // On ne dit jamais si l'adresse existe : ce serait dire qui a un compte.
    if (error && error.status !== 429) {
      return setErreur(t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    }
    setRenvoye(envoye);
    setEnvoye(true);
    AccessibilityInfo.announceForAccessibility(
      envoye ? t('Si un compte correspond à cette adresse, un nouveau lien est parti. Seul le dernier lien reçu fonctionne.') : t('Demande reçue'),
    );
    setAttente(ATTENTE);
    if (minuteur.current) clearInterval(minuteur.current);
    minuteur.current = setInterval(
      () =>
        setAttente((s) => {
          if (s <= 1 && minuteur.current) clearInterval(minuteur.current);
          return Math.max(0, s - 1);
        }),
      1000,
    );
  }

  if (envoye) {
    return (
      <Screen>
        <EnTete titre={t('Demande reçue')} />
        <View style={[styles.bloc, { backgroundColor: c.surface }]}>
          <Icone nom="mail-outline" taille={26} couleur={c.laitonTexte} />
          <Typo niveau="body">
            {t('Si un compte correspond à {adresse}, vous allez recevoir un e-mail avec les instructions pour réinitialiser votre mot de passe. Le lien expire dans 30 minutes.', { adresse: adresse.trim() })}
          </Typo>
          <Typo niveau="footnote" ton="secondaire">
            {t('Si vous ne recevez rien (pensez à regarder les indésirables), aucun compte ne correspond à cette adresse : créez-en un.')}
          </Typo>
          <Typo niveau="footnote" ton="secondaire">
            {t('Ouvrez le lien sur ce téléphone : c’est le seul qui peut l’utiliser.')}
          </Typo>
        </View>
        {renvoye ? (
          <Typo niveau="footnote" ton="secondaire">
            {t('Si un compte correspond à cette adresse, un nouveau lien est parti. Seul le dernier lien reçu fonctionne.')}
          </Typo>
        ) : null}
        <ZoneCaptcha captcha={captcha} />
        {erreur ? (
          <Typo niveau="footnote" ton="erreur">
            {erreur}
          </Typo>
        ) : null}
        <Button
          variante="secondaire"
          label={attente > 0 ? t('Renvoyer dans {attente} s', { attente: attente }) : t('Renvoyer le lien')}
          disabled={attente > 0}
          loading={envoi}
          onPress={envoyer}
        />
        <Button
          variante="discret"
          label={t('Changer d’adresse')}
          onPress={() => {
            setEnvoye(false);
            setRenvoye(false);
            setErreur(null);
          }}
        />
        {!session ? (
          <Button variante="secondaire" label={t('Créer un compte')} onPress={() => navigation.replace('Auth', { mode: 'inscription' })} />
        ) : null}
        <Button variante="discret" label={t('Retour à la connexion')} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <EnTete
        titre={t('Mot de passe oublié')}
        sousTitre={t('Nous envoyons un lien de réinitialisation à votre adresse e-mail.')}
      />
      <Champ
        libelle={t('Adresse e-mail')}
        value={adresse}
        onChangeText={(t) => {
          setTouche(true);
          setAdresse(t);
        }}
        placeholder={t('vous@exemple.sn')}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        returnKeyType="send"
        onSubmitEditing={envoyer}
        erreur={erreur ?? undefined}
        aide={t('Vous vous connectez avec votre numéro ? Indiquez l’adresse e-mail de votre compte.')}
      />
      <ZoneCaptcha captcha={captcha} />
      <Button label={t('Envoyer le lien')} onPress={envoyer} loading={envoi} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
});
