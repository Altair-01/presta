import { supabaseServeur } from './supabase/serveur';

export type Moi = {
  id: string;
  email: string | null;
  /** Nouvelle adresse en attente de confirmation (ANO-042). */
  nouvelleAdresse: string | null;
  nom: string | null;
  role: 'client' | 'prestataire' | 'admin';
  /** Membre de l'équipe (espace administrateur), quel que soit son rôle. */
  equipe: boolean;
};

/** Le visiteur connecté et son profil, ou null. */
export async function moiServeur(): Promise<Moi | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const [{ data: profil }, { data: equipe }] = await Promise.all([
    supabase.from('profils').select('role, nom_complet').eq('id', data.user.id).maybeSingle(),
    // admin_moi répond aussi avant le second facteur (is_admin, non) : le lien vers l'administration reste.
    supabase.rpc('admin_moi'),
  ]);
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    nouvelleAdresse: data.user.new_email ?? null,
    nom: profil?.nom_complet ?? null,
    role: (profil?.role as Moi['role']) ?? 'client',
    equipe: !!equipe,
  };
}
