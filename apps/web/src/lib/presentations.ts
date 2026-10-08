/**
 * Présentation de chaque famille de métiers, en tête de sa page de service.
 * Un texte écrit pour les visiteurs : ce qu'on trouve dans la famille et ce
 * qui aide à choisir, sans promesse que la plateforme ne tient pas. Clé : la
 * famille (`categories.key`) ; une famille ajoutée plus tard sans texte garde
 * la présentation générale de sa page.
 */
export const PRESENTATIONS: Record<string, string> = {
  evenementiel:
    'Mariage, baptême, anniversaire ou séminaire : décorateurs, traiteurs, pâtissiers, DJ, animateurs et loueurs de salle ou de matériel, pour préparer l’événement de bout en bout. Comparez les tarifs indicatifs et les avis, puis demandez une date.',
  image:
    'Photographes, vidéastes, pilotes de drone, graphistes et créateurs de contenu, pour un événement, un portrait ou la communication d’une entreprise. Les réalisations de chacun sont sur sa fiche.',
  beaute:
    'Coiffure, tresses, maquillage, ongles, soins et massages, au salon ou à domicile selon le prestataire. Chaque fiche indique où il se déplace et à partir de quel tarif.',
  mode: 'Couturiers, tailleurs, stylistes, brodeurs et retouches : pour une tenue sur mesure, une pièce brodée ou une simple retouche.',
  maison:
    'Électriciens, plombiers, maçons, peintres, climaticiens, serruriers et installateurs solaires, pour une panne, des travaux ou un entretien. Certains acceptent les demandes urgentes : cochez « C’est urgent » dans la recherche.',
  domicile:
    'Ménage, repassage, garde d’enfants, aide aux personnes âgées, cuisine, jardinage, déménagement ou courses : des services à la maison, par des prestataires dont l’identité a été contrôlée.',
  auto: 'Mécanique, carrosserie, lavage à domicile, chauffeur privé, location de voiture ou transport de marchandises.',
  pro: 'Cours particuliers, langues, formation, développement web, traduction, comptabilité ou assistance administrative, selon ce que chaque prestataire propose.',
};
