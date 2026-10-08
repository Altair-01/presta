'use client';
import { useEffect, useRef, useState } from 'react';
import { useOutils } from './Langue';

/**
 * Visionneuse : les photos en entier, par-dessus la page. Flèches (clavier ou
 * boutons) pour passer de l'une à l'autre ; Échap, ✕ ou un clic à côté pour
 * fermer. `index` à `null` : fermée.
 */
export function Visionneuse({ photos, index, onFermer }: { photos: string[]; index: number | null; onFermer: () => void }) {
  const { t } = useOutils();
  const boite = useRef<HTMLDialogElement>(null);
  const [courante, setCourante] = useState(0);

  useEffect(() => {
    const d = boite.current;
    if (!d) return;
    if (index === null) {
      if (d.open) d.close();
      return;
    }
    setCourante(index);
    if (!d.open) d.showModal();
  }, [index]);

  const aller = (pas: number) => setCourante((i) => (i + pas + photos.length) % photos.length);
  const libelle = t('Photo {n} sur {total}', { n: courante + 1, total: photos.length });

  return (
    // Un clic sur le fond (le dialog lui-même) ferme ; Échap et les boutons font de même au clavier.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={boite}
      className="visionneuse"
      aria-label={libelle}
      onClose={onFermer}
      onClick={(e) => {
        if (e.target === e.currentTarget) boite.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') aller(1);
        if (e.key === 'ArrowLeft') aller(-1);
      }}
    >
      {index !== null && photos[courante] ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photos[courante]} alt={libelle} />
          <button type="button" className="bouton-icone fermer" aria-label={t('Fermer')} onClick={() => boite.current?.close()}>
            ✕
          </button>
          {photos.length > 1 ? (
            <>
              <button type="button" className="bouton-icone precedente" aria-label={t('Photo précédente')} onClick={() => aller(-1)}>
                ‹
              </button>
              <button type="button" className="bouton-icone suivante" aria-label={t('Photo suivante')} onClick={() => aller(1)}>
                ›
              </button>
              <span className="compteur chiffres">
                {courante + 1} / {photos.length}
              </span>
            </>
          ) : null}
        </>
      ) : null}
    </dialog>
  );
}

/**
 * Une rangée de photos entières (la largeur suit les proportions de chaque
 * photo), qui s'ouvrent en grand au clic.
 */
export function Galerie({ photos, hauteur = 220 }: { photos: string[]; hauteur?: number }) {
  const { t } = useOutils();
  const [vue, setVue] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <>
      <div className="galerie">
        {photos.map((url, i) => (
          <button
            key={url}
            type="button"
            className="galerie-photo"
            style={{ height: hauteur }}
            aria-label={t('Photo {n} sur {total}, voir en grand', { n: i + 1, total: photos.length })}
            onClick={() => setVue(i)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading={i > 2 ? 'lazy' : undefined} />
          </button>
        ))}
      </div>
      <Visionneuse photos={photos} index={vue} onFermer={() => setVue(null)} />
    </>
  );
}
