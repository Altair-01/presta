'use client';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { Connecte } from '@/components/Connecte';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import { useOutils } from '@/components/Langue';
import { usePreparationActivite } from '@/lib/client/usePreparationActivite';

type EtatEtape = 'fait' | 'a_faire' | 'conseille' | 'en_cours' | 'a_clarifier' | 'inconnu' | 'bloque';
function Preparation({ moi }: { moi: User }) {
  const { t } = useOutils();
  const d = usePreparationActivite(moi.id);
  if (d.fiche === undefined) return d.echec ? <div className="page etroite"><ErreurChargement onReessayer={d.recharger} /></div> : <Chargement />;
  const inconnu = d.echec ? t('Lecture impossible') : t('Chargement…');
  const verificationAClarifier = !!d.fiche && !d.fiche.verifie && d.dossier === 'validee';
  const etapes: { titre: string; href: string; etat: EtatEtape; detail: string }[] = [
    { titre: t('Ma fiche'), href: '/espace/fiche', etat: d.fiche ? 'fait' : 'a_faire', detail: d.fiche ? t('Créée') : t('À créer') },
    { titre: t('Mes prestations'), href: '/espace/prestations', etat: !d.fiche ? 'bloque' : d.prestations === undefined ? 'inconnu' : d.prestations > 0 ? 'fait' : 'a_faire',
      detail: !d.fiche ? t('Créez d’abord votre fiche') : d.prestations === undefined ? inconnu : d.prestations === 0 ? t('Aucune active') : d.prestations === 1 ? t('1 active') : t('{n} actives', { n: d.prestations }) },
    { titre: t('Mes disponibilités'), href: '/espace/disponibilites', etat: !d.fiche ? 'bloque' : d.horaires === undefined ? 'inconnu' : d.horaires ? 'fait' : 'a_faire',
      detail: !d.fiche ? t('Créez d’abord votre fiche') : d.horaires === undefined ? inconnu : d.horaires ? t('Horaires publiés') : t('Publiez vos jours et heures d’ouverture : sans eux, vos jours s’affichent « À confirmer » aux clients.') },
    { titre: t('Vérification'), href: '/espace/verification', etat: !d.fiche ? 'bloque' : d.fiche.verifie ? 'fait' : d.dossier === undefined ? 'inconnu' : verificationAClarifier ? 'a_clarifier' : d.dossier === 'soumise' ? 'en_cours' : 'a_faire',
      detail: !d.fiche ? t('Créez d’abord votre fiche') : d.fiche.verifie ? t('Vérifiée') : d.dossier === undefined ? inconnu : verificationAClarifier ? t('Votre fiche n’est plus vérifiée, mais votre ancien dossier reste validé. Contactez l’équipe pour connaître la suite.') : d.dossier === 'soumise' ? t('En cours d’examen') : d.dossier === 'refusee' ? t('À corriger') : t('À compléter') },
  ];
  let suite: typeof etapes[number] | undefined;
  for (const e of etapes) { if (e.etat === 'inconnu') break; if (e.etat === 'a_faire') { suite = e; break; } }
  if (!suite && !etapes.some((e) => e.etat === 'inconnu' || e.etat === 'a_faire')) suite = etapes.find((e) => e.etat === 'conseille');
  const libelles: Record<EtatEtape, string> = { fait: t('Fait'), a_faire: t('À faire'), conseille: t('Conseillé'), en_cours: t('En cours d’examen'), a_clarifier: t('Vérification à clarifier'), inconnu, bloque: t('Plus tard') };
  const faits = etapes.filter((e) => e.etat === 'fait').length;
  return <div className="page etroite">
    <div className="pile"><h1>{t('Espace prestataire')}</h1><p className="secondaire">{t('Préparez votre activité, une étape à la fois.')}</p></div>
    {d.echec ? <div className="carte" role="alert"><p>{t('Certaines informations n’ont pas pu être actualisées.')}</p><button className="bouton vide" onClick={d.recharger}>{t('Réessayer')}</button></div> : null}
    <section className="carte pile" aria-label={t('Préparation de votre activité')}>
      <strong>{faits === 4 ? t('Votre activité est en place') : t('{n} sur {total} étapes terminées', { n: faits, total: 4 })}</strong>
      <progress max={4} value={faits} aria-label={t('Préparation de votre activité')} />
      {!d.fiche?.verifie ? <p>{t('Fiche non visible des clients pour l’instant')}<br /><span className="secondaire">{t('Les clients voient votre fiche une fois vérifiée par l’équipe.')}</span></p> : null}
      {suite ? <Link className="bouton plein" href={suite.href}>{t('Continuer : {etape}', { etape: suite.titre })} →</Link> : null}
    </section>
    <ol className="preparation-etapes">
      {etapes.map((e, i) => <li key={e.href} className={`carte preparation-etape ${e.etat}`}>
        <span className="preparation-numero" aria-hidden="true">{e.etat === 'fait' ? '✓' : i + 1}</span>
        <div className="pile"><span className="secondaire petit">{libelles[e.etat]}</span><h2>{e.etat === 'bloque' ? e.titre : <Link href={e.href}>{e.titre} →</Link>}</h2><p className="secondaire">{e.detail}</p></div>
      </li>)}
    </ol>
    <Link className="bouton vide" href="/compte">{t('Mon profil personnel')}</Link>
  </div>;
}
export default function Page() { return <Connecte>{(moi) => <Preparation key={moi.id} moi={moi} />}</Connecte>; }
