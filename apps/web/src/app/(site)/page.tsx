import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import s from './accueil.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await outilsServeur();
  return {
    title: { absolute: 'Presta Konnect' },
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
  };
}

type Ligne = { id: string; key: string; label: string; parent_id: string | null; prestataires: { count: number }[] | null };

const trace = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Un pictogramme par famille (clé du catalogue) ; un signe neutre sinon. */
const PICTOS: Record<string, ReactNode> = {
  evenementiel: <><path d="M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z" /><path d="M6 20.5h12" /></>,
  image: <><path d="M4 8.5h3.2l1.4-2h6.8l1.4 2H20a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></>,
  beaute: <><circle cx="6.5" cy="17.5" r="2.6" /><circle cx="17.5" cy="17.5" r="2.6" /><path d="M8.6 16 18 4M15.4 16 6 4" /></>,
  maison: <><path d="M15.5 3.5a5 5 0 0 0-4.6 7l-7 7a2 2 0 0 0 2.8 2.8l7-7a5 5 0 1 0 1.8-9.8Z" /><path d="M6.5 17.5h.01" /></>,
  mode: <><path d="M8 3.5 12 7l4-3.5 4 2.5-3 4v10H7V10L4 6z" /><path d="M9.5 3.5a2.5 2.5 0 0 0 5 0" /></>,
  auto: <><path d="M3 13.5h18M5.5 13.5 7 8.2A2 2 0 0 1 8.9 6.7h6.2A2 2 0 0 1 17 8.2l1.5 5.3" /><path d="M4 13.5v3.8h3v-1.5h10v1.5h3v-3.8" /><path d="M6.5 16h.01M17.5 16h.01" /></>,
  domicile: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.8V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.8" /><path d="M12 19v-4.5a1.8 1.8 0 1 1 3.6 0V19" /></>,
  pro: <><path d="M12 6.5S9.8 4.5 6 4.5H3.5v13H6c3.8 0 6 2 6 2s2.2-2 6-2h2.5v-13H18c-3.8 0-6 2-6 2Z" /><path d="M12 6.5v13" /></>,
};
const PICTO_NEUTRE = <><circle cx="12" cy="12" r="7.5" /><path d="M12 8.5v7M8.5 12h7" /></>;

/**
 * Accueil de la plateforme. La recherche passe en premier ; familles, métiers,
 * régions et délai de réponse viennent de la base (ce que l'équipe a activé et
 * réglé), jamais d'un texte figé.
 */
export default async function Accueil() {
  const o = await outilsServeur();
  const { t } = o;
  const supabase = await supabaseServeur();
  const [{ data: lignes }, { data: regions }, { data: delai }] = await Promise.all([
    supabase.from('categories').select('id, key, label, parent_id, prestataires(count)').order('sort_order'),
    supabase.from('regions').select('code, nom').order('sort_order'),
    supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 }),
  ]);
  const toutes = (lignes ?? []) as Ligne[];
  const familles = toutes.filter((l) => l.parent_id === null);
  const metiers = toutes.filter((l) => l.parent_id !== null);
  const heures = typeof delai === 'number' ? delai : 48;
  const nombre = (l: Ligne) => l.prestataires?.[0]?.count ?? 0;
  // Les métiers qui ont le plus de prestataires vérifiés ; au tout début, les premiers du catalogue.
  const populaires = [...metiers].sort((a, b) => nombre(b) - nombre(a)).slice(0, 6);

  return (
    <div className={s.accueil}>
      <section className={s.ouverture}>
        <div className={s.dedans}>
          <p className={s.oeil}>{t('Partout au Sénégal')}</p>
          <h1 className={s.titre}>
            {t('Le bon prestataire,')} <em>{t('vérifié avant')}</em> {t('d’arriver chez vous.')}
          </h1>
          <p className={s.chapeau}>
            {t('Un plombier à Grand Yoff, une décoratrice pour un mariage à Thiès, un photographe pour un baptême : des professionnels dont l’identité et le travail ont été contrôlés, et qui ont {heures} heures pour répondre à votre demande.', { heures })}
          </p>

          <form className={s.recherche} action="/recherche" method="get" role="search" aria-label={t('Rechercher un prestataire')}>
            <label className="champ">
              {t('Quel service ?')}
              <input name="q" placeholder={t('Plombier, coiffeuse, traiteur…')} autoComplete="off" enterKeyHint="search" />
            </label>
            <label className="champ">
              {t('Où ?')}
              <input name="zone" placeholder={t('Quartier, ville')} autoComplete="off" enterKeyHint="search" />
            </label>
            <button className="bouton plein" type="submit">
              {t('Rechercher')}
            </button>
          </form>

          {populaires.length ? (
            <div className={s.populaires}>
              <span>{t('Souvent demandés :')}</span>
              {populaires.map((m) => (
                <Link key={m.id} className="puce" href={`/recherche?q=${encodeURIComponent(o.catalogue(m.label))}`}>
                  {o.catalogue(m.label)}
                </Link>
              ))}
            </div>
          ) : null}

          <p className={s.prestataireLien}>
            {t('Vous êtes prestataire ?')} <Link href="/devenir-prestataire">{t('Créez votre fiche')}</Link>
          </p>
        </div>
      </section>

      <div className={s.promesses}>
        <div className={s.promesse}>
          <span className={s.numero}>01</span>
          <h3>{t('Un badge qui se mérite')}</h3>
          <p>{t('Pièce d’identité, activité déclarée, réalisations passées : l’équipe contrôle chaque profil avant sa publication. Le badge tombe si le nom, le métier ou la région de la fiche change, le temps d’un nouveau contrôle.')}</p>
        </div>
        <div className={s.promesse}>
          <span className={s.numero}>02</span>
          <h3>{t('Une réponse sous {heures} heures', { heures })}</h3>
          <p>{t('Une demande de réservation n’attend pas. Passé ce délai sans réponse, elle est signalée à l’équipe : vous n’êtes jamais laissé sans nouvelles.')}</p>
        </div>
        <div className={s.promesse}>
          <span className={s.numero}>03</span>
          <h3>{t('Tout se dit au même endroit')}</h3>
          <p>{t('Photos, vidéos, précisions de dernière minute : l’échange reste avec la réservation, du premier message jusqu’à l’avis.')}</p>
        </div>
      </div>

      <section className={s.bloc} id="metiers">
        <div className={s.dedans}>
          <p className={s.oeil}>{t('{n} familles de métiers', { n: familles.length })}</p>
          <h2 className={s.titreBloc}>{t('Ce qu’on cherche vraiment, un jour de semaine')}</h2>
          <p className={s.intro}>
            {t('{metiers} métiers répartis en {familles} familles, choisis à partir de ce que les gens demandent réellement, pas à partir d’un annuaire.', { metiers: metiers.length, familles: familles.length })}
          </p>
          <div className={s.familles}>
            {familles.map((f) => (
              <Link key={f.id} className={s.famille} href={`/categories#${f.key}`}>
                <span className={s.pastille} aria-hidden="true">
                  <svg viewBox="0 0 24 24" {...trace}>
                    {PICTOS[f.key] ?? PICTO_NEUTRE}
                  </svg>
                </span>
                <strong>{o.catalogue(f.label)}</strong>
                <span className={s.metiers}>
                  {metiers
                    .filter((m) => m.parent_id === f.id)
                    .slice(0, 5)
                    .map((m) => o.catalogue(m.label))
                    .join(', ')}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={`${s.bloc} ${s.regions}`} id="regions">
        <div className={s.dedans}>
          <p className={s.oeil}>{t('Couverture')}</p>
          <h2 className={s.titreBloc}>{t('Les {n} régions, dès le premier jour', { n: (regions ?? []).length })}</h2>
          <p className={s.intro}>{t('Choisissez une région pour voir ses prestataires, ou cherchez dans tout le pays.')}</p>
          <div className={s.listeRegions}>
            {(regions ?? []).map((r) => (
              <Link key={r.code} className={s.region} href={`/recherche?region=${encodeURIComponent(r.code)}`}>
                {r.nom}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={`${s.bloc} ${s.demarche}`} id="demarche">
        <div className={`${s.dedans} ${s.demarcheGrille}`}>
          <div>
            <p className={s.oeil}>{t('Comment ça marche')}</p>
            <h2 className={s.titreBloc}>{t('Trois gestes, du besoin au rendez-vous')}</h2>
            <p className={s.intro}>{t('Pas de compte à créer pour regarder, pas d’appel dans le vide, pas de devis qui se perd dans une discussion.')}</p>
            <div className={s.etapes}>
              <div className={s.etape}>
                <b>01</b>
                <p>
                  <strong>{t('Vous cherchez.')}</strong> {t('Par métier, par quartier, par date. Les tarifs sont affichés, à partir du premier prix.')}
                </p>
              </div>
              <div className={s.etape}>
                <b>02</b>
                <p>
                  <strong>{t('Vous demandez une date.')}</strong> {t('Le prestataire tient son calendrier : vous ne demandez que des créneaux réellement ouverts.')}
                </p>
              </div>
              <div className={s.etape}>
                <b>03</b>
                <p>
                  <strong>{t('Vous échangez, puis vous notez.')}</strong> {t('Photos, vidéos et précisions restent avec la réservation. L’avis n’est possible qu’après la prestation.')}
                </p>
              </div>
            </div>
          </div>
          <div className={s.encart}>
            <h3>{t('Une question ?')}</h3>
            <p>{t('Réservation, paiement, vérification, litige : les réponses pratiques sont dans l’aide.')}</p>
            <p>
              <Link className="bouton vide petit" href="/aide">
                {t('Voir l’aide')}
              </Link>
            </p>
            <p>{t('Prestataires : préparez votre pièce d’identité et quelques photos de vos réalisations. C’est ce que l’équipe contrôle avant d’ouvrir le badge vérifié.')}</p>
          </div>
        </div>
      </section>

      <section className={s.bloc} id="prestataires">
        <div className={s.dedans}>
          <p className={s.oeil}>{t('Deux façons d’y entrer')}</p>
          <h2 className={s.titreBloc}>{t('Client ou prestataire, la même exigence')}</h2>
          <div className={s.publics}>
            <div className={s.public}>
              <h3>{t('Vous cherchez quelqu’un')}</h3>
              <ul>
                <li>{t('Cherchez par métier, par quartier, par date de disponibilité')}</li>
                <li>{t('Comparez les tarifs affichés en FCFA, à partir du premier prix')}</li>
                <li>{t('Demandez une réservation, échangez, puis laissez un avis')}</li>
              </ul>
              <Link className="bouton vide" href="/categories">
                {t('Voir les métiers')}
              </Link>
            </div>
            <div className={`${s.public} ${s.miseEnAvant}`}>
              <h3>{t('Vous êtes prestataire')}</h3>
              <ul>
                <li>{t('Une fiche qui montre vos réalisations, vos tarifs et vos zones')}</li>
                <li>{t('Un calendrier de disponibilités que vous tenez vous-même')}</li>
                <li>{t('Des demandes qualifiées, pas des appels au hasard')}</li>
              </ul>
              <Link className="bouton plein" href="/devenir-prestataire">
                {t('Devenir prestataire')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={s.telecharger}>
        <div className={s.dedans}>
          <h2>{t('Sur iPhone et sur Android')}</h2>
          <p>{t('Gratuite, en français et en anglais, et pensée pour des connexions qui ne sont pas toujours bonnes.')}</p>
          {/* Pas de liens tant que les applications ne sont pas publiées : un état annoncé vaut mieux qu'un lien mort. */}
          <div className={s.boutiques} role="group" aria-label={t('Applications mobiles')}>
            <span className={s.boutique}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.53 4.08ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
              </svg>
              <span>
                <small>{t('Bientôt sur')}</small>
                <b>{t('l’App Store')}</b>
              </span>
            </span>
            <span className={s.boutique}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#34A853" d="M16.81 15.12 6.05 21.34l8.49-8.49 2.27 2.27Z" />
                <path fill="#4285F4" d="M3 20.5V3.5c0-.59.34-1.11.84-1.35L13.69 12 3.84 21.85C3.34 21.6 3 21.09 3 20.5Z" />
                <path fill="#FBBC04" d="M20.16 10.81c.34.27.59.69.59 1.19s-.22.9-.57 1.18l-2.29 1.32L15.39 12l2.5-2.5 2.27 1.31Z" />
                <path fill="#EA4335" d="M6.05 2.66 16.81 8.88l-2.27 2.27L6.05 2.66Z" />
              </svg>
              <span>
                <small>{t('Bientôt sur')}</small>
                <b>Google Play</b>
              </span>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
