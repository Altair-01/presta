/**
 * Une erreur de Supabase qui veut dire « n'existe pas, ou pas pour vous »,
 * par opposition à une panne (réseau, serveur). Une page ne doit jamais
 * afficher « introuvable » parce que le réseau a lâché (audit UX du 05/10/2026).
 */
export function estIntrouvable(e: { code?: string; hint?: string | null } | null | undefined): boolean {
  return !!e && (e.code === 'PT404' || e.code === 'P0002' || e.code === 'PGRST116' || e.hint === 'introuvable');
}
