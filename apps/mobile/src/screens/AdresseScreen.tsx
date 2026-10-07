import { useState } from 'react';
import { Alert } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createClient } from '@supabase/supabase-js';
import { nouvelleAdresse } from '@presta/schemas';
import { Screen, Typo, Button, Champ, EnTete, useCaptcha, ZoneCaptcha, messageCaptcha } from '../components';
import { supabase } from '../lib/supabase';
import { env } from '../lib/env';
import { useSession } from '../lib/useSession';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Adresse'>;

/**
 * Changer d'adresse e-mail (ANO-042), avec le mot de passe actuel : un
 * téléphone resté connecté ne suffit pas (Supabase Auth valide le changement
 * dès le premier lien ouvert, constaté en local). Un lien part vers l'ancienne
 * adresse et un vers la nouvelle ; ils s'ouvrent sur le site.
 */
export function AdresseScreen({ navigation }: Props) {
  const { session } = useSession();
  const actuelle = session?.user.email ?? '';
  const enAttente = session?.user.new_email ?? null;
  const [saisie, setSaisie] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const captcha = useCaptcha();
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer() {
    const v = nouvelleAdresse.safeParse({ email: saisie });
    if (!v.success) return setErreur(t(v.error.issues[0].message));
    if (v.data.email.toLowerCase() === actuelle.toLowerCase()) return setErreur(t('C’est déjà l’adresse de votre compte.'));
    if (!motDePasse) return setErreur(t('Mot de passe incorrect.'));
    setErreur(null);
    setEnvoi(true);
    const captchaToken = await captcha.obtenirJeton();
    if (captchaToken === null) {
      setEnvoi(false);
      return setErreur(messageCaptcha(captcha.etat));
    }
    // Le mot de passe se vérifie sur une session à part, aussitôt refermée.
    const verification = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: eMdp } = await verification.auth.signInWithPassword({ email: actuelle, password: motDePasse, options: { captchaToken } });
    captcha.consommer();
    if (eMdp) {
      setEnvoi(false);
      return setErreur(eMdp.code === 'captcha_failed' ? t('La vérification anti-robot n’a pas abouti. Réessayez.') : t('Mot de passe incorrect.'));
    }
    await verification.auth.signOut({ scope: 'local' });
    const { error } = await supabase.auth.updateUser(
      { email: v.data.email },
      { emailRedirectTo: `https://prestakonnect.com/auth/callback?suite=${encodeURIComponent('/compte?adresse=confirmee')}` },
    );
    setEnvoi(false);
    if (error) {
      return setErreur(
        error.code === 'email_exists'
          ? t('Cette adresse est déjà utilisée par un autre compte.')
          : error.status === 429
            ? t('Trop de demandes à la suite. Réessayez dans quelques minutes.')
            : t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'),
      );
    }
    Alert.alert(t('Deux liens envoyés'), t('Confirmez ensuite avec les liens envoyés à votre adresse actuelle et à la nouvelle.'));
    navigation.goBack();
  }

  return (
    <Screen>
      <EnTete titre={t('Adresse e-mail')} sousTitre={actuelle} />
      {enAttente ? (
        <Typo niveau="footnote" ton="secondaire">
          {t('Changement en attente : confirmez les liens envoyés à votre adresse actuelle et à {adresse}.', { adresse: enAttente })}
        </Typo>
      ) : null}
      <Champ
        libelle={t('Nouvelle adresse e-mail')}
        value={saisie}
        onChangeText={setSaisie}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={envoyer}
        erreur={erreur ?? undefined}
      />
      <Champ
        libelle={t('Mot de passe actuel')}
        value={motDePasse}
        onChangeText={setMotDePasse}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
      />
      <Typo niveau="footnote" ton="tertiaire">
        {t('Confirmez ensuite avec les liens envoyés à votre adresse actuelle et à la nouvelle.')}
      </Typo>
      <ZoneCaptcha captcha={captcha} />
      <Button label={t('Envoyer les liens')} onPress={envoyer} loading={envoi} />
    </Screen>
  );
}
