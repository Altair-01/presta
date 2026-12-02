import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { JourCalendrier, PrestationAvecOptions } from '@presta/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import { actionDe, actionPrincipale, dureeAffichee, libelleForme, prixAffiche } from '@/lib/outils';
import { ActionsFiche, BarreActionFiche } from './ActionsFiche';
import { Signaler } from '@/components/Signaler';
import { Galerie } from '@/components/Visionneuse';
import { ProchainesDates } from '@/components/ProchainesDates';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';
import { famillesParMetier } from '@/components/PictoFamille';
import { FilAriane } from '@/components/FilAriane';
import { JsonLd } from '@/components/JsonLd';
import { Evenement } from '@/components/Evenement';
import { filAriane, lien, metadonnees, resume, type Etape } from '@/lib/seo';
import { donneesSeo } from '@/lib/seo-serveur';
import { ADRESSE_SITE } from '@/lib/indexation';
import type { Outils } from '@/lib/outils';
import { CocheVerifie } from '@/components/CocheVerifie';

type Params = { params: Promise<{ id: string }> };

type AvisPublic = { id: string; note: number; commentaire: string | null; created_at: string; prenom: string; initiales: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * L'adresse d'une fiche (08/10/2026) : son slug (/prestataires/salon-jeri-dakar).
 * Un identifiant (anciens liens, applications, e-mails) ou un ancien slug mène
 * à la fiche par une redirection permanente ; `null` si rien ne correspond.
 */
async function resoudre(adresse: string): Promise<{ id: string; slug: string } | null> {
  const supabase = await supabaseServeur();
  if (UUID.test(adresse)) {
    const { data } = await supabase.from('prestataires').select('id, slug').eq('id', adresse).maybeSingle();
    return data;
  }
  const { data } = await supabase.from('prestataires').select('id, slug').eq('slug', adresse).maybeSingle();
  if (data) return data;
  const { data: ancien } = await supabase.from('slugs_prestataires').select('prestataire_id').eq('slug', adresse).maybeSingle();
  if (!ancien) return null;
  const { data: actuel } = await supabase.from('prestataires').select('id, slug').eq('id', ancien.prestataire_id).maybeSingle();
  return actuel;
}

async function charger(id: string) {
  const supabase = await supabaseServeur();
  // Les deux prochaines semaines, aujourd'hui compris (heure de Dakar : UTC).
  const aujourdhui = new Date();
  const dernier = new Date(aujourdhui.getTime() + 13 * 86_400_000);
  const [fiche, notes, prestations, avis, calendrier] = await Promise.all([
    supabase.from('prestataires').select('*, categories(label)').eq('id', id).maybeSingle(),
    supabase.from('prestataires_notes').select('*').eq('prestataire_id', id).maybeSingle(),
    supabase.from('prestations').select('*, prestation_options(*)').eq('prestataire_id', id).eq('actif', true).order('created_at'),
    supabase
      .from('avis_publics')
      .select('id, note, commentaire, created_at, prenom, initiales')
      .eq('prestataire_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.rpc('calendrier_prestataire', { presta: id, du: aujourdhui.toISOString().slice(0, 10), au: dernier.toISOString().slice(0, 10) }),
  ]);
  // Identifiant mal formé (22P02) : la fiche n'existe pas. Autre erreur : une panne, pas une fiche vide.
  if ([fiche, notes, prestations, avis, calendrier].some((r) => r.error && r.error.code !== '22P02')) {
    throw new Error('Fiche impossible à charger');
  }
  return {
    fiche: fiche.data,
    notes: notes.data,
    prestations: (prestations.data ?? []) as unknown as PrestationAvecOptions[],
    avis: (avis.data ?? []) as AvisPublic[],
    jours: ((calendrier.data ?? []) as JourCalendrier[]).filter((j) => j.etat !== 'passe'),
  };
}

/** Où se trouve le prestataire, en mots : « Sacré-Cœur, Dakar ». */
const lieuDe = (f: { quartier: string | null; ville: string | null }) => [f.quartier, f.ville].filter(Boolean).join(', ');

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id: adresse } = await params;
  const [o, cible] = await Promise.all([outilsServeur(), resoudre(adresse)]);
  if (!cible || cible.slug !== adresse) return { title: o.t('Fiche introuvable') };
  const [{ fiche }, d] = await Promise.all([charger(cible.id), donneesSeo()]);
  if (!fiche) return { title: o.t('Fiche introuvable') };
  // Un métier hors catalogue (« Autre métier ») s'affiche tel que le prestataire l'a nommé.
  const metier = fiche.metier_libre || o.catalogue(fiche.categories?.label);
  const ou = fiche.ville || d.region(fiche.region ?? '')?.nom || o.t('Sénégal');
  const publique = d.fiches.some((f) => f.slug === fiche.slug);
  return metadonnees({
    langue: o.langue,
    fr: `/prestataires/${fiche.slug}`,
    titre: o.t('{nom} · {metier} à {lieu}', { nom: fiche.nom_entreprise, metier, lieu: ou }),
    description: fiche.description
      ? `${metier} · ${lieuDe(fiche) || ou}. ${fiche.description}`
      : o.t('{nom}, {metier} à {lieu} : prestations, tarifs indicatifs, disponibilités et avis. Profil vérifié par l’équipe.', {
          nom: fiche.nom_entreprise,
          metier: metier.toLowerCase(),
          lieu: ou,
        }),
    // Une fiche non publiée (vue par son titulaire) n'est jamais proposée aux moteurs.
    indexable: publique,
    type: 'profile',
  });
}

export default async function Fiche({ params }: Params) {
  const { id: adresse } = await params;
  const o = await outilsServeur();
  const { t } = o;
  const cible = await resoudre(adresse);
  if (!cible) notFound();
  if (cible.slug !== adresse) permanentRedirect(lien(o.langue, `/prestataires/${cible.slug}`));
  const id = cible.id;
  const [{ fiche, notes, prestations, avis, jours }, d] = await Promise.all([charger(id), donneesSeo()]);
  if (!fiche) notFound();
  const metier = d.services.find((x) => x.id === fiche.category_id) ?? null;
  const region = d.region(fiche.region ?? '');
  const similaires = metier ? await voisins(id, metier.id, metier.parent_id) : [];
  const familleDe = famillesParMetier(d.services);
  const etapes: Etape[] = [
    { nom: t('Accueil'), chemin: lien(o.langue, '/') },
    ...(metier ? [{ nom: o.catalogue(metier.label), chemin: lien(o.langue, `/services/${d.slug(metier, o.langue)}`) }] : []),
    ...(metier && region ? [{ nom: region.nom, chemin: lien(o.langue, `/${region.code}/${d.slug(metier, o.langue)}`) }] : []),
    { nom: fiche.nom_entreprise },
  ];

  const lieu = lieuDe(fiche);
  const nbAvis = Number(notes?.nb_avis ?? 0);
  // Les photos entières, dans l'ordre choisi par le prestataire : rien n'est rogné.
  const photos: string[] = fiche.photos?.length ? fiche.photos : fiche.cover_image_url ? [fiche.cover_image_url] : [];

  return (
    <div className="page">
      <JsonLd donnees={[entreprise(o, fiche, notes, avis, photos, region?.nom ?? null), filAriane(etapes)]} />
      <FilAriane etapes={etapes} libelle={t('Fil d’Ariane')} />
      <Evenement nom="fiche_vue" proprietes={{ metier: metier?.slug ?? null, region: fiche.region ?? null }} />
      <Galerie photos={photos} nom={fiche.nom_entreprise} />
      <div className="deux-colonnes">
        <div className="pile large">
          <div className="pile">
            <h1>{fiche.nom_entreprise}</h1>
            <p className="secondaire">{[fiche.metier_libre || o.catalogue(fiche.categories?.label), lieu].filter(Boolean).join(' · ')}</p>
            <div className="ligne">
              {fiche.verifie ? <span className="verifie arrive"><CocheVerifie />{t('Profil vérifié par l’équipe')}</span> : null}
              <span className="secondaire chiffres">
                {nbAvis > 0
                  ? `★ ${Number(notes?.note_moyenne).toLocaleString(o.locale, { minimumFractionDigits: 1 })} ${t('· {n} avis', { n: nbAvis })}`
                  : t('Nouveau sur Presta Konnect')}
              </span>
            </div>
          </div>

          <ProchainesDates
            jours={jours}
            o={o}
            lien={(jour) => `/prestataires/${id}/reserver?${prestations.length === 1 ? `prestation=${prestations[0].id}&` : ''}date=${jour}`}
          />

          {prestations.length ? (
            <section className="pile">
              <h2>{t('Prestations')}</h2>
              {prestations.map((p) => (
                <Link key={p.id} href={`/prestataires/${id}/reserver?prestation=${p.id}`} className="carte" style={{ textDecoration: 'none' }}>
                  <div className="ligne entre">
                    <h3>{o.catalogue(p.titre)}</h3>
                    <span className="laiton chiffres">{prixAffiche(o, p)}</span>
                  </div>
                  {p.description ? <p className="secondaire">{p.description}</p> : null}
                  <p className="tertiaire">
                    {[
                      dureeAffichee(o, p.duree_minutes),
                      libelleForme(o, p.forme),
                      p.prestation_options.length
                        ? p.prestation_options.length > 1
                          ? t('{n} options', { n: p.prestation_options.length })
                          : t('{n} option', { n: p.prestation_options.length })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <span className="lien petit">{actionDe(o, p.mecanique)} →</span>
                </Link>
              ))}
            </section>
          ) : null}

          {fiche.description ? (
            <section className="pile">
              <h2>{t('Présentation')}</h2>
              <p className="secondaire" style={{ whiteSpace: 'pre-line' }}>
                {fiche.description}
              </p>
            </section>
          ) : null}

          {fiche.zones_intervention?.length ? (
            <section className="pile">
              <h2>{t('Zone d’intervention')}</h2>
              <div className="puces">
                {fiche.zones_intervention.map((z: string) => (
                  <span key={z} className="puce">
                    {z}
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          <section className="pile">
            <h2>{t('Avis')}</h2>
            {avis.length === 0 ? (
              // « Nouveau sur Presta Konnect » est déjà dit sous le nom : ici, le fait précis.
              <p className="secondaire">{t('Aucun avis')}</p>
            ) : (
              <>
                <div className="avis-resume">
                  <div className="avis-moyenne">
                    <strong className="chiffres">{Number(notes?.note_moyenne ?? 0).toLocaleString(o.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
                    <Etoiles note={Math.round(Number(notes?.note_moyenne ?? 0))} libelle={t('{note} sur 5', { note: Number(notes?.note_moyenne ?? 0).toLocaleString(o.locale, { maximumFractionDigits: 1 }) })} />
                    <span className="tertiaire petit">{nbAvis > 1 ? t('{n} avis', { n: nbAvis }) : t('1 avis')}</span>
                  </div>
                  {/* La répartition se calcule sur les avis affichés : seulement quand ce sont tous les avis. */}
                  {avis.length >= nbAvis ? (
                    <div className="avis-repartition" aria-hidden="true">
                      {[5, 4, 3, 2, 1].map((n) => {
                        const part = Math.round((avis.filter((x) => x.note === n).length / avis.length) * 100);
                        return (
                          <div key={n} className="avis-barre">
                            <span className="chiffres">{n}</span>
                            <span className="jauge">
                              <span style={{ width: `${part}%` }} />
                            </span>
                            <span className="tertiaire chiffres">{part} %</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
                <ul className="avis-liste">
                  {avis.map((a) => (
                    <li key={a.id} className="avis-item">
                      <span className="avis-avatar" aria-hidden="true">
                        {(a.prenom?.[0] ?? '') + (a.initiales?.[a.initiales.length - 1] ?? '')}
                      </span>
                      <div className="avis-corps">
                        <div className="avis-entete">
                          <div>
                            <strong>
                              {a.prenom} {a.initiales}
                            </strong>
                            <div className="tertiaire petit">{t('{date} · prestation réalisée', { date: o.dateCourte(a.created_at) })}</div>
                          </div>
                          <Etoiles note={a.note} libelle={t('{note} sur 5', { note: a.note })} />
                        </div>
                        {a.commentaire ? <p className="avis-texte">{a.commentaire}</p> : <p className="tertiaire petit">{t('Note sans commentaire')}</p>}
                        <div className="avis-actions">
                          <Signaler cible="avis" id={a.id} libelle={t('Signaler cet avis')} compact />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <aside className="carte fiche-reservation" style={{ position: 'sticky', top: 84 }}>
          {fiche.a_partir_de_fcfa !== null ? (
            <div>
              <span className="tertiaire">{t('Tarif indicatif')}</span>
              <p className="laiton chiffres" style={{ fontSize: 22, fontWeight: 600 }}>
                {t('à partir de {prix}', { prix: o.fcfa(fiche.a_partir_de_fcfa) })}
              </p>
            </div>
          ) : null}
          <ActionsFiche
            prestataireId={id}
            proprietaireId={fiche.profil_id}
            action={actionPrincipale(o, prestations)}
            prestationUnique={prestations.length === 1 ? prestations[0].id : null}
          />
          <div className="signaler-fiche">
            <Signaler cible="prestataire" id={id} libelle={t('Signaler cette fiche')} />
          </div>
        </aside>
        <BarreActionFiche
          prestataireId={id}
          proprietaireId={fiche.profil_id}
          action={actionPrincipale(o, prestations)}
          prestationUnique={prestations.length === 1 ? prestations[0].id : null}
          tarif={fiche.a_partir_de_fcfa !== null ? t('à partir de {prix}', { prix: o.fcfa(fiche.a_partir_de_fcfa) }) : t('Prix à préciser')}
        />
      </div>

      {similaires.length ? (
        <section className="pile" aria-labelledby="similaires">
          <h2 id="similaires">{t('Prestataires similaires')}</h2>
          <div className="grille">
            {similaires.map((p) => (
              <CarteFiche key={p.id} p={p} o={o} famille={familleDe.get(p.metier)} />
            ))}
          </div>
        </section>
      ) : null}
      {metier ? (
        <p className="secondaire">
          <Link className="lien" href={lien(o.langue, `/services/${d.slug(metier, o.langue)}`)}>
            {t('{service} : tout le Sénégal', { service: o.catalogue(metier.label) })}
          </Link>
          {region ? (
            <>
              {' · '}
              <Link className="lien" href={lien(o.langue, `/${region.code}`)}>
                {t('Prestataires vérifiés dans la région de {region}', { region: region.nom })}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** Jusqu'à quatre fiches du même métier (sinon de la même famille), la fiche elle-même exclue. */
async function voisins(id: string, metier: string, famille: string | null): Promise<FicheListee[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('rechercher_prestataires', { categorie: metier, limite: 5 });
  let liste = ((data ?? []) as FicheListee[]).filter((p) => p.id !== id);
  if (liste.length < 2 && famille) {
    const { data: proches } = await supabase.rpc('rechercher_prestataires', { categorie: famille, limite: 6 });
    liste = [...liste, ...((proches ?? []) as FicheListee[]).filter((p) => p.id !== id && !liste.some((x) => x.id === p.id))];
  }
  return liste.slice(0, 4);
}

type FicheChargee = NonNullable<Awaited<ReturnType<typeof charger>>['fiche']>;
type NotesChargees = Awaited<ReturnType<typeof charger>>['notes'];

/**
 * La fiche en schema.org : ce que la page affiche, et rien d'autre. Pas de
 * téléphone ni d'adresse (ils ne sont pas publics), une note seulement s'il y a
 * des avis, et les avis tels qu'ils sont affichés (prénom et initiales).
 */
function entreprise(o: Outils, fiche: FicheChargee, notes: NotesChargees, avis: AvisPublic[], photos: string[], region: string | null) {
  const url = `${ADRESSE_SITE}${lien(o.langue, `/prestataires/${fiche.slug}`)}`;
  const nbAvis = Number(notes?.nb_avis ?? 0);
  return {
    '@type': 'LocalBusiness',
    '@id': `${url}#prestataire`,
    name: fiche.nom_entreprise,
    url,
    ...(fiche.description ? { description: resume(fiche.description, 500) } : {}),
    ...(photos.length ? { image: photos.slice(0, 5) } : {}),
    ...(fiche.metier_libre || fiche.categories?.label
      ? { knowsAbout: fiche.metier_libre || o.catalogue(fiche.categories?.label) }
      : {}),
    address: {
      '@type': 'PostalAddress',
      ...(fiche.ville ? { addressLocality: fiche.ville } : {}),
      ...(region ? { addressRegion: region } : {}),
      addressCountry: 'SN',
    },
    ...(fiche.zones_intervention?.length
      ? { areaServed: fiche.zones_intervention.map((z: string) => ({ '@type': 'Place', name: z })) }
      : region
        ? { areaServed: { '@type': 'AdministrativeArea', name: region } }
        : {}),
    ...(fiche.a_partir_de_fcfa !== null ? { priceRange: o.t('à partir de {prix}', { prix: o.fcfa(fiche.a_partir_de_fcfa) }) } : {}),
    ...(nbAvis > 0 && notes?.note_moyenne !== null
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(Number(notes?.note_moyenne).toFixed(1)),
            reviewCount: nbAvis,
            bestRating: 5,
            worstRating: 1,
          },
          review: avis.map((a) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: `${a.prenom} ${a.initiales}`.trim() },
            datePublished: a.created_at.slice(0, 10),
            reviewRating: { '@type': 'Rating', ratingValue: a.note, bestRating: 5, worstRating: 1 },
            ...(a.commentaire ? { reviewBody: a.commentaire } : {}),
          })),
        }
      : {}),
  };
}

/** Cinq étoiles, pleines selon la note ; la note se lit aussi en mots (lecteurs d'écran). */
function Etoiles({ note, libelle }: { note: number; libelle: string }) {
  return (
    <span className="etoiles" role="img" aria-label={libelle}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= note ? 'etoile-pleine' : 'etoile-vide'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}
