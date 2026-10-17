import { useState } from 'react';
import { numeroInternational } from '@presta/schemas';
import { Button } from './Button';
import { ChampTelephone } from './ChampTelephone';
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
      <ChampTelephone
        libelle={t('Numéro de portable')}
        indicatif={indicatif}
        onIndicatif={setIndicatif}
        value={national}
        onChangeText={(v) => {
          setNational(v);
          setErreur(null);
        }}
        returnKeyType="done"
        onSubmitEditing={enregistrer}
        erreur={erreur ?? undefined}
        aide={t('Jamais affiché aux autres utilisateurs. Il vous permet aussi de vous connecter.')}
      />
      <Button label={t('Enregistrer')} onPress={enregistrer} loading={envoi} />
    </>
  );
}

