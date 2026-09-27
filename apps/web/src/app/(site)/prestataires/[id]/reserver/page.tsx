import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { PrestationAvecOptions } from '@presta/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';
import { actionDe, dureeAffichee, prixAffiche } from '@/lib/outils';
import { Demande } from './Demande';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ prestation?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const o = await outilsServeur();
  return { title: o.t('Votre demande') };
}

export default async function Reserver({ params, searchParams }: Props) {
  const { id } = await params;
  const { prestation } = await searchParams;
  const moi = await moiServeur();
  if (!moi) redirect(`/connexion?retour=${encodeURIComponent(`/prestataires/${id}/reserver${prestation ? `?prestation=${prestation}` : ''}`)}`);

  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const [{ data: fiche }, { data }] = await Promise.all([
    supabase.from('prestataires').select('id, nom_entreprise').eq('id', id).maybeSingle(),
    supabase.from('prestations').select('*, prestation_options(*)').eq('prestataire_id', id).eq('actif', true).order('created_at'),
  ]);
  if (!fiche) notFound();
  const prestations = (data ?? []) as unknown as PrestationAvecOptions[];
  const choisie = prestations.find((p) => p.id === prestation) ?? (prestations.length === 1 ? prestations[0] : null);

  return (
    <div className="page">
      <Link className="lien petit" href={`/prestataires/${id}`}>
        ← {fiche.nom_entreprise}
      </Link>
      {choisie ? (
        <Demande prestataireId={id} prestation={{ ...choisie, prestation_options: choisie.prestation_options.filter((x) => x.actif) }} clientId={moi.id} />
      ) : prestations.length === 0 ? (
        <div className="vide">
          <h2>{t('Aucune prestation pour l’instant')}</h2>
          <p>{t('Posez vos questions avant de réserver : disponibilités, tarif, lieu.')}</p>
          <Link className="bouton vide" href={`/prestataires/${id}`}>
            {t('Écrire')}
          </Link>
        </div>
      ) : (
        <section className="pile">
          <h1>{t('Quelle prestation ?')}</h1>
          <p className="secondaire">{t('Chacune a son prix et sa façon de réserver.')}</p>
          {prestations.map((p) => (
            <Link key={p.id} className="carte" href={`/prestataires/${id}/reserver?prestation=${p.id}`}>
              <div className="ligne entre">
                <h3>{o.catalogue(p.titre)}</h3>
                <span className="laiton chiffres">{prixAffiche(o, p)}</span>
              </div>
              <span className="tertiaire">{[dureeAffichee(o, p.duree_minutes), actionDe(o, p.mecanique)].filter(Boolean).join(' · ')}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
