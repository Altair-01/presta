'use client';
import { evenement } from '@/lib/evenements';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useUtilisateur } from '@/lib/client/session';
import { useT } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

/** Favori, « Écrire » et bouton de réservation : ce qui demande un compte. */
export function ActionsFiche({
  prestataireId,
  proprietaireId,
  action,
  prestationUnique,
}: {
  prestataireId: string;
  proprietaireId: string;
  action: string;
  prestationUnique: string | null;
}) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const moi = useUtilisateur();
  const [favori, setFavori] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouverture, setOuverture] = useState(false);
  const supabase = supabaseNavigateur();

  useEffect(() => {
    if (!moi) return;
    supabase
      .from('favoris')
      .select('prestataire_id')
      .eq('profil_id', moi.id)
      .eq('prestataire_id', prestataireId)
      .maybeSingle()
      .then(({ data }) => setFavori(!!data));
  }, [moi, prestataireId, supabase]);

  const connexion = `/connexion?retour=${encodeURIComponent(`/prestataires/${prestataireId}`)}`;
  if (moi && moi.id === proprietaireId) {
    return (
      <Link className="bouton vide large" href="/espace/fiche">
        {t('Ma fiche')}
      </Link>
    );
  }

  async function basculerFavori() {
    if (!moi) return router.push(connexion);
    const avant = favori;
    setFavori(!avant);
    const { error } = avant
      ? await supabase.from('favoris').delete().eq('profil_id', moi.id).eq('prestataire_id', prestataireId)
      : await supabase.from('favoris').insert({ profil_id: moi.id, prestataire_id: prestataireId });
    if (error) {
      setFavori(avant);
      toast(t('Favori non enregistré. Vérifiez votre connexion.'), 'erreur');
    } else toast(avant ? t('Retiré de vos favoris') : t('Ajouté à vos favoris'));
  }

  async function ecrire() {
    if (!moi) return router.push(connexion);
    setOuverture(true);
    const { data, error } = await supabase.rpc('ouvrir_conversation', { prestataire: prestataireId });
    setOuverture(false);
    if (error || !data) {
      setErreur(
        error?.hint === 'trop_de_conversations'
          ? t('Vous avez ouvert beaucoup de conversations aujourd’hui. Réessayez demain.')
          : error?.hint === 'bloque' || error?.hint === 'prestataire_indisponible'
            ? t('Ce prestataire n’est pas joignable.')
            : t('Conversation indisponible. Vérifiez votre connexion.'),
      );
      return;
    }
    router.push(`/messages/${data}`);
  }

  const reserver = `/prestataires/${prestataireId}/reserver${prestationUnique ? `?prestation=${prestationUnique}` : ''}`;
  return (
    <div className="pile">
      <Link className="bouton plein large" href={moi ? reserver : `/connexion?retour=${encodeURIComponent(reserver)}`} onClick={() => evenement('clic_reserver', { connecte: Boolean(moi) })}>
        {action}
      </Link>
      <div className="ligne">
        <button type="button" className="bouton vide" style={{ flex: 1 }} onClick={ecrire} disabled={ouverture}>
          {t('Écrire')}
        </button>
        <button
          type="button"
          className="bouton vide"
          onClick={basculerFavori}
          aria-pressed={favori}
          aria-label={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
          title={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
        >
          <span aria-hidden="true" style={{ color: favori ? 'var(--laiton)' : undefined }}>
            {favori ? '♥' : '♡'}
          </span>
        </button>
      </div>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}

/**
 * Barre d'action fixe en bas de la fiche, sous 768 px (05/11/2026, revue design) :
 * le tarif dit ce qu'il est, et l'action est celle du panneau (même libellé,
 * même adresse, « Ma fiche » pour son titulaire). Le panneau reste dans la page,
 * avec « Écrire », le favori et « Signaler cette fiche ».
 *
 * Rien n'est masqué : la hauteur de la barre (zone sûre comprise) part dans
 * `--barre-fiche`, que la page ajoute à son bas et dont le bandeau des cookies
 * s'écarte ; avec celle de l'en-tête (`--entete-fiche`), elle borne aussi le
 * défilement vers le focus (R26-1 : une date atteinte par Tab restait sous la barre). Elle s'efface quand un champ a le focus (clavier ouvert) et, en CSS,
 * quand l'écran est trop bas (paysage, zoom fort) : l'action reste alors dans le panneau.
 */
export function BarreActionFiche({
  prestataireId,
  proprietaireId,
  action,
  prestationUnique,
  tarif,
}: {
  prestataireId: string;
  proprietaireId: string;
  action: string;
  prestationUnique: string | null;
  tarif: string;
}) {
  const t = useT();
  const moi = useUtilisateur();
  const barre = useRef<HTMLDivElement>(null);
  const [saisie, setSaisie] = useState(false);
  // O26-2 (lot 4) : quand l'action du panneau de la fiche est à l'écran, la barre s'efface,
  // pour qu'une seule action orange se montre à la fois. Sa place reste réservée : rien ne saute.
  const [doublon, setDoublon] = useState(false);

  useEffect(() => {
    const el = barre.current;
    if (!el) return;
    const racine = document.documentElement;
    const entete = document.querySelector<HTMLElement>('.entete');
    // Hauteurs de la barre et de l'en-tête collant : la page les réserve au défilement
    // (scroll-padding), pour qu'un élément atteint au clavier ne passe ni dessous ni dessus.
    const mesurer = () => {
      racine.style.setProperty('--barre-fiche', `${el.offsetHeight}px`);
      if (entete) racine.style.setProperty('--entete-fiche', `${entete.offsetHeight}px`);
    };
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    if (entete) observateur.observe(entete);
    return () => {
      observateur.disconnect();
      racine.style.removeProperty('--barre-fiche');
      racine.style.removeProperty('--entete-fiche');
    };
  }, [saisie]);

  useEffect(() => {
    const el = barre.current;
    const action = document.querySelector<HTMLElement>('.fiche-reservation .bouton.large');
    if (!el || !action) return;
    const entete = document.querySelector<HTMLElement>('.entete');
    // R29-3 : la barre ne se replie que si l'action du panneau est réellement utilisable — entière
    // entre le bas de l'en-tête collant et le haut de la place de la barre, et sans rien par-dessus
    // en son centre (bandeau, dialogue). « À moitié à l'écran » ne suffit pas : derrière l'en-tête,
    // elle n'est pas touchable. Ce critère ne dépend pas de l'état de la barre (sa place reste
    // réservée) : pas d'oscillation.
    const utilisable = () => {
      if (getComputedStyle(el).display === 'none') return false;
      const r = action.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const haut = Math.max(0, entete?.getBoundingClientRect().bottom ?? 0);
      const bas = window.innerHeight - el.offsetHeight;
      if (r.top < haut || r.bottom > bas) return false;
      const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(dessus && action.contains(dessus));
    };
    let image = 0;
    const evaluer = () => {
      image = 0;
      // Une action de la barre qui a le focus reste visible : on ne cache jamais ce qu'on utilise.
      setDoublon(!el.contains(document.activeElement) && utilisable());
    };
    const planifier = () => {
      if (!image) image = requestAnimationFrame(evaluer);
    };
    evaluer();
    window.addEventListener('scroll', planifier, { passive: true });
    window.addEventListener('resize', planifier);
    el.addEventListener('focusin', planifier);
    el.addEventListener('focusout', planifier);
    const taille = new ResizeObserver(planifier);
    taille.observe(document.body);
    return () => {
      if (image) cancelAnimationFrame(image);
      window.removeEventListener('scroll', planifier);
      window.removeEventListener('resize', planifier);
      el.removeEventListener('focusin', planifier);
      el.removeEventListener('focusout', planifier);
      taille.disconnect();
    };
  }, [saisie]);

  useEffect(() => {
    const champ = (x: EventTarget | null) =>
      x instanceof HTMLElement && (x.matches('input:not([type=radio]):not([type=checkbox]), textarea, select') || x.isContentEditable);
    const entree = (e: FocusEvent) => setSaisie(champ(e.target));
    const sortie = (e: FocusEvent) => setSaisie(champ(e.relatedTarget));
    document.addEventListener('focusin', entree);
    document.addEventListener('focusout', sortie);
    return () => {
      document.removeEventListener('focusin', entree);
      document.removeEventListener('focusout', sortie);
    };
  }, []);

  if (saisie) return null;
  const titulaire = Boolean(moi && moi.id === proprietaireId);
  const reserver = `/prestataires/${prestataireId}/reserver${prestationUnique ? `?prestation=${prestationUnique}` : ''}`;
  return (
    <div ref={barre} className={`barre-action-fiche${doublon ? ' masquee' : ''}`} role="region" aria-label={t('Réservation')}>
      <p className="barre-action-tarif">
        <span className="tertiaire petit">{t('Tarif indicatif')}</span>
        <strong className="chiffres">{tarif}</strong>
      </p>
      {titulaire ? (
        <Link className="bouton vide" href="/espace/fiche">
          {t('Ma fiche')}
        </Link>
      ) : (
        <Link
          className="bouton plein"
          href={moi ? reserver : `/connexion?retour=${encodeURIComponent(reserver)}`}
          onClick={() => evenement('clic_reserver', { connecte: Boolean(moi) })}
        >
          {action}
        </Link>
      )}
    </div>
  );
}
