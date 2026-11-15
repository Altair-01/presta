import type { Metadata } from 'next';
import Link from 'next/link';
import { moiServeur } from '@/lib/session-serveur';
import { AccueilConnecte } from '@/components/AccueilConnecte';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import s from './accueil.module.css';
import { ChampSuggestions } from '@/components/ChampSuggestions';
import { ChampDate } from '@/components/ChampDate';
import { Carrousel, CaseCarrousel } from '@/components/Carrousel';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';
import { PictoFamille, famillesParMetier } from '@/components/PictoFamille';
import { IllustrationAccueil } from '@/components/IllustrationAccueil';
import { EtapesAccueil } from '@/components/EtapesAccueil';
import { JsonLd } from '@/components/JsonLd';
import { donneesSeo } from '@/lib/seo-serveur';
import { lien, metadonnees, organisation } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const [o, moi] = await Promise.all([outilsServeur(), moiServeur()]);
  return { ...metadonnees({
    langue: o.langue,
    fr: '/',
    titre: o.t('Presta Konnect : prestataires vérifiés au Sénégal'),
    titreAbsolu: true,
    description: o.t('Trouvez et réservez des prestataires vérifiés partout au Sénégal : beauté, événementiel, photo, maison, services à domicile… Comparez les tarifs indicatifs et les avis, puis demandez une date.'),
  }), ...(moi ? { robots: { index: false, follow: false } } : {}) };
}

type Ligne = { id: string; key: string; label: string; parent_id: string | null; prestataires: { count: number }[] | null };


/**
 * Accueil de la plateforme, réduit à l'essentiel (retour du 07/10/2026) : la
 * recherche, puis les familles de métiers. Familles, métiers et délai de
 * réponse viennent de la base (ce que l'équipe a activé et réglé), jamais d'un
 * texte figé. L'aide, le fonctionnement et l'espace prestataire restent dans
 * l'en-tête et le pied de page.
 */
export default async function Accueil() {
  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const [{ data: lignes }, { data: delai }, { data: tete }, d, moi] = await Promise.all([
    supabase.from('categories').select('id, key, label, parent_id, prestataires(count)').order('sort_order'),
    supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 }),
    // Prestataires vérifiés, disponibles d'abord puis les mieux notés (même ordre que la recherche).
    supabase.rpc('rechercher_prestataires', { limite: 10 }),
    donneesSeo(),
    moiServeur(),
  ]);
  const vedettes = (tete ?? []) as FicheListee[];
  const toutes = (lignes ?? []) as Ligne[];
  const familles = toutes.filter((l) => l.parent_id === null);
  const metiers = toutes.filter((l) => l.parent_id !== null);
  const familleDe = famillesParMetier(toutes);
  const heures = typeof delai === 'number' ? delai : 48;
  // Les métiers qui ont le plus de prestataires publiés ; au tout début, les premiers du catalogue.
  const populaires = [...d.metiers].sort((a, b) => d.nbService(b) - d.nbService(a)).slice(0, 6);
  const versService = (id: string) => {
    const x = d.services.find((c) => c.id === id);
    return x ? lien(o.langue, `/services/${d.slug(x, o.langue)}`) : lien(o.langue, '/services');
  };
  // Les régions où des prestataires sont publiés ; les autres sont nommées, sans lien vers une page vide.
  const regionsActives = d.regions.filter((r) => d.nbRegion(r.code) > 0);
  const regionsAVenir = d.regions.filter((r) => d.nbRegion(r.code) === 0);
  // Suggestions du champ « Quoi » : familles et métiers du catalogue, dans la langue de la page.
  const nomFamille = new Map(familles.map((f) => [f.id, o.catalogue(f.label)]));
  const suggestions = [
    ...familles.map((f) => ({ libelle: o.catalogue(f.label) })),
    ...metiers.map((m) => ({ libelle: o.catalogue(m.label), famille: nomFamille.get(m.parent_id ?? '') })),
  ];
  const apercu = (famille: string) => {
    const liste = metiers.filter((m) => m.parent_id === famille).map((m) => o.catalogue(m.label));
    return liste.slice(0, 3).join(', ') + (liste.length > 3 ? '…' : '');
  };

  const connecte = moi?.role === 'client' || moi?.role === 'prestataire';
  const TitreRecherche = connecte ? 'h2' : 'h1';
  return (
    <div className={s.accueil}>
      <JsonLd donnees={organisation(o.langue)} />
      {connecte && moi ? <AccueilConnecte moi={moi} o={o} /> : null}
      <section className={s.ouverture} id="rechercher-accueil">
        <div className={s.dedans}>
          <div className={connecte ? undefined : s.tete}>
            <div className={s.propos}>
              <p className={s.oeil}>{t('Partout au Sénégal')}</p>
              <TitreRecherche className={connecte ? s.titreConnecte : s.titre}>
                {connecte ? t('Trouver un prestataire') : <>{t('Le bon prestataire,')} <em>{t('vérifié avant')}</em> {t('d’arriver chez vous.')}</>}
              </TitreRecherche>
              <p className={s.chapeau}>{t('Des professionnels vérifiés par l’équipe, qui répondent sous {heures} heures.', { heures })}</p>
            </div>
            {/* Le visiteur seulement : une personne connectée vient chercher, pas découvrir. */}
            {connecte ? null : <IllustrationAccueil className={s.illustration} />}
          </div>

          <form className={`barre-recherche ${s.recherche}`} action="/recherche" method="get" role="search" aria-label={t('Rechercher un prestataire')}>
            <label className="segment principal">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <line x1="15.8" y1="15.8" x2="20.5" y2="20.5" />
              </svg>
              <span className="segment-texte">
                <span className="segment-titre">{t('Quoi')}</span>
                <ChampSuggestions name="q" placeholder={t('Métier, famille ou nom')} suggestions={suggestions} />
              </span>
            </label>
            <label className="segment">
              <span className="segment-texte">
                <span className="segment-titre">{t('Où')}</span>
                <input name="zone" placeholder={t('Quartier, ville ou zone')} autoComplete="off" enterKeyHint="search" />
              </span>
            </label>
            <ChampDate min={new Date().toISOString().slice(0, 10)} />
            <button className="bouton plein" type="submit">
              {t('Rechercher')}
            </button>
          </form>

          {populaires.length ? (
            <div className={s.populaires}>
              <span>{t('Souvent demandés :')}</span>
              {populaires.map((m) => (
                <Link key={m.id} className="puce" href={versService(m.id)}>
                  {o.catalogue(m.label)}
                </Link>
              ))}
            </div>
          ) : null}

          {!connecte ? <p className={s.prestataireLien}>
            {t('Vous êtes prestataire ?')} <Link href="/devenir-prestataire">{t('Créez votre fiche')}</Link>
          </p> : null}
        </div>
      </section>

      {!connecte ? (
        <section className={s.bloc} id="fonctionnement" aria-labelledby="titre-fonctionnement">
          <div className={s.dedans}>
            <EtapesAccueil
              titre={<h2 className={s.titreBloc} id="titre-fonctionnement">{t('Comment ça marche')}</h2>}
              etapes={[
                { titre: t('Cherchez'), texte: t('Un métier, un lieu, une date : seuls les prestataires vérifiés par l’équipe apparaissent.') },
                { titre: t('Demandez une date'), texte: t('Le prestataire répond sous {heures} heures, et vous échangez dans la messagerie.', { heures }) },
                { titre: t('Donnez votre avis'), texte: t('Après la prestation, votre note aide les prochains clients à choisir.') },
              ]}
            />
          </div>
        </section>
      ) : null}

      {vedettes.length ? (
        <section className={s.bloc}>
          <div className={s.dedans}>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className={s.titreBloc}>
                {t('Prestataires populaires')}
              </h2>
              <Link href="/recherche" className="font-semibold text-[var(--lien)] underline-offset-4 hover:underline">
                {t('Tout voir')}
              </Link>
            </div>
            <Carrousel libelle={t('Prestataires populaires')}>
              {vedettes.map((p) => (
                <CaseCarrousel key={p.id}>
                  <CarteFiche p={p} o={o} famille={familleDe.get(p.metier)} />
                </CaseCarrousel>
              ))}
            </Carrousel>
          </div>
        </section>
      ) : null}

      <section className={s.bloc} id="metiers">
        <div className={s.dedans}>
          <h2 className={s.titreBloc}>{t('Parcourir par métier')}</h2>
          <div className={s.familles}>
            {familles.map((f) => (
              <Link key={f.id} className={s.famille} href={versService(f.id)}>
                <span className={s.pastille} aria-hidden="true">
                  <PictoFamille famille={f.key} />
                </span>
                <strong>{o.catalogue(f.label)}</strong>
                <span className={s.metiers}>{apercu(f.id)}</span>
              </Link>
            ))}
          </div>
          <p className="mt-5">
            <Link href={lien(o.langue, '/services')} className="font-semibold text-[var(--lien)] underline-offset-4 hover:underline">
              {t('Tous les services')}
            </Link>
          </p>
        </div>
      </section>

      {regionsActives.length ? (
        <section className={s.bloc} id="regions" aria-labelledby="titre-regions">
          <div className={s.dedans}>
            <h2 className={s.titreBloc} id="titre-regions">{t('Par région')}</h2>
            <div className="liens-voisins mt-5">
              {regionsActives.map((r) => (
                <Link key={r.code} className="puce" href={lien(o.langue, `/${r.code}`)}>
                  {r.nom}
                  <span className="nombre">{d.nbRegion(r.code)}</span>
                </Link>
              ))}
            </div>
            {regionsAVenir.length ? (
              <p className="secondaire mt-4">
                {t('Bientôt aussi : {regions}.', { regions: regionsAVenir.map((r) => r.nom).join(', ') })}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={s.bloc} id="questions" aria-labelledby="titre-questions">
        <div className={s.dedans}>
          <h2 className={s.titreBloc} id="titre-questions">{t('Questions fréquentes')}</h2>
          <div className="pile mt-5" style={{ maxWidth: 760 }}>
            {[
              [t('Comment réserver ?'), t('Sur la fiche, choisissez une prestation, puis une date (et une heure si elle se réserve au créneau). Selon la prestation, la réservation est directe, attend l’accord du prestataire, ou passe par un devis.')],
              [t('Que veut dire « vérifié » ?'), t('L’équipe a contrôlé la pièce d’identité du prestataire et une photo de lui avec cette pièce, avant de publier sa fiche. Le badge tombe si le nom, le métier ou la région de la fiche change, le temps d’un nouveau contrôle.')],
              [t('Combien de temps pour une réponse ?'), t('Le prestataire a {heures} heures pour répondre. Passé ce délai, la demande est signalée à l’équipe, qui revient vers vous.', { heures })],
              [t('Comment se passe le paiement ?'), t('Aucun paiement ne passe encore par Presta Konnect : vous réglez le prestataire directement, selon ce que vous avez convenu ensemble.')],
            ].map(([question, reponse]) => (
              <details key={question} className="carte question">
                <summary>{question}</summary>
                <p className="secondaire">{reponse}</p>
              </details>
            ))}
            <Link href={lien(o.langue, '/aide')} className="font-semibold text-[var(--lien)] underline-offset-4 hover:underline">
              {t('Toutes les questions')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
