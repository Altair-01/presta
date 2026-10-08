'use client';
import { useId, useMemo, useRef, useState } from 'react';
import { useT } from './Langue';
import { cn } from '@/lib/utils';

export type Suggestion = { libelle: string; famille?: string };

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Champ « Quoi » de la recherche, avec des suggestions de métiers et de
 * familles pendant la frappe (motif « combobox » de l'ARIA : flèches, Entrée,
 * Échap ; la liste est annoncée aux lecteurs d'écran). Choisir une suggestion
 * lance la recherche. Les métiers viennent de la base, jamais d'une liste figée.
 */
export function ChampSuggestions({
  name,
  defaultValue,
  placeholder,
  suggestions,
}: {
  name: string;
  defaultValue?: string;
  placeholder: string;
  suggestions: Suggestion[];
}) {
  const t = useT();
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const [valeur, setValeur] = useState(defaultValue ?? '');
  const [ouvert, setOuvert] = useState(false);
  const [active, setActive] = useState(-1);

  const liste = useMemo(() => {
    const terme = sansAccent(valeur.trim());
    if (terme.length < 2) return [];
    return suggestions.filter((s) => sansAccent(s.libelle).includes(terme)).slice(0, 6);
  }, [valeur, suggestions]);
  const visible = ouvert && liste.length > 0;

  function choisir(s: Suggestion) {
    setValeur(s.libelle);
    setOuvert(false);
    setActive(-1);
    const formulaire = champ.current?.form;
    // La valeur est posée avant l'envoi : le formulaire part avec la suggestion.
    if (champ.current) champ.current.value = s.libelle;
    formulaire?.requestSubmit();
  }

  return (
    <>
      <input
        ref={champ}
        name={name}
        value={valeur}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={`${id}-liste`}
        aria-activedescendant={visible && active >= 0 ? `${id}-${active}` : undefined}
        onChange={(e) => {
          setValeur(e.target.value);
          setOuvert(true);
          setActive(-1);
        }}
        onFocus={() => setOuvert(true)}
        onBlur={() => setOuvert(false)}
        onKeyDown={(e) => {
          if (!visible) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => (i + 1) % liste.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => (i <= 0 ? liste.length - 1 : i - 1));
          } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault();
            choisir(liste[active]);
          } else if (e.key === 'Escape') {
            setOuvert(false);
          }
        }}
      />
      <div
        id={`${id}-liste`}
        role="listbox"
        aria-label={t('Suggestions')}
        hidden={!visible}
        className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 m-0 rounded-xl border border-border bg-card p-1.5 shadow-[0_14px_40px_rgba(13,40,30,0.12)]"
      >
        {liste.map((s, i) => (
          <div
            key={`${s.libelle}-${i}`}
            id={`${id}-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === active}
            // mousedown plutôt que click : le champ ne perd pas le focus avant le choix.
            onMouseDown={(e) => {
              e.preventDefault();
              choisir(s);
            }}
            onMouseEnter={() => setActive(i)}
            className={cn(
              'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[15px] text-foreground',
              i === active && 'bg-muted',
            )}
          >
            <span className="truncate">{s.libelle}</span>
            {s.famille ? <span className="shrink-0 text-[13px] text-muted-foreground">{s.famille}</span> : null}
          </div>
        ))}
      </div>
    </>
  );
}
