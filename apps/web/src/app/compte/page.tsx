import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LANGUES } from '@presta/i18n';
import { moiServeur } from '@/lib/session-serveur';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { BoutonDeconnexion } from './BoutonDeconnexion';
import { ChoixLangue } from './ChoixLangue';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Mon compte') };
}

export default async function Compte() {
  const moi = await moiServeur();
  if (!moi) redirect('/connexion?retour=/compte');
  const [t, langue] = await Promise.all([tServeur(), langueServeur()]);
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
      {moi.role === 'admin' ? (
        <section className="pile">
          <span className="titre-section">{t('Équipe')}</span>
          <Link className="rangee" href="/equipe/verifications">{t('Dossiers à examiner')}</Link>
        </section>
      ) : null}

      <section className="pile">
        <span className="titre-section">{t('Compte')}</span>
        <Link className="rangee" href="/favoris">{t('Mes favoris')}</Link>
        <Link className="rangee" href="/notifications">{t('Notifications')}</Link>
        <Link className="rangee" href="/mot-de-passe-oublie">{t('Mot de passe')}</Link>
      </section>

      <section className="pile">
        <span className="titre-section">{t('Langue')}</span>
        <ChoixLangue langues={LANGUES} courante={langue} />
      </section>

      <section className="carte">
        <strong>{t('Supprimer mon compte')}</strong>
        <p className="secondaire petit">
          {t('Écrivez à l’équipe depuis l’adresse du compte{adresse}. Vos réservations passées sont conservées le temps imposé par la loi, puis effacées.', {
            adresse: moi.email ? ` (${moi.email})` : '',
          })}
        </p>
      </section>

      <BoutonDeconnexion
        libelle={t('Se déconnecter')}
        libellePartout={t('Déconnecter tous les appareils')}
        confirmation={t('Votre compte sera fermé sur ce téléphone et sur tous les autres. Il faudra vous reconnecter partout.')}
      />
    </div>
  );
}
