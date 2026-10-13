'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

type TypeDemande = 'acces' | 'export' | 'rectification' | 'opposition';
type Demande = { id: string; type: string; statut: string; creee_le: string; echeance: string; reponse: string | null };

const TYPES: { type: TypeDemande; titre: string; detail: string }[] = [
  { type: 'export', titre: 'Recevoir une copie de mes données', detail: 'Compte, profil, réservations, avis et messages, dans un fichier lisible.' },
  { type: 'acces', titre: 'Savoir ce que vous gardez sur moi', detail: 'La liste des données, leur usage et leur durée de conservation.' },
  { type: 'rectification', titre: 'Faire corriger une donnée', detail: 'Ce que vous ne pouvez pas modifier vous-même dans l’application.' },
  { type: 'opposition', titre: 'M’opposer à un traitement', detail: 'L’équipe vous répond sur ce qui peut cesser et ce que la loi impose de garder.' },
];
const STATUTS: Record<string, string> = { recue: 'Reçue', en_cours: 'En cours', traitee: 'Traitée', refusee: 'Refusée' };
const ouverte = (d: Demande) => d.statut === 'recue' || d.statut === 'en_cours';

/** Demandes d'accès, de copie, de rectification ou d'opposition, traitées par l'équipe. */
export function MesDonnees() {
  const o = useOutils();
  const { t } = o;
  const toast = useToast();
  const [demandes, setDemandes] = useState<Demande[] | null>(null);
  const [envoi, setEnvoi] = useState<TypeDemande | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(() => {
    supabaseNavigateur()
      .rpc('mes_demandes_donnees')
      .then(({ data }) => setDemandes((data ?? []) as Demande[]));
  }, []);
  useEffect(charger, [charger]);

  async function demander(type: TypeDemande) {
    setErreur(null);
    setEnvoi(type);
    const { error } = await supabaseNavigateur().rpc('demander_mes_donnees', { type });
    setEnvoi(null);
    if (error) return setErreur(t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'));
    toast(t('Demande envoyée'));
    charger();
  }

  return (
    <>
      {TYPES.map(({ type, titre, detail }) => {
        const encours = demandes?.some((d) => d.type === type && ouverte(d));
        return (
          <section key={type} className="carte pile">
            <strong>{t(titre)}</strong>
            <p className="secondaire petit">{t(detail)}</p>
            <div className="ligne">
              <button type="button" className="bouton vide petit" disabled={!demandes || encours || envoi !== null} onClick={() => demander(type)}>
                {encours ? t('Demande en cours') : envoi === type ? t('Envoi…') : t('Demander')}
              </button>
            </div>
          </section>
        );
      })}
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <section className="pile">
        <span className="titre-section">{t('Mes demandes')}</span>
        {demandes === null ? (
          <p className="tertiaire petit">{t('Chargement…')}</p>
        ) : demandes.length === 0 ? (
          <p className="tertiaire petit">{t('Aucune demande pour l’instant.')}</p>
        ) : (
          demandes.map((d) => (
            <div key={d.id} className="carte pile">
              <strong>{t(TYPES.find((x) => x.type === d.type)?.titre ?? d.type)}</strong>
              <p className="secondaire petit chiffres">
                {t(STATUTS[d.statut] ?? d.statut)} · {t('envoyée le {date}', { date: o.dateCourte(d.creee_le) })}
                {ouverte(d) ? ` · ${t('réponse avant le {date}', { date: o.dateCourte(d.echeance) })}` : ''}
              </p>
              {d.reponse ? <p>{d.reponse}</p> : null}
            </div>
          ))
        )}
      </section>
      <p className="tertiaire petit">{t('Pour effacer votre compte, passez par Mon compte → Supprimer mon compte : c’est immédiat.')}</p>
    </>
  );
}
