import type { Metadata } from 'next';
import Link from 'next/link';
import { LANGUES } from '@presta/i18n';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { BoutonDeconnexion } from './BoutonDeconnexion';
import { ChoixLangue } from './ChoixLangue';
import { SuppressionCompte } from './SuppressionCompte';
import { completionProfil } from '@presta/schemas';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { BanniereProfil, PhotoProfil } from './ImagesProfil';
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
  const supabase = await supabaseServeur();
  const [{ data: profil }, { data: contact }, { data: fiche }, { data: sms }] = await Promise.all([
    supabase.from('profils').select('prenom, nom, nom_affichage, bio, ville, avatar_url, banniere_url, statut_compte').eq('id', moi.id).maybeSingle(),
    supabase.from('profils_contact').select('telephone, telephone_verifie_le').eq('profil_id', moi.id).maybeSingle(),
    moi.role === 'prestataire'
      ? supabase.from('prestataires').select('verifie').eq('profil_id', moi.id).maybeSingle()
      : Promise.resolve({ data: null }),
    // Changement de numéro proposé seulement avec un fournisseur SMS actif (paramètre de l'équipe).
    supabase.rpc('parametre_entier', { cle: 'compte.sms_actif', defaut: 0 }),
  ]);
  const smsActif = sms === 1;
  const completion = completionProfil({
    ...profil,
    telephone_verifie: smsActif ? !!contact?.telephone_verifie_le : undefined,
    prestataire: moi.role === 'prestataire' ? { fiche: !!fiche, verifiee: !!fiche?.verifie } : null,
  });
  const nom = moi.nom ?? t('Mon compte');

  return (
    <div className="page etroite">
      <section className="carte profil-tete">
        <BanniereProfil url={profil?.banniere_url} />
        <div className="profil-tete-corps pile">
          <PhotoProfil url={profil?.avatar_url} nom={nom} />
          <div>
            <h1>{profil?.nom_affichage || nom}</h1>
            {profil?.nom_affichage && moi.nom ? <p className="secondaire">{moi.nom}</p> : null}
            <p className="secondaire petit">{[role, profil?.ville, moi.email].filter(Boolean).join(' · ')}</p>
            {profil && profil.statut_compte !== 'actif' ? (
              <p className="erreur petit">{profil.statut_compte === 'suspendu' ? t('Compte suspendu') : t('Compte bloqué')}</p>
            ) : null}
          </div>
          {profil?.bio ? <p className="bio-profil">{profil.bio}</p> : null}
          {completion.pourcentage < 100 ? (
            <div className="pile" style={{ gap: 6 }}>
              <strong className="petit chiffres">{t('Profil complété à {n} %', { n: completion.pourcentage })}</strong>
              <div
                className="jauge"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion.pourcentage}
                aria-label={t('Profil complété à {n} %', { n: completion.pourcentage })}
              >
                <span style={{ width: `${completion.pourcentage}%` }} />
              </div>
              <p className="tertiaire petit">{t('À compléter : {liste}', { liste: completion.manque.map((m) => t(m)).join(', ') })}</p>
            </div>
          ) : null}
          <div className="ligne">
            <Link className="bouton vide" href="/compte/profil">
              {t('Modifier mon profil')}
            </Link>
          </div>
        </div>
      </section>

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
        <Link className="rangee" href="/compte/telephone">
          <span className="plein">{t('Téléphone portable')}</span>
          <span className="secondaire">
            {contact?.telephone
              ? contact.telephone_verifie_le || !smsActif
                ? contact.telephone
                : t('À vérifier')
              : t('À renseigner')}
          </span>
        </Link>
        <AdresseCompte email={moi.email} nouvelle={moi.nouvelleAdresse} confirmee={adresse === 'confirmee'} />
        <Link className="rangee" href="/favoris">{t('Mes favoris')}</Link>
        <Link className="rangee" href="/litiges">{t('Mes litiges')}</Link>
        <Link className="rangee" href="/notifications">{t('Notifications')}</Link>
        <Link className="rangee" href="/mot-de-passe-oublie?retour=%2Fcompte">{t('Mot de passe')}</Link>
        <Link className="rangee" href="/compte/donnees">{t('Mes données')}</Link>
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
