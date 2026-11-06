'use client';
import { useState } from 'react';
import { valeurParametre } from '@presta/schemas';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture } from '../_lib/rpc';
import { usePeut } from '../_lib/contexte';
import { Charge, Garde } from '../_composants/Etats';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur } from '../_composants/Elements';
import { useToast } from '@/components/Toasts';

type Parametre = { cle: string; valeur: number; libelle: string; section: string; minimum: number | null; maximum: number | null; maj_le: string; maj_par: string | null };

/**
 * Paramètres : seulement les règles que la base applique réellement. Chaque
 * modification est bornée, confirmée, motivée et journalisée.
 */
export default function Parametres() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const toast = useToast();
  const lecture = useLecture<Parametre[]>('admin_parametres', {});
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [cible, setCible] = useState<{ p: Parametre; valeur: number } | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const sections: Record<string, string> = {
    reservation: t('Réservations'),
    moderation: t('Modération'),
    litiges: t('Litiges'),
    confidentialite: t('Données personnelles'),
    securite: t('Sécurité'),
  };
  const libelle = (cle: string, defaut: string) =>
    ({
      'reservation.delai_reponse_heures': t('Délai de réponse d’un prestataire à une demande (heures)'),
      'reservation.demandes_en_attente_max': t('Demandes en attente d’un même client chez un même prestataire'),
      'cloture.delai_validation_heures': t('Délai laissé au client pour confirmer une prestation déclarée terminée (heures)'),
      'report.preavis_heures': t('Préavis d’un report (heures avant le début du créneau)'),
      'report.max_par_reservation': t('Reports acceptés au plus par réservation'),
      'report.validite_heures': t('Durée de validité d’une proposition de report (heures)'),
      'reservation.expiration_active': t('Expiration automatique des demandes dépassées (0 : non, 1 : oui ; seulement quand plus aucune version 27 ou antérieure de l’appli n’est utilisée)'),
      'disponibilites.ouverture_defaut': t('Ouverture supposée d’un prestataire sans horaires publiés (minutes depuis minuit, 480 = 08:00)'),
      'disponibilites.fermeture_defaut': t('Fermeture supposée d’un prestataire sans horaires publiés (minutes depuis minuit, 1200 = 20:00)'),
      'report.propositions_max': t('Propositions de report au plus par réservation (tous statuts)'),
      'moderation.signalements_par_jour': t('Signalements par personne et par jour'),
      'messagerie.messages_par_minute': t('Messages qu’une personne peut envoyer par minute'),
      'litiges.delai_ouverture_jours': t('Délai pour ouvrir un litige après la prestation (jours)'),
      'donnees.echeance_jours': t('Échéance interne de traitement d’une demande sur les données (jours)'),
      'session.inactivite_minutes': t('Déconnexion après inactivité sur le site (minutes)'),
      'session.inactivite_equipe_minutes': t('Déconnexion après inactivité dans l’espace d’administration (minutes)'),
      'session.duree_max_jours': t('Durée maximale d’une session sur le site (jours)'),
      'supervision.seuil_erreurs_heure': t('Erreurs en une heure au-delà desquelles l’équipe est alertée'),
      'compte.sms_actif': t('Changement de numéro par SMS (1 : proposé, 0 : masqué)'),
      'conservation.notifications_mois': t('Conservation des notifications (mois)'),
      'conservation.signalements_annees': t('Conservation des signalements traités (années)'),
      'conservation.litiges_annees': t('Conservation des litiges clos (années)'),
      'conservation.demandes_donnees_annees': t('Conservation des demandes sur les données traitées (années)'),
      'conservation.historique_telephone_mois': t('Conservation de l’historique des numéros de téléphone (mois)'),
    })[cle] ?? defaut;

  return (
    <Garde permission="settings.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Paramètres')}</h1>
          <p className="secondaire">{t('Règles de fonctionnement appliquées par la base de données. Toute modification est motivée et inscrite au journal.')}</p>
          {peut('settings.write') ? null : <p className="tertiaire">{t('Lecture seule : seul un Super Admin modifie les paramètres.')}</p>}
        </div>
      </div>
      <Charge {...lecture}>
        {(liste) => (
          <>
            {Object.keys(sections).map((section) => {
              const items = liste.filter((p) => p.section === section);
              if (!items.length) return null;
              return (
                <section key={section} className="carte pile">
                  <h2>{sections[section]}</h2>
                  {items.map((p) => (
                    <form
                      key={p.cle}
                      className="ligne entre"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const brut = (saisies[p.cle] ?? String(p.valeur)).trim();
                        const saisie = valeurParametre(p.minimum, p.maximum).safeParse(brut ? Number(brut) : Number.NaN);
                        if (!saisie.success) return setErreurs({ ...erreurs, [p.cle]: t(saisie.error.issues[0].message) });
                        setErreurs({ ...erreurs, [p.cle]: '' });
                        setCible({ p, valeur: saisie.data });
                      }}
                    >
                      <label className="champ" style={{ flex: 1, minWidth: 240 }}>
                        {libelle(p.cle, p.libelle)}
                        <input
                          className="saisie"
                          type="number"
                          min={p.minimum ?? undefined}
                          max={p.maximum ?? undefined}
                          disabled={!peut('settings.write')}
                          value={saisies[p.cle] ?? String(p.valeur)}
                          onChange={(e) => setSaisies({ ...saisies, [p.cle]: e.target.value })}
                          aria-invalid={erreurs[p.cle] ? true : undefined}
                        />
                        {erreurs[p.cle] ? (
                          <span className="erreur" role="alert">
                            {erreurs[p.cle]}
                          </span>
                        ) : null}
                        <span className="tertiaire">
                          {t('Entre {min} et {max}', { min: p.minimum ?? '—', max: p.maximum ?? '—' })}
                          {p.maj_par ? ` · ${t('modifié par {nom} le {date}', { nom: p.maj_par, date: o.dateHeure(p.maj_le) })}` : ''}
                        </span>
                      </label>
                      {peut('settings.write') ? (
                        <button className="bouton vide petit" disabled={(saisies[p.cle] ?? String(p.valeur)) === String(p.valeur)}>
                          {t('Enregistrer')}
                        </button>
                      ) : null}
                    </form>
                  ))}
                </section>
              );
            })}
            <section className="carte">
              <h2>{t('Non paramétrable ici')}</h2>
              <ul className="petit secondaire" style={{ margin: 0, paddingLeft: 18 }}>
                <li>{t('Paiements et commissions : pas encore intégrés.')}</li>
                <li>{t('Langues (français, anglais) et zones : voir Zones et le catalogue.')}</li>
                <li>{t('Politique de mot de passe, durée des sessions, captcha : tableau de bord Supabase (Authentication).')}</li>
                <li>{t('Notifications : envoyées par les règles de la plateforme ; suivi dans Notifications.')}</li>
              </ul>
            </section>
          </>
        )}
      </Charge>
      {cible ? (
        <Confirmation
          ouverte
          titre={t('Modifier ce paramètre ?')}
          texte={t('« {nom} » passe de {avant} à {apres}. La règle s’applique immédiatement aux nouvelles opérations.', {
            nom: libelle(cible.p.cle, cible.p.libelle),
            avant: String(cible.p.valeur),
            apres: String(cible.valeur),
          })}
          libelleConfirmer={t('Modifier')}
          raison="obligatoire"
          fermer={() => setCible(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_modifier_parametre', { cle: cible.p.cle, valeur: cible.valeur, raison });
            if (error) return error.hint === 'hors_limites' ? t('Valeur hors limites.') : messageErreur(o, error);
            setSaisies((s) => {
              const n = { ...s };
              delete n[cible.p.cle];
              return n;
            });
            lecture.recharger();
            toast(t('Paramètre modifié'));
            return null;
          }}
        />
      ) : null}
    </Garde>
  );
}
