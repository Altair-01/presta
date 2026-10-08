import { ImageResponse } from 'next/og';
import { createClient } from '@supabase/supabase-js';
import { libelleCatalogue, montant, traduire, type Langue } from '@presta/i18n';

/**
 * Images de partage (Open Graph, 1200 × 630, 08/10/2026) : celle du site, et
 * celle de chaque fiche (sa photo, son nom, son métier, sa ville, son tarif
 * indicatif), lue avec la clé publique : rien qu'un visiteur ne voie déjà.
 */
export const TAILLE = { width: 1200, height: 630 };

const COULEURS = { fond: '#f6f8f4', texte: '#0d1133', second: '#4a4f7a', action: '#0f7a5a', laiton: '#8a6b1f', pale: '#f7f0de' };

function Marque() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, fontWeight: 700, color: COULEURS.texte }}>
      <div style={{ width: 22, height: 40, borderRadius: 11, background: COULEURS.texte }} />
      <div style={{ width: 26, height: 26, borderRadius: 13, background: '#c9a04b', marginLeft: -20, marginTop: -14 }} />
      presta konnect
    </div>
  );
}

export function imageSite(langue: Langue) {
  const t = (x: string) => traduire(langue, x);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: COULEURS.fond }}>
        <Marque />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 68, fontWeight: 700, color: COULEURS.texte, lineHeight: 1.08, maxWidth: 900 }}>
            {t('Des prestataires vérifiés partout au Sénégal')}
          </div>
          <div style={{ fontSize: 30, color: COULEURS.second }}>{t('Recherchez, écrivez, réservez.')}</div>
        </div>
        <div style={{ display: 'flex', fontSize: 26, color: COULEURS.action, fontWeight: 600 }}>prestakonnect.com</div>
      </div>
    ),
    TAILLE,
  );
}

export async function imageFiche(slug: string, langue: Langue) {
  const t = (x: string, v?: Record<string, string | number>) => traduire(langue, x, v);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { data: f } =
    url && cle
      ? await createClient(url, cle, { auth: { persistSession: false } })
          .from('prestataires')
          .select('nom_entreprise, ville, region, photos, cover_image_url, a_partir_de_fcfa, verifie, categories(label)')
          .eq('slug', slug)
          .maybeSingle()
      : { data: null };
  if (!f) return imageSite(langue);
  const photo = f.photos?.[0] ?? f.cover_image_url ?? null;
  const metier = libelleCatalogue(langue, (f.categories as unknown as { label: string } | null)?.label);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: COULEURS.fond }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" width={520} height={630} style={{ width: 520, height: 630, objectFit: 'cover' }} />
        ) : null}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 56 }}>
          <Marque />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {f.verifie ? (
              <div style={{ display: 'flex', alignSelf: 'flex-start', padding: '8px 18px', borderRadius: 999, background: COULEURS.pale, color: COULEURS.laiton, fontSize: 24, fontWeight: 700 }}>
                {`✓ ${t('Vérifié')}`}
              </div>
            ) : null}
            <div style={{ fontSize: 56, fontWeight: 700, color: COULEURS.texte, lineHeight: 1.08 }}>{f.nom_entreprise}</div>
            <div style={{ fontSize: 30, color: COULEURS.second }}>{[metier, f.ville].filter(Boolean).join(' · ')}</div>
            {f.a_partir_de_fcfa !== null ? (
              <div style={{ fontSize: 30, color: COULEURS.laiton, fontWeight: 600 }}>
                {t('à partir de {prix}', { prix: montant(langue, f.a_partir_de_fcfa) })}
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', fontSize: 24, color: COULEURS.action, fontWeight: 600 }}>prestakonnect.com</div>
        </div>
      </div>
    ),
    TAILLE,
  );
}
