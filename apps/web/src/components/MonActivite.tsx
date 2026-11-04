'use client';
import Link from 'next/link';
import type { BlocActivite, LigneActivite, MonActivite as Activite } from '@presta/types';
import { resumeCreneau } from '@/lib/reservations';
import type { Outils } from '@/lib/outils';

function Bloc({
  titre,
  bloc,
  vide,
  detail,
  o,
  mis,
}: {
  titre: string;
  bloc: BlocActivite;
  vide?: string;
  detail?: (l: LigneActivite) => string | null;
  o: Outils;
  mis?: boolean;
}) {
  const { t } = o;
  if (!bloc.nombre && !vide) return null;
  return (
    <section className={`carte pile bloc-activite${mis ? ' mis' : ''}`}>
      <div className="ligne entre">
        <h2>{titre}</h2>
        {bloc.nombre ? <strong className="chiffres">{bloc.nombre}</strong> : null}
      </div>
      {bloc.nombre ? (
        <ul className="lignes-activite">
          {bloc.elements.map((l) => (
            <li key={l.id + (l.litige_id ?? '')}>
              <Link href={l.conversation_id ? `/messages/${l.conversation_id}?reservation=${l.id}` : '/reservations'}>
                <strong>{l.client}</strong>
                <span className="secondaire">
                  {[l.urgence ? t('Dès que possible') : resumeCreneau(o, l), l.prestation_titre ? o.catalogue(l.prestation_titre) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {detail?.(l) ? <span className="tertiaire petit">{detail(l)}</span> : null}
              </Link>
            </li>
          ))}
          {bloc.nombre > bloc.elements.length ? (
            <li className="tertiaire petit">{t('et {n} de plus dans vos réservations', { n: bloc.nombre - bloc.elements.length })}</li>
          ) : null}
        </ul>
      ) : (
        <p className="tertiaire petit">{vide}</p>
      )}
    </section>
  );
}

/** Échéance lisible, heure de Dakar (= UTC). */
function echeance(o: Outils, iso: string): string {
  const d = new Date(iso);
  return `${o.dateCourte(iso)} ${o.heure(d.getUTCHours() * 60 + d.getUTCMinutes())}`;
}

/**
 * « Mon activité » (lot P1-2, décision D6) : le tableau de bord du prestataire, en tête de
 * Réservations. Ce qui demande une action à gauche, l'agenda à droite sur grand écran ; une colonne
 * sur téléphone, l'action d'abord.
 */
export function MonActivite({ activite, o, onToutes }: { activite: Activite; o: Outils; onToutes: () => void }) {
  const { t } = o;
  const rienAFaire = !activite.a_repondre.nombre && !activite.devis.nombre && !activite.clotures.nombre && !activite.litiges.nombre;
  return (
    <div className="pile">
      {rienAFaire ? <p className="secondaire">{t('Rien ne vous attend : tout est à jour.')}</p> : null}
      <div className="activite">
        <div className="pile">
          <Bloc
            titre={t('À répondre')}
            bloc={activite.a_repondre}
            mis={activite.a_repondre.nombre > 0}
            vide={t('Aucune demande en attente de votre réponse.')}
            detail={(l) =>
              l.signalee_sans_reponse_le
                ? t('Délai dépassé · le client attend toujours')
                : l.reponse_attendue_avant
                  ? t('Avant le {date}', { date: echeance(o, l.reponse_attendue_avant) })
                  : null
            }
            o={o}
          />
          <Bloc
            titre={t('Clôtures')}
            bloc={activite.clotures}
            detail={(l) =>
              l.etat_prestation === 'declaree_terminee' ? t('Déclarée terminée · en attente du client') : t('À déclarer terminée une fois réalisée')
            }
            o={o}
          />
          <Bloc titre={t('Litiges')} bloc={activite.litiges} detail={() => t('L’équipe Presta Konnect examine le dossier')} o={o} />
          <Bloc
            titre={t('Devis envoyés')}
            bloc={activite.devis}
            detail={(l) =>
              l.total_fcfa && l.valable_jusqu_au
                ? t('{prix} · valable jusqu’au {date}', { prix: o.fcfa(l.total_fcfa), date: echeance(o, l.valable_jusqu_au) })
                : null
            }
            o={o}
          />
        </div>
        <div className="pile">
          <Bloc titre={t('Aujourd’hui')} bloc={activite.aujourdhui} vide={t('Aucune prestation prévue aujourd’hui.')} o={o} />
          <Bloc titre={t('Prochains rendez-vous')} bloc={activite.a_venir} vide={t('Rien de prévu dans les 7 prochains jours.')} o={o} />
          <div className="ligne">
            <Link className="bouton vide petit" href="/espace/disponibilites">
              {t('Mes disponibilités')}
            </Link>
            <Link className="bouton vide petit" href="/espace/statistiques">
              {t('Mes statistiques')}
            </Link>
            <button className="bouton discret petit" type="button" onClick={onToutes}>
              {t('Toutes mes réservations')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
