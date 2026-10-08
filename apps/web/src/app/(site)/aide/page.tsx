import type { Metadata } from 'next';
import Link from 'next/link';
import { ADRESSE_CONTACT } from '@presta/schemas';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { outilsServeur } from '@/lib/langue-serveur';
import { lien, metadonnees } from '@/lib/seo';
import { ADRESSE_SITE } from '@/lib/indexation';
import { JsonLd } from '@/components/JsonLd';

export async function generateMetadata(): Promise<Metadata> {
  const o = await outilsServeur();
  return metadonnees({
    langue: o.langue,
    fr: '/aide',
    titre: o.t('Aide et questions fréquentes'),
    description: o.t('Réserver un prestataire, délai de réponse, paiement, vérification des profils, avis, litiges : les réponses aux questions les plus fréquentes sur Presta Konnect.'),
  });
}

/** Questions pratiques. Chaque réponse décrit ce que la plateforme fait réellement. */
export default async function Aide() {
  const [o, supabase] = await Promise.all([outilsServeur(), supabaseServeur()]);
  const { t } = o;
  const { data: delai } = await supabase.rpc('parametre_entier', { cle: 'reservation.delai_reponse_heures', defaut: 48 });
  const heures = typeof delai === 'number' ? delai : 48;

  const rubriques: { titre: string; questions: [string, React.ReactNode, string?][] }[] = [
    {
      titre: t('Chercher et réserver'),
      questions: [
        [t('Faut-il un compte pour chercher ?'), t('Non. La recherche, les métiers et les fiches se consultent sans compte. Il en faut un pour écrire à un prestataire ou demander une réservation.')],
        [t('Comment réserver ?'), t('Sur la fiche, choisissez une prestation, puis une date (et une heure si elle se réserve au créneau). Selon la prestation, la réservation est directe, attend l’accord du prestataire, ou passe par un devis.')],
        [t('Combien de temps pour une réponse ?'), t('Le prestataire a {heures} heures pour répondre. Passé ce délai, la demande est signalée à l’équipe, qui revient vers vous.', { heures })],
        [t('Comment se passe le paiement ?'), t('Aucun paiement ne passe encore par Presta Konnect : vous réglez le prestataire directement, selon ce que vous avez convenu ensemble.')],
        [t('Que veut dire « vérifié » ?'), t('L’équipe a contrôlé la pièce d’identité du prestataire et une photo de lui avec cette pièce, avant de publier sa fiche. Le badge tombe si le nom, le métier ou la région de la fiche change, le temps d’un nouveau contrôle.')],
        [t('Quand puis-je laisser un avis ?'), t('Une fois la prestation passée, depuis la réservation. Seul un client qui a réservé peut noter le prestataire.')],
      ],
    },
    {
      titre: t('En cas de problème'),
      questions: [
        [t('Un problème avec une réservation ?'), t('Depuis la réservation, choisissez « Signaler un problème » : un litige s’ouvre, et l’équipe l’examine avec vous et le prestataire, dans un fil à part.')],
        [t('Un profil, un avis ou un message suspect ?'), t('Utilisez « Signaler » sur la fiche, l’avis ou le message concerné. L’équipe de modération ne voit que l’élément signalé, jamais le reste de la conversation.')],
      ],
    },
    {
      titre: t('Prestataires'),
      questions: [
        [
          t('Comment devenir prestataire ?'),
          <>{t('Créez un compte prestataire, remplissez votre fiche, puis envoyez votre dossier de vérification.')} <Link className="lien" href="/devenir-prestataire">{t('Voir les étapes')}</Link></>,
          t('Créez un compte prestataire, remplissez votre fiche, puis envoyez votre dossier de vérification.'),
        ],
        [t('Mon dossier a été refusé'), t('L’équipe indique ce qu’il faut corriger. Complétez le dossier et renvoyez-le depuis votre espace prestataire.')],
      ],
    },
    {
      titre: t('Votre compte'),
      questions: [
        [t('Changer de langue'), t('Le site s’affiche dans la langue de votre navigateur. Pour en changer, utilisez « Français / English » en bas de page ; dans l’application, passez par les réglages.')],
        [t('Mot de passe oublié'), t('Sur la page de connexion, choisissez « Mot de passe oublié » : un lien vous est envoyé par e-mail.')],
        [t('Supprimer mon compte'), t('Dans « Mon compte », choisissez « Supprimer mon compte ». Si une réservation est en cours, la suppression attend qu’elle soit passée.')],
      ],
    },
  ];

  // La FAQ en schema.org : les questions et réponses telles qu'affichées.
  const faq = {
    '@type': 'FAQPage',
    inLanguage: o.langue,
    url: `${ADRESSE_SITE}${lien(o.langue, '/aide')}`,
    mainEntity: rubriques.flatMap((r) =>
      r.questions.map(([question, reponse, texte]) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: texte ?? (typeof reponse === 'string' ? reponse : '') },
      })),
    ),
  };

  return (
    <div className="page etroite">
      <JsonLd donnees={faq} />
      <div className="pile">
        <h1>{t('Aide')}</h1>
        <p className="secondaire">{t('Les réponses aux questions qu’on nous pose le plus.')}</p>
      </div>
      {rubriques.map((r) => (
        <section key={r.titre} className="pile">
          <h2 className="titre-section">{r.titre}</h2>
          {r.questions.map(([question, reponse]) => (
            <details key={question} className="carte question">
              <summary>{question}</summary>
              <p className="secondaire">{reponse}</p>
            </details>
          ))}
        </section>
      ))}
      <section id="contact" className="pile">
        <h2 className="titre-section">{t('Nous contacter')}</h2>
        <div className="carte">
          <p className="secondaire">{t('Pour une question sur une réservation, écrivez au prestataire dans la conversation ; pour un problème, utilisez « Signaler un problème ».')}</p>
          <p className="secondaire">
            {t('Pour tout le reste, écrivez à l’équipe :')}{' '}
            <a className="lien" href={`mailto:${ADRESSE_CONTACT}`}>
              {ADRESSE_CONTACT}
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
