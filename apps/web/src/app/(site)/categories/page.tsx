import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Métiers') };
}

/** Le catalogue : huit familles, leurs métiers, et combien de prestataires vérifiés chacun compte. */
export default async function Categories() {
  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('categories').select('id, key, label, parent_id, prestataires(count)').order('sort_order');
  if (error) throw new Error('Catalogue impossible à charger');
  const lignes = (data ?? []) as { id: string; key: string; label: string; parent_id: string | null; prestataires: { count: number }[] }[];
  const familles = lignes.filter((l) => l.parent_id === null);

  return (
    <div className="page">
      <div className="pile">
        <h1>{t('Métiers')}</h1>
        <p className="secondaire">{t('Chercher parmi {nbMetiers} métiers', { nbMetiers: lignes.length - familles.length })}</p>
      </div>
      <div className="grille">
        {familles.map((f) => {
          const metiers = lignes.filter((l) => l.parent_id === f.id);
          return (
            <section key={f.id} id={f.key} className="carte" style={{ scrollMarginTop: 84 }}>
              <h2 style={{ fontSize: 19 }}>{o.catalogue(f.label)}</h2>
              <div className="puces">
                {metiers.map((m) => {
                  const nb = m.prestataires?.[0]?.count ?? 0;
                  const nom = o.catalogue(m.label);
                  return nb > 0 ? (
                    <Link key={m.id} className="puce" href={`/recherche?q=${encodeURIComponent(nom)}`}>
                      {nom}
                    </Link>
                  ) : (
                    <span key={m.id} className="puce" aria-disabled="true" style={{ opacity: 0.45 }} title={t('bientôt')}>
                      {nom}
                    </span>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
