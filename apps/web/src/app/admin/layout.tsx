import type { Metadata } from 'next';
import Link from 'next/link';
import './admin.css';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { tServeur } from '@/lib/langue-serveur';
import { FournisseurAdmin, type MoiAdmin } from './_lib/contexte';
import { Coque } from './_composants/Coque';
import { SecondFacteur } from './_composants/SecondFacteur';
import { SynchroLangue } from '@/components/SynchroLangue';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: { default: t('Administration'), template: `%s · ${t('Administration')}` } };
}

/**
 * Porte de l'espace administrateur, côté serveur : sans session, direction la
 * connexion ; sans appartenance à l'équipe, accès refusé. Ce n'est qu'une
 * première barrière — chaque fonction de la base revérifie sa permission.
 */
export default async function Admin({ children }: { children: React.ReactNode }) {
  const supabase = await supabaseServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return versConnexion('/admin');

  const { data } = await supabase.rpc('admin_moi');
  const moi = data as MoiAdmin | null;
  if (!moi) {
    const t = await tServeur();
    return (
      <main className="page etroite vide">
        <h1>{t('Accès refusé')}</h1>
        <p>{t('Cet espace est réservé à l’équipe Presta Konnect.')}</p>
        <Link className="bouton vide" href="/recherche">
          {t('Retour à la plateforme')}
        </Link>
      </main>
    );
  }
  // Second facteur pas encore validé dans cette session : la base ne donne
  // aucune permission, l'écran du code remplace l'administration.
  if (moi.second_facteur && moi.second_facteur !== 'valide') {
    return (
      <>
        <SynchroLangue compte={user.id} />
        <SecondFacteur etat={moi.second_facteur} />
      </>
    );
  }
  return (
    <FournisseurAdmin moi={moi}>
      <SynchroLangue compte={user.id} />
      <Coque>{children}</Coque>
    </FournisseurAdmin>
  );
}
