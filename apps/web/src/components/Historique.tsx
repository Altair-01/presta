'use client';
import { useState } from 'react';
import { auteurEvenement, empreinteCourte, estTacite, libelleEvenement, type EvenementHistorique } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import type { Outils } from '@/lib/outils';

/**
 * Historique certifié d'une réservation (lot P1-1) : chaque étape enregistrée par le serveur,
 * chaînée à la précédente par son empreinte. Chargé à l'ouverture seulement ; lisible par les deux
 * parties (`historique_reservation_page`), sans IP, navigateur ni identité.
 */
export function Historique({ reservationId, o }: { reservationId: string; o: Outils }) {
  const { t } = o;
  const [etapes, setEtapes] = useState<EvenementHistorique[] | null>(null);
  const [suivant, setSuivant] = useState<number | null>(null);
  const [echec, setEchec] = useState(false);

  // Par pages de 50, dans l'ordre de la chaîne (revue du 28/10/2026, PK-16).
  async function charger(apres = 0) {
    if (etapes && apres === 0) return;
    setEchec(false);
    const { data, error } = await supabaseNavigateur().rpc('historique_reservation_page', { reservation: reservationId, apres, limite: 50 });
    if (error) return setEchec(true);
    const page = data as { evenements: EvenementHistorique[]; suivant: number | null };
    setEtapes((avant) => [...(apres ? avant ?? [] : []), ...page.evenements]);
    setSuivant(page.suivant);
  }

  return (
    <details className="historique" onToggle={(e) => (e.currentTarget.open ? void charger() : undefined)}>
      <summary>{t('Historique de la réservation')}</summary>
      {echec ? (
        <p className="erreur petit" role="alert">
          {t('Historique indisponible. Vérifiez votre connexion, puis réessayez.')}{' '}
          <button className="lien petit" type="button" onClick={() => void charger(etapes ? (suivant ?? 0) : 0)}>
            {t('Réessayer')}
          </button>
        </p>
      ) : etapes === null ? (
        <p className="tertiaire petit">{t('Chargement…')}</p>
      ) : etapes.length === 0 ? (
        <p className="tertiaire petit">{t('Aucune étape enregistrée pour l’instant.')}</p>
      ) : (
        <>
          <ol className="frise">
            {etapes.map((e) => (
              <li key={e.rang}>
                <span className="etape">
                  <strong>{t(libelleEvenement(e.type))}</strong>
                  {e.details?.total_fcfa ? <span className="chiffres"> · {o.fcfa(e.details.total_fcfa)}</span> : null}
                  {e.details?.nouvelle_date ? <span className="chiffres"> · {t('au {date}', { date: o.dateCourte(e.details.nouvelle_date) })}</span> : null}
                  {estTacite(e) ? (
                    <span> · {t('sans réponse avant l’échéance')}</span>
                  ) : auteurEvenement(e.role) ? (
                    <span className="secondaire"> {t(auteurEvenement(e.role)!)}</span>
                  ) : null}
                </span>
                <span className="tertiaire petit chiffres">
                  {o.dateHeure(e.le)} · {t('empreinte')} {empreinteCourte(e.hash)}
                </span>
              </li>
            ))}
          </ol>
          {suivant !== null ? (
            <button className="lien petit" type="button" onClick={() => void charger(suivant)}>
              {t('Afficher les étapes suivantes')}
            </button>
          ) : null}
          <p className="tertiaire petit">
            {t('Chaque étape est enregistrée par le serveur et liée à la précédente par son empreinte : une modification serait détectée.')}
          </p>
        </>
      )}
    </details>
  );
}
