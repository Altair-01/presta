import type { Metadata } from 'next';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { tServeur } from '@/lib/langue-serveur';
import { FormulaireTelephone } from './FormulaireTelephone';
import { DeclarationTelephone } from './DeclarationTelephone';
import { destinationSure } from '@/lib/destination';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Téléphone portable') };
}

export default async function Telephone({ searchParams }: { searchParams: Promise<{ retour?: string }> }) {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/compte/telephone');
  const supabase = await supabaseServeur();
  // Sans fournisseur SMS actif, le numéro se déclare sans code (non vérifié).
  const { data: sms } = await supabase.rpc('parametre_entier', { cle: 'compte.sms_actif', defaut: 0 });
  const { retour } = await searchParams;
  const [t, { data: contact }] = await Promise.all([
    tServeur(),
    supabase.from('profils_contact').select('telephone, telephone_verifie_le').eq('profil_id', moi.id).maybeSingle(),
  ]);
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{moi.telephone ? t('Téléphone portable') : t('Votre numéro de portable')}</h1>
        {!moi.telephone ? (
          <p>
            {t('Il est désormais demandé à chaque compte : l’équipe peut vous joindre au sujet d’une réservation, et vous pouvez vous connecter avec lui.')}
          </p>
        ) : null}
        <p className="secondaire">
          {contact?.telephone
            ? `${contact.telephone} · ${contact.telephone_verifie_le ? t('vérifié') : t('non vérifié')}`
            : t('Aucun numéro enregistré')}
        </p>
      </div>
      {sms === 1 ? (
        <FormulaireTelephone actuel={contact?.telephone_verifie_le ? contact.telephone : null} />
      ) : (
        <DeclarationTelephone actuel={contact?.telephone ?? null} retour={destinationSure(retour ?? '/compte')} />
      )}
    </div>
  );
}
