import { NON_INDEXEE } from '@/lib/seo';
import { Evenement } from '@/components/Evenement';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { reprise } from '@presta/schemas';
import type { PrestationAvecOptions } from '@presta/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';
import { actionDe, dureeAffichee, prixAffiche } from '@/lib/outils';
import { Demande } from './Demande';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ prestation?: string; date?: string; depuis?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const o = await outilsServeur();
  return { title: o.t('Votre demande'), robots: NON_INDEXEE };
}

export default async function Reserver({ params, searchParams }: Props) {
  const { id } = await params;
  const recu = await searchParams;
  // « Réserver à nouveau » (P1-4) : une réservation passée du client préremplit la demande.
  const depuis = recu.depuis && /^[0-9a-f-]{36}$/.test(recu.depuis) ? recu.depuis : undefined;
  // Un jour choisi sur la fiche (« Prochaines dates ») arrive déjà sélectionné.
  const date = recu.date && /^\d{4}-\d{2}-\d{2}$/.test(recu.date) ? recu.date : undefined;
  const suite = new URLSearchParams({ ...(recu.prestation ? { prestation: recu.prestation } : {}), ...(date ? { date } : {}), ...(depuis ? { depuis } : {}) }).toString();
  const moi = await moiServeur();
  if (!moi) redirect(`/connexion?retour=${encodeURIComponent(`/prestataires/${id}/reserver${suite ? `?${suite}` : ''}`)}`);

  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const [{ data: fiche, error: eFiche }, { data, error }, { data: ancienne }] = await Promise.all([
    supabase.from('prestataires').select('id, nom_entreprise').eq('id', id).maybeSingle(),
    supabase.from('prestations').select('*, prestation_options(*)').eq('prestataire_id', id).eq('actif', true).order('created_at'),
    // Lue sous les règles d'accès : le client ne retrouve que ses propres réservations.
    depuis
      ? supabase
          .from('reservations')
          .select('prestation_id, prestation_titre, reponses, options_choisies, quantite, date_evenement, client_id')
          .eq('id', depuis)
          .eq('prestataire_id', id)
          .eq('client_id', moi.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const prestation = recu.prestation ?? ancienne?.prestation_id ?? undefined;
  if ([eFiche, error].some((e) => e && e.code !== '22P02')) throw new Error('Demande impossible à préparer');
  if (!fiche) notFound();
  const prestations = (data ?? []) as unknown as PrestationAvecOptions[];
  // Fiche sans prestation : demande libre (créneau, lieu, nombre de personnes, message), comme
  // dans l'application — elle ouvre la conversation. Avant, la page s'arrêtait là, et son bouton
  // « Écrire » ramenait sur la fiche.
  const libre: PrestationAvecOptions | null = prestations.length
    ? null
    : ({
        id: '',
        prestataire_id: id,
        titre: t('Votre demande'),
        description: null,
        mecanique: 'demande',
        forme: 'journee',
        accepte_urgence: false,
        accepte_recurrence: false,
        regle_prix: 'devis',
        prix_fcfa: null,
        prix_max_fcfa: null,
        unite: null,
        duree_minutes: null,
        champs: [
          { cle: 'lieu', libelle: 'Lieu', type: 'lieu', requis: false },
          { cle: 'nb_personnes', libelle: 'Nombre de personnes', type: 'nombre', requis: false },
        ],
        actif: true,
        ordre: 0,
        created_at: '',
        updated_at: '',
        prestation_options: [],
      } as unknown as PrestationAvecOptions);
  const choisie = libre ?? prestations.find((p) => p.id === prestation) ?? (prestations.length === 1 ? prestations[0] : null);
  const actuelle = choisie ? { ...choisie, prestation_options: choisie.prestation_options.filter((x) => x.actif) } : null;
  const prefill = ancienne && actuelle ? reprise(ancienne, choisie!) : null;
  // L'ancienne prestation n'est plus proposée : on le dit, et le client en choisit une autre.
  const plusProposee = Boolean(ancienne?.prestation_id) && !prestations.some((p) => p.id === ancienne!.prestation_id);

  return (
    <div className="page">
      {choisie ? <Evenement nom="reservation_commencee" /> : null}
      <Link className="lien petit" href={`/prestataires/${id}`}>
        ← {fiche.nom_entreprise}
      </Link>
      {ancienne ? (
        <p className="carte" role="status">
          {plusProposee
            ? t('« {prestation} » n’est plus proposée par ce prestataire : choisissez une autre prestation.', { prestation: o.catalogue(ancienne.prestation_titre ?? '') })
            : t('Reprise de votre réservation du {date}. Le tarif et les disponibilités sont ceux d’aujourd’hui : choisissez une nouvelle date.', { date: o.dateCourte(ancienne.date_evenement) })}
        </p>
      ) : null}
      {actuelle ? (
        <Demande prestataireId={id} prestation={actuelle} clientId={moi.id} date={date} reprise={prefill ?? undefined} />
      ) : (
        <section className="pile">
          <h1>{t('Quelle prestation ?')}</h1>
          <p className="secondaire">{t('Chacune a son prix et sa façon de réserver.')}</p>
          {prestations.map((p) => (
            <Link key={p.id} className="carte" href={`/prestataires/${id}/reserver?prestation=${p.id}${date ? `&date=${date}` : ''}`}>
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
