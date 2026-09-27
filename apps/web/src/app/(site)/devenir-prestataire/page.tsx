import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Devenir prestataire') };
}

/** Pour les professionnels : ce qu'ils y gagnent, comment se passe l'inscription, ce qui est contrôlé. */
export default async function DevenirPrestataire() {
  const [o, moi, supabase] = await Promise.all([outilsServeur(), moiServeur(), supabaseServeur()]);
  const { t } = o;
  const { data: delai } = await supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 });
  const heures = typeof delai === 'number' ? delai : 48;

  const etapes: [string, string][] = [
    [t('Créez votre compte prestataire'), t('Avec votre adresse e-mail. Le profil « prestataire » se choisit à l’inscription.')],
    [t('Remplissez votre fiche'), t('Le nom de votre activité, votre métier, votre région et vos zones d’intervention, une présentation, un tarif indicatif et des photos de vos réalisations.')],
    [t('Ajoutez vos prestations et vos disponibilités'), t('Pour chaque prestation : son prix, sa durée et ses options. Vos disponibilités décident des créneaux qu’on peut vous demander.')],
    [t('Envoyez votre dossier de vérification'), t('Votre pièce d’identité (recto et verso) et une photo de vous avec la pièce ; si vous en avez, votre NINEA ou registre du commerce.')],
    [t('L’équipe contrôle, puis publie votre fiche'), t('Avec le badge vérifié. Vous recevez alors des demandes, auxquelles vous avez {heures} heures pour répondre.', { heures })],
  ];

  return (
    <div className="page etroite">
      <div className="pile">
        <p className="titre-section">{t('Pour les professionnels')}</p>
        <h1>{t('Devenir prestataire')}</h1>
        <p className="secondaire">{t('Une fiche qui montre votre travail, un calendrier que vous tenez vous-même, et des demandes précises plutôt que des appels au hasard. Les clients vous trouvent par métier, par quartier et par date.')}</p>
      </div>

      <section className="carte pile">
        <h2>{t('Comment ça se passe')}</h2>
        <ol className="pile" style={{ margin: 0, paddingLeft: 20 }}>
          {etapes.map(([titre, texte]) => (
            <li key={titre}>
              <strong>{titre}</strong>
              <p className="secondaire" style={{ margin: '4px 0 0' }}>
                {texte}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="carte pile">
        <h2>{t('Bon à savoir')}</h2>
        <ul className="pile" style={{ margin: 0, paddingLeft: 20 }}>
          <li>{t('Vos pièces d’identité ne sont vues que par l’équipe Presta Konnect, jamais par les clients.')}</li>
          <li>{t('Le badge tombe si le nom, le métier ou la région de la fiche change, le temps d’un nouveau contrôle.')}</li>
          <li>{t('Si le dossier est incomplet, l’équipe vous dit quoi corriger ; vous le renvoyez depuis votre espace.')}</li>
          <li>{t('Aucun paiement ne passe encore par Presta Konnect : le client vous règle directement, selon ce que vous avez convenu.')}</li>
        </ul>
      </section>

      {moi?.role === 'prestataire' ? (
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
      )}
    </div>
  );
}
