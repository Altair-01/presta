import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { INDICATIFS, numeroInternational } from '@presta/schemas';
import { Screen, Typo, Button, Champ, Chip, EnTete, SaisieNumero } from '../components';
import { spacing } from '../theme';
import { envoyerCodeTelephone, useCoordonnees, useSmsActif, verifierCodeTelephone } from '../lib/profil';
import { useSession } from '../lib/useSession';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Telephone'>;

/** Délai avant de pouvoir redemander un code ; Supabase Auth tient aussi sa propre limite. */
const ATTENTE_RENVOI = 60;
/** Au-delà, on demande un nouveau code plutôt que d'essayer encore. */
const ESSAIS_MAX = 5;

/**
 * Changer son numéro de portable : un code part par SMS au nouveau numéro, et le numéro n'est
 * enregistré — vérifié — qu'une fois ce code validé par le serveur (Supabase Auth). Tant que le
 * code n'est pas validé, l'ancien numéro reste celui du compte. Sans fournisseur SMS actif
 * (`compte.sms_actif` à 0), le numéro se déclare directement, non vérifié.
 */
export function TelephoneScreen({ navigation }: Props) {
  const { session } = useSession();
  const { contact } = useCoordonnees(session?.user.id);
  const smsActif = useSmsActif();
  const [indicatif, setIndicatif] = useState('+221');
  const [national, setNational] = useState('');
  const [envoye, setEnvoye] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [attente, setAttente] = useState(0);
  const [essais, setEssais] = useState(0);

  useEffect(() => {
    if (attente <= 0) return;
    const minuterie = setTimeout(() => setAttente((a) => a - 1), 1000);
    return () => clearTimeout(minuterie);
  }, [attente]);

  async function demanderCode() {
    const numero = numeroInternational(indicatif, national);
    if (!numero) return setErreur(t('Numéro de portable invalide'));
    if (contact?.verifie && contact.telephone === numero) return setErreur(t('C’est déjà le numéro de votre compte.'));
    setErreur(null);
    setEnvoi(true);
    const probleme = await envoyerCodeTelephone(numero);
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    setEnvoye(numero);
    setCode('');
    setEssais(0);
    setAttente(ATTENTE_RENVOI);
  }

  async function valider() {
    if (!envoye) return;
    if (essais >= ESSAIS_MAX) return setErreur(t('Trop d’essais. Demandez un nouveau code.'));
    setErreur(null);
    setEnvoi(true);
    const probleme = await verifierCodeTelephone(envoye, code);
    setEnvoi(false);
    if (probleme) {
      setEssais((e) => e + 1);
      return setErreur(probleme);
    }
    Alert.alert(t('Numéro confirmé'), t('Votre nouveau numéro est enregistré.'));
    navigation.goBack();
  }

  const actuel = contact?.telephone
    ? `${contact.telephone} · ${contact.verifie ? t('vérifié') : t('non vérifié')}`
    : t('Aucun numéro enregistré');

  if (smsActif === false && session) {
    return (
      <Screen scroll style={styles.pile}>
        <EnTete titre={t('Téléphone portable')} sousTitre={contact === undefined ? undefined : actuel} />
        <SaisieNumero
          uid={session.user.id}
          actuel={contact?.telephone}
          onEnregistre={() => {
            Alert.alert(t('Numéro enregistré'), t('Vous pouvez désormais vous connecter avec ce numéro.'));
            navigation.goBack();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll style={styles.pile}>
      <EnTete titre={t('Téléphone portable')} sousTitre={contact === undefined ? undefined : actuel} />
      {!envoye ? (
        <>
          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Indicatif')}
            </Typo>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.indicatifs}>
              {INDICATIFS.map((i) => (
                <Chip key={i.code} libelle={`${i.code} ${t(i.pays)}`} actif={indicatif === i.code} onPress={() => setIndicatif(i.code)} />
              ))}
            </ScrollView>
          </View>
          <Champ
            libelle={t('Nouveau numéro')}
            value={national}
            onChangeText={(v) => {
              setNational(v);
              setErreur(null);
            }}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={20}
            placeholder={indicatif === '+221' ? '77 123 45 67' : undefined}
            returnKeyType="send"
            onSubmitEditing={demanderCode}
            erreur={erreur ?? undefined}
          />
          <Typo niveau="footnote" ton="tertiaire">
            {t('Un code à six chiffres part par SMS à ce numéro. Votre numéro actuel reste en place tant que le code n’est pas validé.')}
          </Typo>
          <Button label={t('Recevoir le code')} onPress={demanderCode} loading={envoi} />
        </>
      ) : (
        <>
          <Typo niveau="body" ton="secondaire">
            {t('Code envoyé au {numero}.', { numero: envoye })}
          </Typo>
          <Champ
            libelle={t('Code reçu par SMS')}
            value={code}
            onChangeText={(v) => {
              setCode(v.replace(/\D/g, ''));
              setErreur(null);
            }}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={valider}
            erreur={erreur ?? undefined}
          />
          <Button label={t('Valider')} onPress={valider} loading={envoi} disabled={code.length !== 6} />
          <Button
            variante="secondaire"
            label={attente > 0 ? t('Renvoyer le code ({n} s)', { n: attente }) : t('Renvoyer le code')}
            disabled={attente > 0 || envoi}
            onPress={demanderCode}
          />
          <Button variante="discret" label={t('Changer de numéro')} onPress={() => setEnvoye(null)} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pile: { gap: spacing.md },
  bloc: { gap: spacing.xs },
  indicatifs: { gap: spacing.xs, paddingRight: spacing.md },
});
