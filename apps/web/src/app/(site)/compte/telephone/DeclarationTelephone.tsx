'use client';
import { useState } from 'react';
import { INDICATIFS, numeroInternational } from '@presta/schemas';
import { declarerTelephone } from '@/app/actions/compte';
import { useOutils } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

/**
 * Déclarer son numéro sans code SMS (aucun fournisseur actif) : enregistré « non vérifié »,
 * unique (un compte par numéro). Puis retour à la page d'où l'on venait.
 */
export function DeclarationTelephone({ actuel, retour }: { actuel: string | null; retour: string }) {
  const { t } = useOutils();
  const toast = useToast();
  const [indicatif, setIndicatif] = useState('+221');
  const [national, setNational] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const numero = numeroInternational(indicatif, national);
    if (!numero) return setErreur(t('Numéro de portable invalide'));
    if (numero === actuel) return setErreur(t('C’est déjà le numéro de votre compte.'));
    setErreur(null);
    setEnvoi(true);
    const r = await declarerTelephone(numero);
    setEnvoi(false);
    if (r === 'pris') return setErreur(t('Ce numéro est déjà utilisé par un autre compte.'));
    if (r === 'invalide') return setErreur(t('Numéro de portable invalide'));
    if (r !== 'ok') return setErreur(t('Numéro non enregistré. Vérifiez votre connexion, puis réessayez.'));
    toast(t('Numéro enregistré'));
    // Navigation complète : le layout (garde du numéro) doit relire l'état, une navigation
    // interne le garderait et ramènerait ici.
    window.location.assign(retour);
  }

  return (
    <form className="pile" onSubmit={enregistrer} noValidate>
      <div className="ligne" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label className="champ" style={{ flex: '0 0 auto' }}>
          {t('Indicatif')}
          <select value={indicatif} onChange={(e) => setIndicatif(e.target.value)}>
            {INDICATIFS.map((i) => (
              <option key={i.code} value={i.code}>
                {i.code} {t(i.pays)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ" style={{ flex: '1 1 200px' }}>
          {t('Numéro de portable')}
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            maxLength={20}
            value={national}
            placeholder={indicatif === '+221' ? '77 123 45 67' : undefined}
            aria-invalid={!!erreur}
            onChange={(e) => {
              setNational(e.target.value);
              setErreur(null);
            }}
          />
        </label>
      </div>
      <p className="tertiaire petit">{t('Jamais affiché aux autres utilisateurs. Il vous permet aussi de vous connecter.')}</p>
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <div className="ligne">
        <button className="bouton plein" disabled={envoi}>
          {envoi ? t('Envoi…') : t('Enregistrer')}
        </button>
      </div>
    </form>
  );
}
