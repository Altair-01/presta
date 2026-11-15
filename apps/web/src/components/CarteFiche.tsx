import Link from 'next/link';
import type { Outils } from '@/lib/outils';
import { lien } from '@/lib/seo';
import { Couverture } from './Couverture';
import { PictoFamille } from './PictoFamille';
import { CocheVerifie } from '@/components/CocheVerifie';

export type FicheListee = {
  id: string;
  /** Adresse de la fiche (08/10/2026) ; à défaut, l'identifiant, qui y redirige. */
  slug?: string | null;
  nom_entreprise: string;
  quartier: string | null;
  ville: string | null;
  a_partir_de_fcfa: number | null;
  metier: string;
  note_moyenne: number | null;
  nb_avis: number;
  photo: string | null;
  etat_jour?: string | null;
  /** Horaires publiés ce jour-là (27/10/2026) : sans eux, « libre » se lit « à confirmer ». */
  horaires_publies?: boolean | null;
};

/**
 * Un prestataire dans une liste (lot 3, 05/11/2026), le même gabarit partout : couverture
 * (ou icône de sa famille), badge, nom et note au même endroit, métier et lieu, puis le prix.
 * La carte entière est un seul lien ; son nom accessible reprend ce qui est écrit, nom en tête.
 * Aucune disponibilité n'y est annoncée, sauf l'état du jour qu'une recherche datée a demandé.
 */
export function CarteFiche({ p, o, famille }: { p: FicheListee; o: Outils; famille?: string | null }) {
  const { t } = o;
  const lieu = [p.quartier, p.ville].filter(Boolean).join(', ');
  const metier = o.catalogue(p.metier);
  const note =
    p.note_moyenne !== null && p.nb_avis > 0
      ? Number(p.note_moyenne).toLocaleString(o.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : null;
  const prix = p.a_partir_de_fcfa !== null ? t('dès {prix}', { prix: o.fcfa(p.a_partir_de_fcfa) }) : t('Sur devis');
  const etat =
    p.etat_jour === 'libre'
      ? p.horaires_publies === false
        ? { classe: 'secondaire', texte: t('Date à confirmer') }
        : { classe: 'succes', texte: t('Disponible ce jour') }
      : p.etat_jour === 'pris'
        ? { classe: 'tertiaire', texte: t('Complet') }
        : p.etat_jour === 'ferme'
          ? { classe: 'tertiaire', texte: t('Fermé ce jour') }
          : null;
  const nom = [
    p.nom_entreprise,
    note
      ? p.nb_avis > 1
        ? t('{note} sur 5 ({n} avis)', { note, n: p.nb_avis })
        : t('{note} sur 5 (1 avis)', { note })
      : t('Nouveau'),
    [metier, lieu].filter(Boolean).join(', '),
    prix,
    etat?.texte,
    t('Vérifié'),
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <Link href={lien(o.langue, `/prestataires/${p.slug ?? p.id}`)} className="fiche-carte" aria-label={nom}>
      {/* La photo entière, sur un fond flou tiré d'elle-même : rien n'est rogné. */}
      <Couverture photo={p.photo} repli={<PictoFamille famille={famille} />}>
        <span className="verifie"><CocheVerifie />{t('Vérifié')}</span>
      </Couverture>
      <div className="corps">
        <div className="tete">
          <h3 className="nom">{p.nom_entreprise}</h3>
          <span className="note chiffres">{note ? `★ ${note} (${p.nb_avis})` : t('Nouveau')}</span>
        </div>
        <span className="metier">{[metier, lieu].filter(Boolean).join(' · ')}</span>
        <div className="pied">
          <span className="prix chiffres">{prix}</span>
          {etat ? <span className={`etat ${etat.classe}`}>{etat.texte}</span> : null}
        </div>
      </div>
    </Link>
  );
}
