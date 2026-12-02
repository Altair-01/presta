'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  adresseTexteJuridique,
  ajouterNote,
  avecDateConfirmee,
  echeanceAnnonce,
  noteDefinitive,
  viderFile,
  texteAnnonce,
  VERSION_PRECEDENTE,
  type AnnonceAffichee,
  type EvenementAnnonce,
  type NoteAnnonce,
  type ResultatNote,
} from '@presta/schemas';
import { useFormats, useLangue, useT } from './Langue';

/** Résultat de la note, et la date d'effet que le serveur en tire (présentation enregistrée). */
async function noter(note: NoteAnnonce): Promise<{ resultat: ResultatNote; date: string | null }> {
  try {
    // Client chargé à la demande, seulement pour un compte qui a une annonce à voir.
    const { supabaseNavigateur } = await import('@/lib/supabase/client');
    const { data, error } = await supabaseNavigateur().rpc('noter_annonce_conditions', {
      v: note.version,
      evenement: note.evenement,
      canal: 'site',
      // Le serveur refuse une note qui ne vient pas du compte de la session (changement de
      // compte dans un autre onglet, file hors ligne).
      pour: note.profil,
    });
    if (!error) return { resultat: 'ok', date: typeof data === 'string' ? data : null };
    return { resultat: noteDefinitive(error) ? 'definitive' : 'reessayer', date: null };
  } catch {
    return { resultat: 'reessayer', date: null };
  }
}

/**
 * Annonce d'une nouvelle version des textes (06/11/2026, docs/legal/annonce-0.5.md), en tête des
 * pages d'un compte concerné. Notée « présentée » seulement quand elle est vue : onglet visible
 * (`document.visibilityState`) et au moins la moitié du bandeau à l'écran ; la refermer la note
 * « fermée ». Ni l'un ni l'autre n'est une acceptation : rien n'écrit la version acceptée du
 * compte. Les notes portent le compte (`profil`) ; le layout remonte le composant à chaque
 * changement de compte (`key`). Hors ligne, la note attend le retour du réseau (en mémoire).
 */
export function AnnonceConditions({ annonce, profil }: { annonce: AnnonceAffichee | null; profil: string | null }) {
  const t = useT();
  const langue = useLangue();
  const { locale } = useFormats();
  const [fermee, setFermee] = useState(false);
  // Date d'effet rendue par la note : seule date calendaire annoncée pour un délai relatif.
  const [confirmee, setConfirmee] = useState<{ version: string; date: string | null } | null>(null);
  const attente = useRef<NoteAnnonce[]>([]);
  const envoiEnCours = useRef(false);
  const presentee = useRef(false);
  const section = useRef<HTMLElement>(null);
  // Composant démonté (changement de compte : `key`) : un envoi encore en vol s'arrête après la
  // note en cours ; rien de ce compte ne part plus sous la session suivante.
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  const vider = useCallback(async () => {
    if (envoiEnCours.current) return;
    envoiEnCours.current = true;
    try {
      // File relue à chaque tour : une note ajoutée pendant l'envoi part à la suite (R33-1).
      await viderFile({
        lire: () => attente.current,
        ecrire: (file) => {
          attente.current = file;
        },
        compte: () => (monte.current ? profil : null),
        noter: async (note) => {
          const { resultat, date } = await noter(note);
          if (resultat === 'ok' && monte.current && note.profil === profil) setConfirmee({ version: note.version, date });
          return resultat;
        },
      });
    } finally {
      envoiEnCours.current = false;
    }
  }, [profil]);

  const envoyer = useCallback(
    (evenement: EvenementAnnonce) => {
      if (!annonce || !profil) return;
      attente.current = ajouterNote(attente.current, { profil, version: annonce.version, evenement });
      void vider();
    },
    [annonce, profil, vider],
  );

  useEffect(() => {
    const reprise = () => void vider();
    addEventListener('online', reprise);
    return () => removeEventListener('online', reprise);
  }, [vider]);

  // Présentation réelle : page visible et bandeau à l'écran, une seule fois.
  useEffect(() => {
    const el = section.current;
    if (!annonce || !profil || fermee || !el || presentee.current) return;
    let aLEcran = typeof IntersectionObserver === 'undefined';
    const essayer = () => {
      if (presentee.current || !aLEcran || document.visibilityState !== 'visible') return;
      presentee.current = true;
      envoyer('presentee');
    };
    const observateur =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entree]) => {
              aLEcran = !!entree && entree.intersectionRatio >= 0.5;
              essayer();
            },
            { threshold: [0, 0.5, 1] },
          );
    observateur?.observe(el);
    document.addEventListener('visibilitychange', essayer);
    essayer();
    return () => {
      observateur?.disconnect();
      document.removeEventListener('visibilitychange', essayer);
    };
  }, [annonce, profil, fermee, envoyer]);

  if (!annonce || fermee) return null;
  const { titre, corps } = texteAnnonce(annonce, langue);
  const echeance = echeanceAnnonce(confirmee?.version === annonce.version ? avecDateConfirmee(annonce, confirmee.date) : annonce);
  const dateEffet =
    echeance.genre === 'date'
      ? new Date(`${echeance.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
      : null;

  return (
    <section ref={section} className="annonce-conditions" aria-labelledby="annonce-conditions-titre" data-version={annonce.version}>
      <div className="annonce-conditions-texte">
        <h2 id="annonce-conditions-titre">{titre}</h2>
        <p>{corps}</p>
        <p className="annonce-conditions-date">
          {dateEffet
            ? t('Version {version}, en vigueur pour votre compte le {date}.', { version: annonce.version, date: dateEffet })
            : echeance.genre === 'delai'
              ? echeance.jours > 1
                ? t('Version {version}, en vigueur pour votre compte {jours} jours après la première présentation de cette annonce.', { version: annonce.version, jours: echeance.jours })
                : t('Version {version}, en vigueur pour votre compte {jours} jour après la première présentation de cette annonce.', { version: annonce.version, jours: echeance.jours })
              : t('Version {version} : la date d’entrée en vigueur pour votre compte vous sera communiquée.', { version: annonce.version })}
        </p>
        <nav aria-label={t('Textes de la version {version}', { version: annonce.version })} className="annonce-conditions-liens">
          <Link className="lien" href={adresseTexteJuridique('', 'conditions', langue)}>{t('Conditions')}</Link>
          <Link className="lien" href={adresseTexteJuridique('', 'confidentialite', langue)}>{t('Confidentialité')}</Link>
          <Link className="lien" href={adresseTexteJuridique('', 'cookies', langue)}>{t('Détail des cookies')}</Link>
          <Link className="lien" href={adresseTexteJuridique('', 'mentions-legales', langue)}>{t('Mentions légales')}</Link>
          <Link className="lien" href={adresseTexteJuridique('', 'conditions', langue, VERSION_PRECEDENTE)}>
            {t('Version précédente : {version}', { version: VERSION_PRECEDENTE })}
          </Link>
        </nav>
      </div>
      <button
        type="button"
        className="bouton vide"
        onClick={() => {
          setFermee(true);
          envoyer('fermee');
        }}
      >
        {t('Fermer')}
      </button>
    </section>
  );
}
