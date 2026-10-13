import type { Metadata } from 'next';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { tServeur } from '@/lib/langue-serveur';
import { FormulaireProfil } from './FormulaireProfil';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Modifier mon profil') };
}

export default async function ModifierProfil() {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/compte/profil');
  const supabase = await supabaseServeur();
  const [t, { data: profil }, { data: regions }] = await Promise.all([
    tServeur(),
    supabase.from('profils').select('prenom, nom, nom_affichage, bio, ville, region, avatar_url, banniere_url, nom_complet').eq('id', moi.id).single(),
    supabase.from('regions').select('code, nom').order('sort_order'),
  ]);
  if (!profil) return versConnexion('/compte/profil');
  return (
    <div className="page etroite">
      <h1>{t('Modifier mon profil')}</h1>
      <FormulaireProfil uid={moi.id} profil={profil} regions={regions ?? []} />
    </div>
  );
}
