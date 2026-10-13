'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { INDICATIFS, codeSms, numeroInternational } from '@presta/schemas';
import { envoyerCodeTelephone, verifierCodeTelephone, type ResultatTelephone } from '@/app/actions/compte';
import { sessionChangee } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

const ATTENTE_RENVOI = 60;
const ESSAIS_MAX = 5;

/**
 * Changer son numéro : code par SMS au nouveau numéro (Supabase Auth, fournisseur SMS configuré
 * dans le projet), numéro enregistré et marqué vérifié par le serveur une fois le code validé.
 * L'ancien numéro reste en place jusque-là.
 */
export function FormulaireTelephone({ actuel }: { actuel: string | null }) {
  const { t } = useOutils();
  const router = useRouter();
  const toast = useToast();
  const [indicatif, setIndicatif] = useState('+221');
  const [national, setNational] = useState('');
  const [envoye, setEnvoye] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [attente, setAttente] = useState(0);
  const [essais, setEssais] = useState(0);

  const messages: Record<Exclude<ResultatTelephone, 'ok'>, string> = {
    invalide: t('Numéro de portable invalide'),
    pris: t('Ce numéro est déjà utilisé par un autre compte.'),
    patienter: t('Trop de codes demandés. Patientez quelques minutes avant de réessayer.'),
    sms_indisponible: t('L’envoi de SMS n’est pas encore disponible. Réessayez plus tard ou écrivez-nous.'),
    code: t('Code non reconnu. Vérifiez-le, puis réessayez.'),
    expire: t('Ce code a expiré ou n’est pas le bon. Demandez-en un nouveau.'),
    erreur: t('Code non envoyé. Vérifiez votre connexion, puis réessayez.'),
  };

  useEffect(() => {
    if (attente <= 0) return;
    const m = setTimeout(() => setAttente((a) => a - 1), 1000);
    return () => clearTimeout(m);
  }, [attente]);

  async function demander(e?: React.FormEvent) {
    e?.preventDefault();
    const numero = envoye ?? numeroInternational(indicatif, national);
    if (!numero) return setErreur(t('Numéro de portable invalide'));
    if (numero === actuel) return setErreur(t('C’est déjà le numéro de votre compte.'));
    setErreur(null);
    setEnvoi(true);
    const r = await envoyerCodeTelephone(numero);
    setEnvoi(false);
    if (r !== 'ok') return setErreur(messages[r]);
    setEnvoye(numero);
    setCode('');
    setEssais(0);
    setAttente(ATTENTE_RENVOI);
  }

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (!envoye) return;
    if (essais >= ESSAIS_MAX) return setErreur(t('Trop d’essais. Demandez un nouveau code.'));
    const lu = codeSms.safeParse(code);
    if (!lu.success) return setErreur(t(lu.error.issues[0].message));
    setErreur(null);
    setEnvoi(true);
    const r = await verifierCodeTelephone(envoye, lu.data);
    setEnvoi(false);
    if (r !== 'ok') {
      setEssais((n) => n + 1);
      return setErreur(messages[r]);
    }
    await sessionChangee();
    toast(t('Numéro confirmé'));
    router.push('/compte');
    router.refresh();
  }

  const message = erreur ? (
    <p className="erreur" role="alert">
      {erreur}
    </p>
  ) : null;

  if (!envoye) {
    return (
      <form className="pile" onSubmit={demander} noValidate>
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
            {t('Nouveau numéro')}
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={20}
              value={national}
              placeholder={indicatif === '+221' ? '77 123 45 67' : undefined}
              onChange={(e) => {
                setNational(e.target.value);
                setErreur(null);
              }}
            />
          </label>
        </div>
        <p className="tertiaire petit">
          {t('Un code à six chiffres part par SMS à ce numéro. Votre numéro actuel reste en place tant que le code n’est pas validé.')}
        </p>
        {message}
        <div className="ligne">
          <button className="bouton plein" disabled={envoi}>
            {envoi ? t('Envoi…') : t('Recevoir le code')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="pile" onSubmit={valider} noValidate>
      <p className="secondaire">{t('Code envoyé au {numero}.', { numero: envoye })}</p>
      <label className="champ">
        {t('Code reçu par SMS')}
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ''));
            setErreur(null);
          }}
        />
      </label>
      {message}
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button className="bouton plein" disabled={envoi || code.length !== 6}>
          {t('Valider')}
        </button>
        <button type="button" className="bouton vide" disabled={attente > 0 || envoi} onClick={() => demander()}>
          {attente > 0 ? t('Renvoyer le code ({n} s)', { n: attente }) : t('Renvoyer le code')}
        </button>
        <button type="button" className="bouton discret" onClick={() => setEnvoye(null)}>
          {t('Changer de numéro')}
        </button>
      </div>
    </form>
  );
}
