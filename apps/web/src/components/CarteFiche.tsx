import Link from 'next/link';
import type { Outils } from '@/lib/outils';

export type FicheListee = {
  id: string;
  nom_entreprise: string;
  quartier: string | null;
  ville: string | null;
  a_partir_de_fcfa: number | null;
  metier: string;
  note_moyenne: number | null;
  nb_avis: number;
  photo: string | null;
  etat_jour?: string | null;
};

/** Un prestataire dans une liste : couverture, métier, lieu, note et tarif. */
export function CarteFiche({ p, o }: { p: FicheListee; o: Outils }) {
  const lieu = [p.quartier, p.ville].filter(Boolean).join(', ');
  const note =
    p.note_moyenne !== null && p.nb_avis > 0
      ? Number(p.note_moyenne).toLocaleString(o.locale, { minimumFractionDigits: 1 })
      : null;
  return (
    <Link href={`/prestataires/${p.id}`} className="fiche-carte">
      {/* La photo entière, sur un fond flou tiré d'elle-même : rien n'est rogné. */}
      <div className="couverture" style={p.photo ? ({ '--photo': `url(${p.photo})` } as React.CSSProperties) : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photo ? <img src={p.photo} alt="" loading="lazy" /> : null}
        <span className="verifie">✓ {o.t('Vérifié')}</span>
      </div>
      <div className="corps">
        <div className="ligne entre">
          <h3 className="coupe">{p.nom_entreprise}</h3>
          <span className="petit secondaire chiffres">{note ? `★ ${note} (${p.nb_avis})` : o.t('Nouveau')}</span>
        </div>
        <span className="petit secondaire coupe">{[o.catalogue(p.metier), lieu].filter(Boolean).join(' · ')}</span>
        {p.a_partir_de_fcfa !== null ? (
          <span className="laiton chiffres">{o.t('dès {prix}', { prix: o.fcfa(p.a_partir_de_fcfa) })}</span>
        ) : null}
        {p.etat_jour === 'libre' ? <span className="succes">{o.t('Disponible ce jour')}</span> : null}
        {p.etat_jour === 'pris' ? <span className="tertiaire">{o.t('Complet')}</span> : null}
        {p.etat_jour === 'ferme' ? <span className="tertiaire">{o.t('Fermé ce jour')}</span> : null}
      </div>
    </Link>
  );
}
