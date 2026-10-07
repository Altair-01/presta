'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useOutils } from '@/components/Langue';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { appeler, probleme } from '../_lib/rpc';
import { usePeut } from '../_lib/contexte';
import { libelleAction, libelleResultat, libelleStatutCompte, libelleVerification } from '../_lib/libelles';
import { Confirmation } from './Confirmation';
import { Icone } from './Icone';

export function StatutCompte({ statut }: { statut: string }) {
  const o = useOutils();
  return <span className={`statut ${statut}`}>{libelleStatutCompte(o, statut)}</span>;
}

export function StatutVerification({ statut, verifie }: { statut: string | null; verifie?: boolean }) {
  const o = useOutils();
  if (verifie) return <span className="verifie">✓ {o.t('Vérifié')}</span>;
  return <span className={`statut ${statut ?? 'aucune'}`}>{libelleVerification(o, statut)}</span>;
}

export function Retour({ href, libelle }: { href: string; libelle: string }) {
  return (
    <Link className="fil-ariane" href={href}>
      <Icone nom="retour" taille={16} />
      {libelle}
    </Link>
  );
}

export type EntreeJournal = { id: number; le: string; action: string; acteur: string | null; raison: string | null; resultat: string };

/** Historique administratif d'une ressource, tiré du journal d'audit. */
export function Chronologie({ entrees }: { entrees: EntreeJournal[] }) {
  const o = useOutils();
  const { t } = o;
  if (entrees.length === 0) return <p className="secondaire">{t('Aucune action de l’équipe pour l’instant.')}</p>;
  return (
    <ol className="chronologie">
      {entrees.map((e) => (
        <li key={e.id}>
          <strong>{libelleAction(o, e.action)}</strong>
          <span className="tertiaire">
            {o.dateHeure(e.le)} · {e.acteur ?? t('Système')}
            {e.resultat !== 'succes' ? ` · ${libelleResultat(o, e.resultat)}` : ''}
          </span>
          {e.raison ? <span className="secondaire petit">« {e.raison} »</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** Message lisible pour un refus métier renvoyé par la base. */
export function messageErreur(o: ReturnType<typeof useOutils>, erreur: { code?: string; hint?: string; message?: string } | string | null): string {
  const { t } = o;
  const hint = typeof erreur === 'string' ? erreur : erreur?.hint;
  const connus: Record<string, string> = {
    permission_refusee: t('Votre rôle ne permet pas cette action.'),
    soi_meme: t('Cette action n’est pas possible sur votre propre compte.'),
    raison_requise: t('Indiquez une raison (5 caractères au moins) : elle est conservée au journal.'),
    debloquer_dabord: t('Ce compte est bloqué : débloquez-le d’abord.'),
    deja_close: t('Cette réservation est déjà close.'),
    dernier_super_admin: t('L’équipe doit garder au moins un Super Admin.'),
    compte_introuvable: t('Aucun compte n’existe pour cette adresse.'),
    deja_membre: t('Cette personne fait déjà partie de l’équipe.'),
    rien_a_examiner: t('Ce dossier n’est plus en attente d’examen.'),
    motif_requis: t('Indiquez au prestataire ce qu’il doit corriger.'),
    pas_bloque: t('Ce compte n’est pas bloqué.'),
    introuvable: t('Introuvable : l’élément a peut-être été supprimé.'),
    second_facteur: t('Validez d’abord votre second facteur : rechargez la page.'),
  };
  if (hint && connus[hint]) return connus[hint];
  if (typeof erreur !== 'string' && probleme(erreur) === 'reseau') return t('Connexion perdue. Réessayez.');
  return t('L’action n’a pas abouti. Réessayez.');
}

type Action = 'suspendre' | 'reactiver' | 'bloquer' | 'debloquer';

/**
 * Suspendre, réactiver, bloquer, débloquer un compte. La permission dépend
 * du compte (prestataire ou non) ; la base tranche de toute façon.
 */
export function ActionsCompte({
  personne,
  statut,
  prestataire,
  apres,
}: {
  personne: string;
  statut: string;
  prestataire: boolean;
  apres: () => void;
}) {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const [action, setAction] = useState<Action | null>(null);
  if (!peut(prestataire ? 'providers.suspend' : 'users.write')) return null;

  async function executer(raison: string): Promise<string | null> {
    if (action === 'suspendre' || action === 'reactiver') {
      const { error } = await appeler('admin_changer_statut_compte', {
        personne,
        statut: action === 'suspendre' ? 'suspendu' : 'actif',
        raison,
      });
      if (error) return messageErreur(o, error);
    } else if (action) {
      const { error } = await supabaseNavigateur().functions.invoke('admin-actions', {
        body: { action, personne, raison },
      });
      if (error) {
        const corps = error instanceof FunctionsHttpError ? await (error.context as Response).json().catch(() => null) : null;
        return messageErreur(o, (corps as { erreur?: string } | null)?.erreur ?? null);
      }
    }
    apres();
    return null;
  }

  const textes: Record<Action, { titre: string; texte: string; bouton: string; danger: boolean; raison: 'obligatoire' | 'facultative' }> = {
    suspendre: {
      titre: prestataire ? t('Suspendre ce prestataire ?') : t('Suspendre ce compte ?'),
      texte: prestataire
        ? t('Sa fiche disparaît de la recherche et il ne peut plus recevoir de nouvelles demandes. Il peut encore se connecter. Les réservations en cours ne sont pas annulées.')
        : t('La personne ne peut plus envoyer de nouvelles demandes ni ouvrir de conversation. Elle peut encore se connecter.'),
      bouton: t('Suspendre'),
      danger: true,
      raison: 'obligatoire',
    },
    reactiver: { titre: t('Réactiver ce compte ?'), texte: t('Le compte retrouve un usage normal.'), bouton: t('Réactiver'), danger: false, raison: 'facultative' },
    bloquer: {
      titre: t('Bloquer ce compte ?'),
      texte: t('En plus de la suspension, la connexion est refusée et les sessions déjà ouvertes sont coupées aussitôt.'),
      bouton: t('Bloquer'),
      danger: true,
      raison: 'obligatoire',
    },
    debloquer: { titre: t('Débloquer ce compte ?'), texte: t('La connexion est de nouveau possible et le compte redevient actif.'), bouton: t('Débloquer'), danger: false, raison: 'facultative' },
  };

  return (
    <>
      <div className="ligne">
        {statut === 'actif' ? (
          <button className="bouton danger petit" onClick={() => setAction('suspendre')}>
            {t('Suspendre')}
          </button>
        ) : null}
        {statut === 'suspendu' ? (
          <button className="bouton vide petit" onClick={() => setAction('reactiver')}>
            {t('Réactiver')}
          </button>
        ) : null}
        {statut !== 'bloque' ? (
          <button className="bouton danger petit" onClick={() => setAction('bloquer')}>
            {t('Bloquer')}
          </button>
        ) : (
          <button className="bouton vide petit" onClick={() => setAction('debloquer')}>
            {t('Débloquer')}
          </button>
        )}
      </div>
      {action ? (
        <Confirmation
          ouverte
          titre={textes[action].titre}
          texte={textes[action].texte}
          libelleConfirmer={textes[action].bouton}
          danger={textes[action].danger}
          raison={textes[action].raison}
          executer={executer}
          fermer={() => setAction(null)}
        />
      ) : null}
    </>
  );
}
