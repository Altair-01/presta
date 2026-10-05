import { useState } from 'react';
import { Alert } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { motDePasse } from '@presta/schemas';
import { Screen, Typo, Button, Champ, EnTete } from '../components';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'NouveauMotDePasse'>;

/**
 * Ouvert par le lien reçu par e-mail : la session de récupération est déjà
 * posée (voir lib/lienRecuperation), il ne reste qu'à choisir le mot de passe.
 *
 * Si la session a plus de 24 h, le serveur demande en plus un code envoyé par
 * e-mail (réglage « Secure password change ») : une session restée ouverte ne
 * suffit pas à changer le mot de passe.
 */
export function NouveauMotDePasseScreen({ navigation }: Props) {
  const [valeur, setValeur] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyerCode() {
    const { error } = await supabase.auth.reauthenticate();
    if (!error) {
      setInfo(t('Pour confirmer que c’est bien vous, nous venons d’envoyer un code à l’adresse de votre compte.'));
      return true;
    }
    setErreur(error.status === 429 ? t('Patientez un instant avant de demander un nouveau code.') : t('Impossible d’envoyer le code. Réessayez.'));
    return false;
  }

  async function enregistrer() {
    const saisie = motDePasse.safeParse(valeur);
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    const nonce = code?.replace(/\s/g, '');
    if (code !== null && !/^\d{6,10}$/.test(nonce!)) return setErreur(t('Saisissez le code à 6 chiffres reçu par e-mail.'));

    setEnvoi(true);
    setErreur(null);
    const { error } = await supabase.auth.updateUser({ password: saisie.data, ...(nonce ? { nonce } : {}) });
    if (error?.code === 'reauthentication_needed') {
      if (await envoyerCode()) setCode('');
      return setEnvoi(false);
    }
    setEnvoi(false);

    if (error) {
      return setErreur(
        error.code === 'same_password'
          ? t('Choisissez un mot de passe différent de l’ancien.')
          : error.code === 'weak_password'
            ? t('8 caractères, une majuscule, un chiffre')
            : error.code === 'reauthentication_not_valid'
              ? t('Code incorrect ou expiré.')
              : t('Le lien a peut-être expiré. Demandez-en un nouveau.'),
      );
    }
    // Mot de passe changé : les autres appareils, peut-être ceux d'un intrus, sont déconnectés.
    // On le dit, puis retour à l'accueil, comme sur le site.
    await supabase.auth.signOut({ scope: 'others' });
    Alert.alert(t('Mot de passe modifié'), t('Vous êtes connecté avec votre nouveau mot de passe. Vos autres appareils ont été déconnectés.'));
    navigation.navigate('Onglets', { screen: 'Decouvrir' });
  }

  return (
    <Screen>
      <EnTete titre={t('Nouveau mot de passe')} sousTitre={t('Vous resterez connecté sur cet appareil.')} />
      <Champ
        libelle={t('Mot de passe')}
        value={valeur}
        onChangeText={setValeur}
        aide={t('8 caractères, une majuscule, un chiffre')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={enregistrer}
        erreur={code === null ? (erreur ?? undefined) : undefined}
      />
      {code !== null ? (
        <>
          {info ? (
            <Typo niveau="footnote" ton="secondaire">
              {info}
            </Typo>
          ) : null}
          <Champ
            libelle={t('Code reçu par e-mail')}
            value={code}
            onChangeText={setCode}
            placeholder="123456"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={10}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={enregistrer}
            erreur={erreur ?? undefined}
          />
          <Button
            label={t('Renvoyer le code')}
            variante="discret"
            onPress={() => {
              setErreur(null);
              void envoyerCode();
            }}
          />
        </>
      ) : (
        <Typo niveau="footnote" ton="secondaire">
          {t('Les autres appareils connectés à votre compte seront déconnectés.')}
        </Typo>
      )}
      <Button label={code !== null ? t('Confirmer') : t('Enregistrer')} onPress={enregistrer} loading={envoi} />
    </Screen>
  );
}
