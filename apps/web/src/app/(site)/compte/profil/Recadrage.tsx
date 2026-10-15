'use client';
import { useEffect, useRef, useState } from 'react';
import { useOutils } from '@/components/Langue';

const ZOOM_MAX = 4;

type Etat = { zoom: number; x: number; y: number };

/**
 * Recadrage de la photo de profil (carré, guide rond) et de la bannière (3:1), 15/10/2026 —
 * même règle que l'application. L'image arrive recadrée au centre, à la plus petite taille qui
 * remplit le cadre : « Valider » tout de suite suffit. Glisser déplace ; la molette, deux doigts
 * ou le curseur zooment ; les flèches du clavier déplacent aussi. L'image couvre toujours le cadre.
 */
export function Recadrage({
  fichier,
  ratio,
  rond,
  titre,
  coteMax,
  onValider,
  onAnnuler,
  onIllisible,
}: {
  fichier: File | null;
  ratio: number;
  rond?: boolean;
  titre: string;
  /** Plus grand côté du résultat, en pixels. */
  coteMax: number;
  onValider: (image: Blob) => void;
  onAnnuler: () => void;
  onIllisible: () => void;
}) {
  const { t } = useOutils();
  const boite = useRef<HTMLDialogElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<{ bitmap: ImageBitmap; url: string } | null>(null);
  const [largeur, setLargeur] = useState(0);
  const [etat, setEtat] = useState<Etat>({ zoom: 1, x: 0, y: 0 });
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const depart = useRef<{ etat: Etat; ecart: number | null; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!fichier) {
      boite.current?.close();
      return;
    }
    let vivant = true;
    let url = '';
    createImageBitmap(fichier, { imageOrientation: 'from-image' })
      .then((bitmap) => {
        if (!vivant) return bitmap.close();
        url = URL.createObjectURL(fichier);
        setImage({ bitmap, url });
        setEtat({ zoom: 1, x: 0, y: 0 });
        boite.current?.showModal();
        setLargeur(zone.current?.clientWidth ?? 0);
      })
      // HEIC hors Safari, fichier abîmé.
      .catch(() => vivant && onIllisible());
    return () => {
      vivant = false;
      if (url) URL.revokeObjectURL(url);
      setImage((i) => {
        i?.bitmap.close();
        return null;
      });
    };
  }, [fichier, onIllisible]);

  const hauteur = largeur / ratio;
  const iw = image?.bitmap.width ?? 1;
  const ih = image?.bitmap.height ?? 1;
  const base = largeur ? Math.max(largeur / iw, hauteur / ih) : 1;

  const borner = (e: Etat): Etat => {
    const zoom = Math.min(ZOOM_MAX, Math.max(1, e.zoom));
    const s = base * zoom;
    const mx = (iw * s - largeur) / 2;
    const my = (ih * s - hauteur) / 2;
    return { zoom, x: Math.max(-mx, Math.min(mx, e.x)), y: Math.max(-my, Math.min(my, e.y)) };
  };

  const ecart = () => {
    const [a, b] = [...pointeurs.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  };
  const repartir = (x: number, y: number) => {
    depart.current = { etat, ecart: ecart(), x, y };
  };

  function bas(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    repartir(e.clientX, e.clientY);
  }
  function deplace(e: React.PointerEvent) {
    if (!pointeurs.current.has(e.pointerId) || !depart.current) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = ecart();
    const { etat: e0, ecart: d0, x, y } = depart.current;
    const zoom = d && d0 ? e0.zoom * (d / d0) : e0.zoom;
    setEtat(borner({ zoom, x: e0.x + e.clientX - x, y: e0.y + e.clientY - y }));
  }
  function haut(e: React.PointerEvent) {
    pointeurs.current.delete(e.pointerId);
    const reste = [...pointeurs.current.values()][0];
    depart.current = null;
    if (reste) repartir(reste.x, reste.y);
  }

  function clavier(e: React.KeyboardEvent) {
    const pas = 10;
    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
    if (!d) return;
    e.preventDefault();
    setEtat((s) => borner({ ...s, x: s.x + d[0], y: s.y + d[1] }));
  }

  async function valider() {
    if (!image || !largeur) return;
    const s = base * etat.zoom;
    const sw = Math.min(iw, largeur / s);
    const sh = Math.min(ih, hauteur / s);
    const sx = Math.max(0, Math.min(iw - sw, ((iw * s - largeur) / 2 - etat.x) / s));
    const sy = Math.max(0, Math.min(ih - sh, ((ih * s - hauteur) / 2 - etat.y) / s));
    // Jamais agrandie : le résultat garde au plus la définition de la zone choisie.
    const echelle = Math.min(1, coteMax / Math.max(sw, sh));
    const toile = document.createElement('canvas');
    toile.width = Math.round(sw * echelle);
    toile.height = Math.round(sh * echelle);
    toile.getContext('2d')!.drawImage(image.bitmap, sx, sy, sw, sh, 0, 0, toile.width, toile.height);
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', 0.9));
    if (blob) onValider(blob);
    else onIllisible();
  }

  const s = base * etat.zoom;
  const place = { width: iw * s, height: ih * s, left: (largeur - iw * s) / 2 + etat.x, top: (hauteur - ih * s) / 2 + etat.y };
  return (
    <dialog ref={boite} className="dialogue recadrage" aria-labelledby="titre-recadrage" onCancel={onAnnuler}>
      <div className="pile">
        <h2 id="titre-recadrage">{titre}</h2>
        <p className="secondaire petit">{t('Déplacez la photo et zoomez pour choisir ce qui s’affiche.')}</p>
        <div className="recadrage-scene">
          {/* Zone de déplacement en deux dimensions : souris, doigts et flèches du clavier (aucun
              élément natif ne le fait) ; le curseur « Zoom » ci-dessous reste l'alternative standard. */}
          {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <div
            ref={zone}
            className="recadrage-cadre"
            style={{ height: hauteur || undefined, aspectRatio: largeur ? undefined : String(ratio), width: rond ? 'min(100%, 320px)' : '100%', marginInline: 'auto' }}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- les flèches y déplacent la photo
            tabIndex={0}
            role="application"
            aria-label={t('Cadre de recadrage : les flèches déplacent la photo.')}
            onPointerDown={bas}
            onPointerMove={deplace}
            onPointerUp={haut}
            onPointerCancel={haut}
            onWheel={(e) => setEtat((x) => borner({ ...x, zoom: x.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08) }))}
            onKeyDown={clavier}
          >
            {image && largeur ? (
              <>
                {/* Hors du cadre, la photo reste visible, voilée : on voit ce qu'on laisse. */}
                {/* oxlint-disable-next-line nextjs/no-img-element -- photo locale (blob:) en cours de cadrage */}
                <img src={image.url} alt="" draggable={false} className="voilee" style={place} />
                <div className="recadrage-coupe" style={{ borderRadius: rond ? '50%' : 12 }}>
                  {/* oxlint-disable-next-line nextjs/no-img-element -- photo locale (blob:) en cours de cadrage */}
                  <img src={image.url} alt="" draggable={false} style={place} />
                </div>
              </>
            ) : null}
          </div>
        </div>
        <label className="champ">
          {t('Zoom')}
          <input
            type="range"
            min={1}
            max={ZOOM_MAX}
            step={0.01}
            value={etat.zoom}
            onChange={(e) => setEtat((x) => borner({ ...x, zoom: Number(e.target.value) }))}
          />
        </label>
        <div className="ligne">
          <button type="button" className="bouton plein" disabled={!image} onClick={valider}>
            {t('Valider le cadrage')}
          </button>
          <button type="button" className="bouton discret" onClick={onAnnuler}>
            {t('Annuler')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
