import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import { donneesSeo, type DonneesSeo, type Service } from '@/lib/seo-serveur';
import { filAriane, lien, metadonnees, type Etape } from '@/lib/seo';
import { ADRESSE_SITE } from '@/lib/indexation';
import { PRESENTATIONS } from '@/lib/presentations';
import type { Outils } from '@/lib/outils';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';
import { famillesParMetier } from '@/components/PictoFamille';
import { FilAriane } from '@/components/FilAriane';
import { JsonLd } from '@/components/JsonLd';
import { IllustrationVide } from '@/components/IllustrationVide';

/**
 * Pages publiques du référencement (08/10/2026) : services (familles et
 * métiers), régions, service dans une région. Les mêmes composants servent
 * l'adresse française et l'adresse anglaise (/en/…) : la langue vient de
 * l'adresse (lib/seo.ts). Tout ce qui s'affiche vient de la base ; seules les
 * présentations des familles sont un texte écrit (lib/presentations.ts).
 */

type FicheSeo = FicheListee & { slug: string; region: string | null };

async function delaiReponse(): Promise<number> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 });
  return typeof data === 'number' ? data : 48;
}

async function fichesDe(criteres: { categorie?: string; region?: string }): Promise<FicheSeo[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('rechercher_prestataires', { ...criteres, limite: 50 });
  if (error) throw new Error('Prestataires impossibles à charger');
  return (data ?? []) as FicheSeo[];
}

const accueil = (o: Outils): Etape => ({ nom: o.t('Accueil'), chemin: lien(o.langue, '/') });
const services = (o: Outils): Etape => ({ nom: o.t('Services'), chemin: lien(o.langue, '/services') });
const cheminService = (d: DonneesSeo, s: Service, o: Outils) => lien(o.langue, `/services/${d.slug(s, o.langue)}`);
const nomRegion = (o: Outils, nom: string) => o.t('région de {region}', { region: nom });

function listeItems(o: Outils, fiches: FicheSeo[]) {
  return {
    '@type': 'ItemList',
    numberOfItems: fiches.length,
    itemListElement: fiches.map((f, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: f.nom_entreprise,
      url: `${ADRESSE_SITE}${lien(o.langue, `/prestataires/${f.slug}`)}`,
    })),
  };
}

function pageCollection(o: Outils, chemin: string, nom: string, description: string, fiches: FicheSeo[], etapes: Etape[]) {
  return [
    {
      '@type': 'CollectionPage',
      name: nom,
      description,
      url: `${ADRESSE_SITE}${chemin}`,
      inLanguage: o.langue,
      isPartOf: { '@id': `${ADRESSE_SITE}/#site` },
      mainEntity: listeItems(o, fiches),
    },
    filAriane(etapes),
  ];
}

/** Ce que la page dit d'elle-même, en chiffres réels : combien, où, à partir de combien. */
function faits(o: Outils, fiches: FicheSeo[], d: DonneesSeo, avecRegions: boolean): string {
  if (!fiches.length) return '';
  const phrases = [fiches.length > 1 ? o.t('{n} prestataires vérifiés.', { n: fiches.length }) : o.t('Un prestataire vérifié.')];
  if (avecRegions) {
    const regions = [...new Set(fiches.map((f) => f.region).filter(Boolean))].map((c) => d.region(c as string)?.nom).filter(Boolean);
    if (regions.length) phrases.push(o.t('Régions : {regions}.', { regions: regions.join(', ') }));
  } else {
    const villes = [...new Set(fiches.map((f) => f.ville).filter(Boolean))];
    if (villes.length) phrases.push(o.t('Villes : {villes}.', { villes: villes.join(', ') }));
  }
  const prix = fiches.map((f) => f.a_partir_de_fcfa).filter((p): p is number => p !== null);
  if (prix.length) phrases.push(o.t('Tarifs indicatifs à partir de {prix}.', { prix: o.fcfa(Math.min(...prix)) }));
  return phrases.join(' ');
}

function Liste({ fiches, d, o, vide }: { fiches: FicheSeo[]; d: DonneesSeo; o: Outils; vide: string }) {
  const familleDe = famillesParMetier(d.services);
  return fiches.length ? (
    <div className="grille">
      {fiches.map((f) => (
        <CarteFiche key={f.id} p={f} o={o} famille={familleDe.get(f.metier)} />
      ))}
    </div>
  ) : (
    <div className="vide">
      <IllustrationVide sujet="fiche" />
      <h2>{vide}</h2>
      <p>{o.t('Les prestataires s’inscrivent chaque semaine. En attendant, voyez les métiers proches, ou cherchez dans tout le Sénégal.')}</p>
      <div className="ligne" style={{ justifyContent: 'center' }}>
        <Link className="bouton vide" href={lien(o.langue, '/services')}>
          {o.t('Tous les services')}
        </Link>
        <Link className="bouton vide" href="/devenir-prestataire">
          {o.t('Devenir prestataire')}
        </Link>
      </div>
    </div>
  );
}

function CommentReserver({ o, heures }: { o: Outils; heures: number }) {
  return (
    <section className="pile" aria-labelledby="comment-reserver">
      <h2 id="comment-reserver">{o.t('Comment réserver')}</h2>
      <ol className="etapes">
        <li className="carte">{o.t('Comparez les fiches : réalisations, tarifs indicatifs et avis de clients qui ont réservé.')}</li>
        <li className="carte">{o.t('Choisissez une prestation et une date. Selon la prestation, la réservation est directe, attend l’accord du prestataire, ou passe par un devis.')}</li>
        <li className="carte">{o.t('Le prestataire répond sous {heures} heures ; vous échangez ensuite dans la conversation de la réservation.', { heures })}</li>
      </ol>
      <p className="secondaire">
        {o.t('Chaque prestataire publié a fait contrôler son identité par l’équipe.')}{' '}
        <Link className="lien" href={lien(o.langue, '/aide')}>
          {o.t('Questions fréquentes')}
        </Link>
      </p>
    </section>
  );
}

function Voisins({ titre, liens }: { titre: string; liens: { href: string; nom: string; nombre?: number }[] }) {
  if (!liens.length) return null;
  return (
    <section className="pile">
      <h2>{titre}</h2>
      <div className="liens-voisins">
        {liens.map((l) => (
          <Link key={l.href} className="puce" href={l.href}>
            {l.nom}
            {l.nombre ? <span className="nombre">{l.nombre}</span> : null}
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── /services ─────────────────────────────────────────────────────────────

export async function metaServices(): Promise<Metadata> {
  const [o, d] = await Promise.all([outilsServeur(), donneesSeo()]);
  return metadonnees({
    langue: o.langue,
    fr: '/services',
    titre: o.t('Tous les services au Sénégal'),
    description: o.t('{n} métiers en {f} familles : {familles}. Des prestataires vérifiés partout au Sénégal.', {
      n: d.metiers.length,
      f: d.familles.length,
      familles: d.familles.slice(0, 4).map((f) => o.catalogue(f.label).toLowerCase()).join(', '),
    }),
  });
}

export async function PageServices() {
  const [o, d] = await Promise.all([outilsServeur(), donneesSeo()]);
  const { t } = o;
  const etapes = [accueil(o), { nom: t('Services') }];
  return (
    <div className="page">
      <JsonLd donnees={[filAriane(etapes)]} />
      <FilAriane etapes={etapes} libelle={t('Fil d’Ariane')} />
      <div className="pile">
        <h1>{t('Tous les services')}</h1>
        <p className="introduction">{t('Chercher parmi {nbMetiers} métiers', { nbMetiers: d.metiers.length })}</p>
      </div>
      <div className="grille">
        {d.familles.map((f) => (
          <section key={f.id} id={f.key} className="carte" style={{ scrollMarginTop: 84 }}>
            <h2 style={{ fontSize: 19 }}>
              <Link href={cheminService(d, f, o)} className="lien">
                {o.catalogue(f.label)}
              </Link>
            </h2>
            {(() => {
              // Métiers pourvus : liens, avec leur vrai nombre de fiches. Les
              // autres sont nommés sur une ligne, sans lien ni promesse.
              const metiers = d.metiersDe(f).map((m) => ({ m, nb: d.nbService(m), nom: o.catalogue(m.label) }));
              const pourvus = metiers.filter((x) => x.nb > 0);
              const vides = metiers.filter((x) => x.nb === 0);
              return (
                <>
                  {pourvus.length ? (
                    <ul className="puces metiers-pourvus">
                      {pourvus.map(({ m, nb, nom }) => (
                        <li key={m.id}>
                          <Link
                            className="puce"
                            href={cheminService(d, m, o)}
                            aria-label={`${nom}, ${nb > 1 ? t('{n} prestataires vérifiés', { n: nb }) : t('{n} prestataire vérifié', { n: nb })}`}
                          >
                            {nom}
                            <span className="nombre" aria-hidden="true">{nb}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {vides.length ? (
                    <p className="metiers-vides">
                      {t('Aucun prestataire vérifié actuellement : {metiers}', {
                        metiers: new Intl.ListFormat(o.langue, { style: 'long', type: 'conjunction' }).format(vides.map((x) => x.nom)),
                      })}
                    </p>
                  ) : null}
                </>
              );
            })()}
          </section>
        ))}
      </div>
    </div>
  );
}

// ─── /services/[slug] ──────────────────────────────────────────────────────

async function service(slug: string) {
  const [o, d] = await Promise.all([outilsServeur(), donneesSeo()]);
  const s = d.trouver(slug);
  return { o, d, s, juste: s ? d.slug(s, o.langue) === slug : false };
}

function textesService(o: Outils, d: DonneesSeo, s: Service) {
  const nom = o.catalogue(s.label);
  const famille = d.familleDe(s) ?? s;
  const presentation = PRESENTATIONS[famille.key] ? o.t(PRESENTATIONS[famille.key]) : '';
  return {
    nom,
    titre: o.t('{service} au Sénégal', { service: nom }),
    description:
      presentation ||
      o.t('{service} au Sénégal : comparez les prestataires vérifiés, leurs tarifs indicatifs et les avis, puis réservez.', { service: nom }),
    presentation,
  };
}

export async function metaService(slug: string): Promise<Metadata> {
  const { o, d, s, juste } = await service(slug);
  if (!s || !juste) return {};
  const x = textesService(o, d, s);
  return metadonnees({
    langue: o.langue,
    fr: `/services/${s.slug}`,
    en: `/en/services/${d.slug(s, 'en')}`,
    titre: o.t('{service} : prestataires vérifiés', { service: x.titre }),
    description: x.description,
    indexable: d.indexableService(s),
  });
}

export async function PageService({ slug }: { slug: string }) {
  const { o, d, s, juste } = await service(slug);
  if (!s) notFound();
  if (!juste) permanentRedirect(cheminService(d, s, o));
  const { t } = o;
  const x = textesService(o, d, s);
  const famille = d.familleDe(s);
  const [fiches, heures] = await Promise.all([fichesDe({ categorie: s.id }), delaiReponse()]);
  const etapes: Etape[] = [
    accueil(o),
    services(o),
    ...(famille ? [{ nom: o.catalogue(famille.label), chemin: cheminService(d, famille, o) }] : []),
    { nom: x.nom },
  ];
  const ici = cheminService(d, s, o);
  const regions = d.regions
    .map((r) => ({ r, n: d.nbServiceRegion(s, r.code) }))
    .filter((x) => x.n > 0)
    .map(({ r, n }) => ({ href: lien(o.langue, `/${r.code}/${d.slug(s, o.langue)}`), nom: r.nom, nombre: n }));
  const proches = (famille ? d.metiersDe(famille).filter((m) => m.id !== s.id) : d.metiersDe(s))
    .map((m) => ({ m, n: d.nbService(m) }))
    .filter((x) => x.n > 0)
    .map(({ m, n }) => ({ href: cheminService(d, m, o), nom: o.catalogue(m.label), nombre: n }));

  return (
    <div className="page">
      <JsonLd donnees={pageCollection(o, ici, x.titre, x.description, fiches, etapes)} />
      <FilAriane etapes={etapes} libelle={t('Fil d’Ariane')} />
      <div className="pile">
        <h1>{x.titre}</h1>
        {x.presentation ? <p className="introduction">{x.presentation}</p> : null}
        {fiches.length ? <p className="secondaire">{faits(o, fiches, d, true)}</p> : null}
      </div>
      <Liste fiches={fiches} d={d} o={o} vide={t('Pas encore de prestataire vérifié pour ce service')} />
      <Voisins titre={t('Par région')} liens={regions} />
      <Voisins titre={famille ? t('Métiers proches') : t('Les métiers de cette famille')} liens={proches} />
      <CommentReserver o={o} heures={heures} />
      <p className="secondaire">
        {t('Vous proposez ce service ?')}{' '}
        <Link className="lien" href="/devenir-prestataire">
          {t('Créez votre fiche')}
        </Link>
      </p>
    </div>
  );
}

// ─── /[region] ─────────────────────────────────────────────────────────────

async function region(code: string) {
  const [o, d] = await Promise.all([outilsServeur(), donneesSeo()]);
  return { o, d, r: d.region(code) };
}

function metiersDeLaRegion(d: DonneesSeo, code: string) {
  return d.metiers.map((m) => ({ m, n: d.nbServiceRegion(m, code) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
}

export async function metaRegion(code: string): Promise<Metadata> {
  const { o, d, r } = await region(code);
  if (!r) return {};
  const metiers = metiersDeLaRegion(d, r.code).slice(0, 4).map((x) => o.catalogue(x.m.label).toLowerCase());
  return metadonnees({
    langue: o.langue,
    fr: `/${r.code}`,
    titre: o.t('Prestataires vérifiés dans la région de {region}', { region: r.nom }),
    description: metiers.length
      ? o.t('Dans la région de {region} : {metiers}. Comparez les fiches, les tarifs indicatifs et les avis, puis réservez.', {
          region: r.nom,
          metiers: metiers.join(', '),
        })
      : o.t('Prestataires vérifiés dans la région de {region} : comparez les fiches, les tarifs indicatifs et les avis, puis réservez.', { region: r.nom }),
    indexable: d.indexableRegion(r.code),
  });
}

export async function PageRegion({ code }: { code: string }) {
  const { o, d, r } = await region(code);
  if (!r) notFound();
  const { t } = o;
  const [fiches, heures] = await Promise.all([fichesDe({ region: r.code }), delaiReponse()]);
  const titre = t('Prestataires vérifiés dans la région de {region}', { region: r.nom });
  const etapes: Etape[] = [accueil(o), { nom: nomRegion(o, r.nom) }];
  const ici = lien(o.langue, `/${r.code}`);
  const metiers = metiersDeLaRegion(d, r.code).map(({ m, n }) => ({
    href: lien(o.langue, `/${r.code}/${d.slug(m, o.langue)}`),
    nom: o.catalogue(m.label),
    nombre: n,
  }));
  const autres = d.regions
    .filter((x) => x.code !== r.code && d.nbRegion(x.code) > 0)
    .map((x) => ({ href: lien(o.langue, `/${x.code}`), nom: x.nom, nombre: d.nbRegion(x.code) }));
  const description = faits(o, fiches, d, false);

  return (
    <div className="page">
      <JsonLd donnees={pageCollection(o, ici, titre, description || titre, fiches, etapes)} />
      <FilAriane etapes={etapes} libelle={t('Fil d’Ariane')} />
      <div className="pile">
        <h1>{titre}</h1>
        {description ? <p className="introduction">{description}</p> : null}
      </div>
      <Voisins titre={t('Services dans la région de {region}', { region: r.nom })} liens={metiers} />
      <Liste fiches={fiches} d={d} o={o} vide={t('Pas encore de prestataire vérifié dans cette région')} />
      <Voisins titre={t('Autres régions')} liens={autres} />
      <CommentReserver o={o} heures={heures} />
    </div>
  );
}

// ─── /[region]/[service] ───────────────────────────────────────────────────

async function serviceRegion(code: string, slug: string) {
  const [o, d] = await Promise.all([outilsServeur(), donneesSeo()]);
  const r = d.region(code);
  const s = d.trouver(slug);
  return { o, d, r, s, juste: s ? d.slug(s, o.langue) === slug : false };
}

export async function metaServiceRegion(code: string, slug: string): Promise<Metadata> {
  const { o, d, r, s, juste } = await serviceRegion(code, slug);
  if (!r || !s || !juste) return {};
  const nom = o.catalogue(s.label);
  return metadonnees({
    langue: o.langue,
    fr: `/${r.code}/${s.slug}`,
    en: `/en/${r.code}/${d.slug(s, 'en')}`,
    titre: o.t('{service} dans la région de {region}', { service: nom, region: r.nom }),
    description: o.t('{service} dans la région de {region} : prestataires vérifiés, tarifs indicatifs et avis de clients. Demandez une date en ligne.', {
      service: nom,
      region: r.nom,
    }),
    indexable: d.indexableServiceRegion(s, r.code),
  });
}

export async function PageServiceRegion({ code, slug }: { code: string; slug: string }) {
  const { o, d, r, s, juste } = await serviceRegion(code, slug);
  if (!r || !s) notFound();
  if (!juste) permanentRedirect(lien(o.langue, `/${r.code}/${d.slug(s, o.langue)}`));
  const { t } = o;
  const nom = o.catalogue(s.label);
  const [fiches, heures] = await Promise.all([fichesDe({ categorie: s.id, region: r.code }), delaiReponse()]);
  const titre = t('{service} dans la région de {region}', { service: nom, region: r.nom });
  const etapes: Etape[] = [
    accueil(o),
    { nom: nomRegion(o, r.nom), chemin: lien(o.langue, `/${r.code}`) },
    { nom },
  ];
  const ici = lien(o.langue, `/${r.code}/${d.slug(s, o.langue)}`);
  const ailleurs = d.regions
    .filter((x) => x.code !== r.code && d.nbServiceRegion(s, x.code) > 0)
    .map((x) => ({ href: lien(o.langue, `/${x.code}/${d.slug(s, o.langue)}`), nom: x.nom, nombre: d.nbServiceRegion(s, x.code) }));
  const autres = metiersDeLaRegion(d, r.code)
    .filter((x) => x.m.id !== s.id)
    .map(({ m, n }) => ({ href: lien(o.langue, `/${r.code}/${d.slug(m, o.langue)}`), nom: o.catalogue(m.label), nombre: n }));
  const description = faits(o, fiches, d, false);

  return (
    <div className="page">
      <JsonLd donnees={pageCollection(o, ici, titre, description || titre, fiches, etapes)} />
      <FilAriane etapes={etapes} libelle={t('Fil d’Ariane')} />
      <div className="pile">
        <h1>{titre}</h1>
        {description ? <p className="introduction">{description}</p> : null}
        <p className="secondaire">
          <Link className="lien" href={cheminService(d, s, o)}>
            {t('{service} : tout le Sénégal', { service: nom })}
          </Link>
        </p>
      </div>
      <Liste fiches={fiches} d={d} o={o} vide={t('Pas encore de prestataire vérifié pour ce service dans cette région')} />
      <Voisins titre={t('Ailleurs au Sénégal')} liens={ailleurs} />
      <Voisins titre={t('Autres services dans la région de {region}', { region: r.nom })} liens={autres} />
      <CommentReserver o={o} heures={heures} />
    </div>
  );
}

