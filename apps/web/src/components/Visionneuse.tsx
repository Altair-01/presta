'use client';
import { useEffect, useRef, useState } from 'react';
import { useOutils } from './Langue';
import { cn } from '@/lib/utils';
import { useVignette } from './Couverture';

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
 * Galerie d'une fiche (08/10/2026) : la couverture en grand, les suivantes en
 * vignettes autour ; « +N » sur la dernière quand il y en a plus. Chaque photo
 * reste entière (posée sur un fond flouté tiré d'elle-même : rien n'est rogné)
 * et s'ouvre dans la visionneuse au toucher.
 */
export function Galerie({ photos, nom }: { photos: string[]; nom?: string }) {
  const { t } = useOutils();
  const [vue, setVue] = useState<number | null>(null);
  if (!photos.length) return null;
  const autres = photos.slice(1, 5);
  const reste = photos.length - 1 - autres.length;
  const tuile = (url: string, i: number, grande: boolean, plus = 0) => (
    <button
      key={url}
      type="button"
      onClick={() => setVue(i)}
      aria-label={
        plus
          ? t('Photo {n} sur {total}, et {plus} autres : voir en grand', { n: i + 1, total: photos.length, plus })
          : t('Photo {n} sur {total}, voir en grand', { n: i + 1, total: photos.length })
      }
      className={cn(
        'group relative cursor-zoom-in overflow-hidden rounded-lg border-0 bg-muted p-0 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        grande ? 'col-span-2 row-span-2 max-sm:col-span-4 max-sm:aspect-[4/3]' : 'max-sm:hidden',
      )}
    >
      <ImageTuile url={url} grande={grande} lazy={i > 2} alt={nom ? t('{nom}, photo {n}', { nom, n: i + 1 }) : ''} />
      {plus ? (
        <span className="absolute inset-0 grid place-items-center bg-[rgba(13,17,51,0.45)] text-lg font-semibold text-white">+{plus}</span>
      ) : null}
    </button>
  );
  return (
    <>
      <div
        className={cn(
          'grid h-[clamp(220px,34vw,400px)] grid-cols-4 grid-rows-2 gap-2.5 max-sm:h-auto',
          autres.length === 0 && 'grid-rows-1 [&>*]:col-span-4 [&>*]:row-span-1',
        )}
      >
        {tuile(photos[0], 0, true)}
        {autres.map((url, k) => tuile(url, k + 1, false, k === autres.length - 1 ? reste : 0))}
      </div>
      {photos.length > 1 ? (
        <button type="button" className="lien-compact justify-self-start sm:hidden" onClick={() => setVue(0)}>
          {t('Voir les {n} photos', { n: photos.length })}
        </button>
      ) : null}
      <Visionneuse photos={photos} index={vue} onFermer={() => setVue(null)} />
    </>
  );
}

/** Image d'une tuile : l'original pour la grande, la vignette (ou l'original à défaut) pour les autres. */
function ImageTuile({ url, grande, lazy, alt }: { url: string; grande: boolean; lazy: boolean; alt: string }) {
  const v = useVignette(grande ? null : url);
  const src = grande ? url : (v.src ?? url);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={grande ? undefined : v.ref}
        src={src}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        fetchPriority={grande ? 'high' : undefined}
        onError={grande ? undefined : v.onError}
        className="relative h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </>
  );
}
