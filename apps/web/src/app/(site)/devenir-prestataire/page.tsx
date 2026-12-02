import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';
import { metadonnees } from '@/lib/seo';
import { langueServeur } from '@/lib/langue-serveur';
import { Illustration } from './Illustration';
import s from './devenir.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const [t, langue] = await Promise.all([tServeur(), langueServeur()]);
  return metadonnees({
    langue,
    fr: '/devenir-prestataire',
    sansJumeau: true,
    titre: t('Devenir prestataire'),
    description: t('Vous êtes prestataire au Sénégal ? Créez votre fiche gratuitement, faites vérifier votre identité et recevez des demandes de réservation de clients de votre région.'),
  });
}

/** Pour les professionnels : ce qu'ils y gagnent, comment se passe l'inscription, ce qui est contrôlé. */
export default async function DevenirPrestataire() {
  const [o, moi, supabase] = await Promise.all([outilsServeur(), moiServeur(), supabaseServeur()]);
  const { t } = o;
  const { data: delai } = await supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 });
  const heures = typeof delai === 'number' ? delai : 48;

  // Une ligne par étape ; le détail vit dans « Bon à savoir », replié (audit UX du 05/10/2026).
  const etapes: [string, string][] = [
    [t('Créez votre compte prestataire'), t('Avec votre adresse e-mail.')],
    [t('Remplissez votre fiche'), t('Métier, zones, tarif indicatif et photos de vos réalisations.')],
    [t('Ajoutez vos prestations et vos disponibilités'), t('Prix, durée, options, et les jours où l’on peut vous réserver.')],
    [t('Envoyez votre dossier de vérification'), t('Pièce d’identité recto verso et photo de vous avec la pièce ; NINEA ou registre si vous en avez.')],
    [t('L’équipe contrôle, puis publie votre fiche'), t('Avec le badge vérifié. Vous avez ensuite {heures} heures pour répondre aux demandes.', { heures })],
  ];
  const questions: [string, string][] = [
    [t('Qui voit mes pièces d’identité ?'), t('Vos pièces d’identité ne sont vues que par l’équipe Presta Konnect, jamais par les clients.')],
    [t('Et si je modifie ma fiche ?'), t('Le badge tombe si le nom, le métier ou la région de la fiche change, le temps d’un nouveau contrôle.')],
    [t('Et si mon dossier est incomplet ?'), t('Si le dossier est incomplet, l’équipe vous dit quoi corriger ; vous le renvoyez depuis votre espace.')],
    [t('Comment suis-je payé ?'), t('Aucun paiement ne passe encore par Presta Konnect : le client vous règle directement, selon ce que vous avez convenu.')],
  ];
  const appel =
    moi?.role === 'prestataire' ? (
      <div className="ligne">
        <Link className="bouton plein" href="/espace">
          {t('Mon espace prestataire')}
        </Link>
      </div>
    ) : moi ? (
      <p className="tertiaire">{t('Votre compte actuel est un compte client. Pour proposer vos services, créez un compte prestataire avec une autre adresse e-mail.')}</p>
    ) : (
      <div className="ligne">
        <Link className="bouton plein" href="/inscription?profil=prestataire">
          {t('Créer mon compte prestataire')}
        </Link>
        <Link className="bouton vide" href="/connexion?retour=%2Fespace">
          {t('J’ai déjà un compte')}
        </Link>
      </div>
    );

  return (
    <div className="page etroite">
      <div className={s.tete}>
        <div className={s.propos}>
          <div className="pile">
            <p className="titre-section">{t('Pour les professionnels')}</p>
            <h1>{t('Devenir prestataire')}</h1>
            <p className="secondaire">{t('Montrez votre travail, tenez votre calendrier, recevez des demandes précises.')}</p>
          </div>
          {appel}
        </div>
        <Illustration className={s.illustration} />
      </div>

      <section className="carte pile">
        <h2>{t('Comment ça se passe')}</h2>
        <ol className={s.parcours}>
          {etapes.map(([titre, texte]) => (
            <li key={titre}>
              <strong>{titre}</strong>
              <p className="secondaire">
                {texte}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="pile">
        <h2>{t('Bon à savoir')}</h2>
        {questions.map(([question, reponse]) => (
          <details key={question} className="carte question">
            <summary>{question}</summary>
            <p className="secondaire">{reponse}</p>
          </details>
        ))}
      </section>

      {/* L'action revient après les questions ; l'explication pour un compte client, une fois suffit. */}
      {moi && moi.role !== 'prestataire' ? null : appel}
    </div>
  );
}
