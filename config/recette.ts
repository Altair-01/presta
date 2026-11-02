/** Vérifications de build : la recette ne doit jamais cibler la production. */
export const REF_PRODUCTION = 'cvqzuwkmphngmutdpule';
const EAS_PRODUCTION = 'e5a119ff-d034-4da7-a1bf-79655459ff71';
type Variables = Record<string, string | undefined>;

export function validerRecette(env: Variables) {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = env.SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) throw new Error('URL et clé publique de recette requises.');
  const cible = new URL(url);
  if (cible.username || cible.password || cible.search || cible.hash || !['', '/'].includes(cible.pathname)) {
    throw new Error('URL Supabase de recette inattendue.');
  }
  if (cible.hostname === `${REF_PRODUCTION}.supabase.co` || env.PRESTA_RECETTE_REF === REF_PRODUCTION) {
    throw new Error('La recette ne peut pas cibler la production.');
  }
  if (['127.0.0.1', 'localhost'].includes(cible.hostname)) {
    if (cible.protocol !== 'http:' || cible.port !== '55421') throw new Error('Port de recette local attendu : 55421.');
  } else if (
    !env.PRESTA_RECETTE_REF || !/^[a-z]{20}$/.test(env.PRESTA_RECETTE_REF) ||
    cible.protocol !== 'https:' || cible.hostname !== `${env.PRESTA_RECETTE_REF}.supabase.co`
  ) {
    throw new Error('Une référence de recette distincte et explicite est requise.');
  }
  if (cle.startsWith('sb_secret_') || env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY) {
    throw new Error('Les clients de recette ne doivent pas embarquer de clé privilégiée.');
  }
  if (cle.startsWith('eyJ')) {
    try {
      const base64 = cle.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const charge = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
      if (charge.role !== 'anon') throw new Error('role');
    } catch {
      throw new Error('Une clé JWT publique anon est requise.');
    }
  }
  const eas = env.PRESTA_EAS_PROJECT_ID;
  if (eas && (eas === EAS_PRODUCTION || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(eas))) {
    throw new Error('Le projet EAS de recette doit être distinct de celui de production.');
  }
  if (env.EAS_BUILD === 'true' && !eas) throw new Error('Projet EAS de recette requis pour une build cloud.');
  return { supabaseUrl: cible.origin, supabaseAnonKey: cle, easProjectId: eas };
}
