import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { INDICATIFS, numeroInternational } from '@presta/schemas';
import { Typo } from './Typo';
import { Button } from './Button';
import { Champ } from './Champ';
import { Chip } from './Badge';
import { spacing } from '../theme';
import { declarerTelephone } from '../lib/profil';
import { t } from '../lib/langue';

/**
 * Déclarer son numéro de portable sans code SMS (aucun fournisseur actif) : indicatif, numéro,
 * enregistrement. Le numéro est gardé « non vérifié » ; la base le veut unique.
 */
export function SaisieNumero({ uid, actuel, onEnregistre }: { uid: string; actuel?: string | null; onEnregistre: (numero: string) => void }) {
  const [indicatif, setIndicatif] = useState('+221');
  const [national, setNational] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer() {
    const numero = numeroInternational(indicatif, national);
    if (!numero) return setErreur(t('Numéro de portable invalide'));
    if (numero === actuel) return setErreur(t('C’est déjà le numéro de votre compte.'));
    setErreur(null);
    setEnvoi(true);
    const probleme = await declarerTelephone(uid, numero);
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    onEnregistre(numero);
  }

  return (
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
        libelle={t('Numéro de portable')}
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
        returnKeyType="done"
        onSubmitEditing={enregistrer}
        erreur={erreur ?? undefined}
        aide={t('Jamais affiché aux autres utilisateurs. Il vous permet aussi de vous connecter.')}
      />
      <Button label={t('Enregistrer')} onPress={enregistrer} loading={envoi} />
    </>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: spacing.xs },
  indicatifs: { gap: spacing.xs, paddingRight: spacing.md },
});
