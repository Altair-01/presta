'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import type { Probleme as TypeProbleme } from '../_lib/rpc';
import { usePeut } from '../_lib/contexte';

/** Lignes grises le temps du chargement : la mise en page ne saute pas. */
export function Squelette({ lignes = 6 }: { lignes?: number }) {
  const { t } = useOutils();
  return (
    <div className="squelette" role="status" aria-live="polite">
      <span className="visuellement-cache">{t('Chargement…')}</span>
      {Array.from({ length: lignes }, (_, i) => (
        <span key={i} className="squelette-ligne" />
      ))}
    </div>
  );
}

export function Vide({ titre, texte, action }: { titre: string; texte?: string; action?: ReactNode }) {
  return (
    <div className="vide">
      <h2>{titre}</h2>
      {texte ? <p>{texte}</p> : null}
      {action}
    </div>
  );
}

/** Problème d'un appel : message compréhensible et, si utile, « Réessayer ». */
export function Probleme({ type, reessayer }: { type: TypeProbleme; reessayer?: () => void }) {
  const { t } = useOutils();
  const contenu = {
    refuse: { titre: t('Accès refusé'), texte: t('Votre rôle ne donne pas accès à cette partie de l’administration.') },
    introuvable: { titre: t('Introuvable'), texte: t('Cet élément n’existe pas ou a été supprimé.') },
    reseau: { titre: t('Connexion perdue'), texte: t('Vérifiez votre connexion, puis réessayez.') },
    erreur: { titre: t('Une erreur est survenue'), texte: t('Réessayez dans un instant. Si le problème persiste, prévenez l’équipe technique.') },
  }[type];
  return (
    <div className="vide" role="alert">
      <h2>{contenu.titre}</h2>
      <p>{contenu.texte}</p>
      {type === 'reseau' || type === 'erreur' ? (
        reessayer ? (
          <button className="bouton vide petit" onClick={reessayer}>
            {t('Réessayer')}
          </button>
        ) : null
      ) : (
        <Link className="bouton vide petit" href="/admin">
          {t('Retour au tableau de bord')}
        </Link>
      )}
    </div>
  );
}

/** Contenu réservé à une permission ; sinon l'état « accès refusé ». */
export function Garde({ permission, children }: { permission: string | string[]; children: ReactNode }) {
  const peut = usePeut();
  const autorise = (Array.isArray(permission) ? permission : [permission]).some(peut);
  return autorise ? <>{children}</> : <Probleme type="refuse" />;
}

/** Données, chargement ou problème, dans cet ordre de priorité. */
export function Charge<T>({
  donnees,
  erreur,
  chargement,
  recharger,
  lignes,
  children,
}: {
  donnees: T | null;
  erreur: TypeProbleme | null;
  chargement: boolean;
  recharger: () => void;
  lignes?: number;
  children: (d: T) => ReactNode;
}) {
  if (erreur && !donnees) return <Probleme type={erreur} reessayer={recharger} />;
  if (!donnees) return chargement ? <Squelette lignes={lignes} /> : null;
  return (
    <div className={chargement ? 'recharge' : undefined} aria-busy={chargement}>
      {erreur ? (
        <p className="bandeau-erreur" role="alert">
          <ErreurPartielle type={erreur} reessayer={recharger} />
        </p>
      ) : null}
      {children(donnees)}
    </div>
  );
}

/** Des données déjà affichées, mais la mise à jour a échoué. */
function ErreurPartielle({ type, reessayer }: { type: TypeProbleme; reessayer: () => void }) {
  const { t } = useOutils();
  return (
    <>
      {type === 'reseau' ? t('Connexion perdue : ces données ne sont peut-être plus à jour.') : t('La mise à jour a échoué : ces données ne sont peut-être plus à jour.')}{' '}
      <button className="bouton discret" onClick={reessayer}>
        {t('Réessayer')}
      </button>
    </>
  );
}
