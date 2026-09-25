import { supabaseServeur } from './supabase/serveur';

export type Moi = {
  id: string;
  email: string | null;
  nom: string | null;
  role: 'client' | 'prestataire' | 'admin';
};

/** Le visiteur connecté et son profil, ou null. */
export async function moiServeur(): Promise<Moi | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profil } = await supabase
    .from('profils')
    .select('role, nom_complet')
    .eq('id', data.user.id)
    .maybeSingle();
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    nom: profil?.nom_complet ?? null,
    role: (profil?.role as Moi['role']) ?? 'client',
  };
}
