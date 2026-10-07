import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, Champ, EnTete } from '../components';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'SecondFacteur'>;

/**
 * Second facteur de l'équipe (ANO-010) : sans lui, la base ne donne aucune
 * permission d'équipe. Il se configure sur le site (QR code) ; ici, on saisit
 * le code de l'application d'authentification pour valider la session.
 */
export function SecondFacteurScreen({ navigation, route }: Props) {
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const aConfigurer = route.params?.etat === 'a_configurer';

  async function valider() {
    if (!/^\d{6}$/.test(code.trim())) return setErreur(t('Saisissez les 6 chiffres affichés par l’application.'));
    setErreur(null);
    setEnvoi(true);
    const { data } = await supabase.auth.mfa.listFactors();
    const facteur = data?.totp.find((f) => f.status === 'verified');
    if (!facteur) {
      setEnvoi(false);
      return setErreur(t('Aucun second facteur configuré : configurez-le d’abord sur le site.'));
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: facteur.id, code: code.trim() });
    setEnvoi(false);
    if (error) return setErreur(t('Code incorrect ou expiré. Saisissez le code affiché maintenant par l’application.'));
    navigation.goBack();
  }

  return (
    <Screen>
      <EnTete titre={t('Second facteur')} sousTitre={t('Exigé pour les actions de l’équipe')} />
      {aConfigurer ? (
        <Typo niveau="body" ton="secondaire">
          {t('Configurez d’abord votre second facteur sur le site : prestakonnect.com, espace d’administration. Il suffit d’un QR code à scanner avec une application d’authentification.')}
        </Typo>
      ) : (
        <>
          <Typo niveau="body" ton="secondaire">
            {t('Saisissez le code à 6 chiffres de votre application d’authentification.')}
          </Typo>
          <Champ
            libelle={t('Code à 6 chiffres')}
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
            placeholder="123456"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={valider}
            erreur={erreur ?? undefined}
          />
          <Button label={t('Vérifier le code')} onPress={valider} loading={envoi} />
        </>
      )}
    </Screen>
  );
}
