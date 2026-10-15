import { initiales } from '@/lib/outils';

/** Photo de profil ronde ; sans photo, les initiales. */
export function PhotoProfil({ url, nom, taille = 88 }: { url: string | null | undefined; nom: string; taille?: number }) {
  return (
    <span className="photo-profil" style={{ width: taille, height: taille }} role={url ? 'img' : undefined} aria-label={url ? nom : undefined}>
      {url ? (
        // oxlint-disable-next-line nextjs/no-img-element -- aperçu local (blob:) avant l'envoi, que next/image ne sait pas servir
        <img src={url} alt="" />
      ) : (
        <span aria-hidden="true">{initiales(nom)}</span>
      )}
    </span>
  );
}

/** La bannière s'affiche à ce rapport (largeur / hauteur), comme dans l'appli : ce qu'on cadre est ce qu'on voit. */
export const RATIO_BANNIERE = 3;

/** Bannière du profil ; sans image, le dégradé de la charte, adouci. */
export function BanniereProfil({ url }: { url: string | null | undefined }) {
  return (
    <div className="banniere-profil">
      {/* oxlint-disable-next-line nextjs/no-img-element -- aperçu local (blob:) avant l'envoi */}
      {url ? <img src={url} alt="" /> : null}
    </div>
  );
}
