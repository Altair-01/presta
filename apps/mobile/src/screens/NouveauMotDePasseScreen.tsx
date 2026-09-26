import { useState } from 'react';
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
 */
export function NouveauMotDePasseScreen({ navigation }: Props) {
  const [valeur, setValeur] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer() {
    const saisie = motDePasse.safeParse(valeur);
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));

    setEnvoi(true);
    setErreur(null);
    const { error } = await supabase.auth.updateUser({ password: saisie.data });
    setEnvoi(false);

    if (error) {
      return setErreur(
        error.status === 422
          ? t('Choisissez un mot de passe différent de l’ancien.')
          : t('Le lien a peut-être expiré. Demandez-en un nouveau.'),
      );
    }
    // Mot de passe changé : les autres appareils, peut-être ceux d'un intrus, sont déconnectés.
    await supabase.auth.signOut({ scope: 'others' });
    navigation.navigate('Onglets', { screen: 'Profil' });
  }

  return (
    <Screen>
      <EnTete titre={t('Nouveau mot de passe')} sousTitre={t('Vous resterez connecté sur cet appareil.')} />
      <Champ
        libelle={t('Mot de passe')}
        value={valeur}
        onChangeText={setValeur}
        placeholder={t('8 caractères, une majuscule, un chiffre')}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={enregistrer}
        erreur={erreur ?? undefined}
      />
      <Typo niveau="footnote" ton="secondaire">
        {t('Les autres appareils connectés à votre compte seront déconnectés.')}</Typo>
      <Button label={t('Enregistrer')} onPress={enregistrer} loading={envoi} />
    </Screen>
  );
}
