'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { appeler } from '../_lib/rpc';
import { Icone } from './Icone';

type Resultats = {
  utilisateurs?: { id: string; nom: string | null; email: string; role: string }[];
  prestataires?: { id: string; nom: string; ville: string | null }[];
  reservations?: { id: string; date: string; statut: string; prestataire: string }[];
};

/**
 * Recherche dans tout l'espace, limitée par la base aux sections que le rôle
 * autorise. Appels regroupés (300 ms après la dernière frappe).
 */
export function RechercheGlobale() {
  const o = useOutils();
  const { t } = o;
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Resultats | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRes(null);
      return;
    }
    const minuterie = setTimeout(async () => {
      const { data } = await appeler<Resultats>('admin_recherche', { q: q.trim() });
      setRes(data ?? {});
      setOuvert(true);
    }, 300);
    return () => clearTimeout(minuterie);
  }, [q]);

  useEffect(() => {
    const dehors = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, []);

  const vide =
    res && !res.utilisateurs?.length && !res.prestataires?.length && !res.reservations?.length;
  const fermer = () => {
    setOuvert(false);
    setQ('');
  };

  return (
    // Échap ferme les résultats, que le focus soit dans le champ ou dans la liste.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="recherche-globale" ref={zone} onKeyDown={(e) => e.key === 'Escape' && setOuvert(false)}>
      <label htmlFor={`${id}-q`} className="visuellement-cache">
        {t('Rechercher dans l’administration')}
      </label>
      <Icone nom="loupe" taille={18} />
      <input
        id={`${id}-q`}
        type="search"
        className="saisie"
        placeholder={t('Nom, e-mail, entreprise, n° de réservation…')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => res && setOuvert(true)}
        // Seulement quand la zone de résultats existe : une référence vide est invalide.
        aria-controls={ouvert && res ? `${id}-res` : undefined}
        autoComplete="off"
      />
      {ouvert && res ? (
        <div id={`${id}-res`} className="resultats-globaux" role="region" aria-live="polite">
          {vide ? <p className="tertiaire">{t('Aucun résultat.')}</p> : null}
          {res.utilisateurs?.length ? (
            <div>
              <span className="admin-groupe-titre">{t('Utilisateurs')}</span>
              {res.utilisateurs.map((u) => (
                <Link key={u.id} href={`/admin/utilisateurs/${u.id}`} onClick={fermer}>
                  <strong>{u.nom ?? t('Sans nom')}</strong> <span className="tertiaire">{u.email}</span>
                </Link>
              ))}
            </div>
          ) : null}
          {res.prestataires?.length ? (
            <div>
              <span className="admin-groupe-titre">{t('Prestataires')}</span>
              {res.prestataires.map((p) => (
                <Link key={p.id} href={`/admin/prestataires/${p.id}`} onClick={fermer}>
                  <strong>{p.nom}</strong> <span className="tertiaire">{p.ville ?? ''}</span>
                </Link>
              ))}
            </div>
          ) : null}
          {res.reservations?.length ? (
            <div>
              <span className="admin-groupe-titre">{t('Réservations')}</span>
              {res.reservations.map((r) => (
                <Link key={r.id} href={`/admin/reservations/${r.id}`} onClick={fermer}>
                  <strong className="chiffres">#{r.id.slice(0, 8)}</strong>{' '}
                  <span className="tertiaire">
                    {r.prestataire} · {o.dateCourte(r.date)}
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
