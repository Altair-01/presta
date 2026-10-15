import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { tServeur } from '@/lib/langue-serveur';
import { FormulaireTelephone } from './FormulaireTelephone';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Téléphone portable') };
}

export default async function Telephone() {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/compte/telephone');
  const supabase = await supabaseServeur();
  // Pas de fournisseur SMS actif : rien à proposer ici.
  const { data: sms } = await supabase.rpc('parametre_entier', { cle: 'compte.sms_actif', defaut: 0 });
  if (sms !== 1) redirect('/compte');
  const [t, { data: contact }] = await Promise.all([
    tServeur(),
    supabase.from('profils_contact').select('telephone, telephone_verifie_le').eq('profil_id', moi.id).maybeSingle(),
  ]);
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Téléphone portable')}</h1>
        <p className="secondaire">
          {contact?.telephone
            ? `${contact.telephone} · ${contact.telephone_verifie_le ? t('vérifié') : t('non vérifié')}`
            : t('Aucun numéro enregistré')}
        </p>
      </div>
      <FormulaireTelephone actuel={contact?.telephone_verifie_le ? contact.telephone : null} />
    </div>
  );
}
