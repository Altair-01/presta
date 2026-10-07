import type { Metadata } from 'next';
import Link from 'next/link';
import { LANGUES } from '@presta/i18n';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { BoutonDeconnexion } from './BoutonDeconnexion';
import { ChoixLangue } from './ChoixLangue';
import { SuppressionCompte } from './SuppressionCompte';
import { NomCompte } from './NomCompte';
import { AdresseCompte } from './AdresseCompte';
import { Appareils } from './Appareils';
import { Blocages } from './Blocages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Mon compte') };
}

export default async function Compte({ searchParams }: { searchParams: Promise<{ adresse?: string }> }) {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/compte');
  const [t, langue, { adresse }] = await Promise.all([tServeur(), langueServeur(), searchParams]);
  const role = { client: t('Client'), prestataire: t('Prestataire'), admin: t('Équipe Presta Konnect') }[moi.role];

  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{moi.nom ?? t('Mon compte')}</h1>
        <p className="secondaire">{[role, moi.email].filter(Boolean).join(' · ')}</p>
      </div>

      {moi.role === 'prestataire' ? (
        <section className="pile">
          <span className="titre-section">{t('Espace prestataire')}</span>
          <Link className="rangee" href="/espace/fiche">{t('Ma fiche')}</Link>
          <Link className="rangee" href="/espace/verification">{t('Vérification')}</Link>
          <Link className="rangee" href="/espace/prestations">{t('Mes prestations')}</Link>
          <Link className="rangee" href="/espace/disponibilites">{t('Mes disponibilités')}</Link>
        </section>
      ) : null}
      {moi.equipe ? (
        <section className="pile">
          <span className="titre-section">{t('Équipe')}</span>
          <Link className="rangee" href="/admin">{t('Espace administrateur')}</Link>
        </section>
      ) : null}

      <section className="pile">
        <span className="titre-section">{t('Compte')}</span>
        <NomCompte id={moi.id} nom={moi.nom} />
        <AdresseCompte email={moi.email} nouvelle={moi.nouvelleAdresse} confirmee={adresse === 'confirmee'} />
        <Link className="rangee" href="/favoris">{t('Mes favoris')}</Link>
        <Link className="rangee" href="/litiges">{t('Mes litiges')}</Link>
        <Link className="rangee" href="/notifications">{t('Notifications')}</Link>
        <Link className="rangee" href="/mot-de-passe-oublie?retour=%2Fcompte">{t('Mot de passe')}</Link>
      </section>

      <section className="pile">
        <span className="titre-section">{t('Langue')}</span>
        <ChoixLangue langues={LANGUES} courante={langue} />
      </section>

      <Appareils />

      <Blocages moi={moi} />

      <section className="carte pile">
        <strong>{t('Supprimer mon compte')}</strong>
        <p className="secondaire petit">
          {t('Vos coordonnées, votre fiche, vos photos et vos favoris sont effacés. Les réservations passées restent visibles par l’autre partie, sous « Compte supprimé ».')}
        </p>
        <p className="tertiaire petit">{t('Les réservations en cours doivent d’abord être soldées ou annulées.')}</p>
        <SuppressionCompte
          textes={{
            bouton: t('Supprimer mon compte'),
            confirmation: t('Supprimer votre compte ? Vos coordonnées, votre fiche, vos photos et vos favoris seront effacés. Les réservations passées restent visibles par l’autre partie, sous « Compte supprimé ». C’est définitif.'),
            enCours: t('Une réservation est en cours. Annulez-la ou attendez qu’elle soit passée, puis réessayez.'),
            erreur: t('Suppression impossible pour le moment. Vérifiez votre connexion et réessayez.'),
          }}
        />
      </section>

      <BoutonDeconnexion
        libelle={t('Se déconnecter')}
        libellePartout={t('Déconnecter tous les appareils')}
        confirmation={t('Votre compte sera fermé sur ce téléphone et sur tous les autres. Il faudra vous reconnecter partout.')}
      />
    </div>
  );
}
