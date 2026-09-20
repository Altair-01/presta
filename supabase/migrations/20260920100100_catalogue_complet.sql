-- Catalogue complet du dossier Presta Konnect : 8 macro-catégories et leurs
-- métiers. Liste de départ, appelée à s'enrichir depuis l'espace admin — d'où
-- des données en base plutôt qu'en dur dans l'app.

insert into public.categories (key, label, hint, sort_order) values
  ('evenementiel', 'Événementiel & mariage', 'Décoration, traiteur, animation, salle', 0),
  ('image',        'Photo, vidéo & contenu', 'Reportage, studio, montage, réseaux', 1),
  ('beaute',       'Beauté & bien-être',     'Coiffure, maquillage, soins, coaching', 2),
  ('mode',         'Mode & couture',         'Stylisme, couture, retouches', 3),
  ('maison',       'Maison & dépannage',     'Électricité, plomberie, second œuvre', 4),
  ('domicile',     'Services à domicile',    'Ménage, garde, cuisine, jardin', 5),
  ('auto',         'Auto & transport',       'Mécanique, chauffeur, location', 6),
  ('pro',          'Cours, digital & services pros', 'Cours, traduction, freelances', 7)
on conflict (key) do update set
  label = excluded.label, hint = excluded.hint, sort_order = excluded.sort_order;

-- Les 8 catégories initiales deviennent des métiers sous leur macro-catégorie.
update public.categories c set
  parent_id = (select id from public.categories p where p.key = m.parent_key),
  label = m.label,
  hint = null,
  sort_order = m.sort_order
from (values
  ('deco',     'evenementiel', 'Décorateur / décoratrice', 0),
  ('mariage',  'evenementiel', 'Wedding planner',          1),
  ('traiteur', 'evenementiel', 'Traiteur',                 2),
  ('salle',    'evenementiel', 'Location de salle',        5),
  ('dj',       'evenementiel', 'DJ',                       6),
  ('photo',    'image',        'Photographe',              0),
  ('contenu',  'image',        'Créateur de contenu',      4),
  ('makeup',   'beaute',       'Maquilleur / maquilleuse', 0)
) as m(key, parent_key, label, sort_order)
where c.key = m.key;

-- Métiers restants.
insert into public.categories (key, label, parent_id, sort_order)
select m.key, m.label, p.id, m.sort_order
from (values
  ('patissier',      'evenementiel', 'Pâtissier / cake designer',      3),
  ('fleuriste',      'evenementiel', 'Fleuriste',                      4),
  ('animateur',      'evenementiel', 'Animateur / MC',                 7),
  ('musicien',       'evenementiel', 'Musicien / groupe live',         8),
  ('sonorisation',   'evenementiel', 'Sonorisation & éclairage',       9),
  ('materiel',       'evenementiel', 'Location de matériel',          10),
  ('hotesses',       'evenementiel', 'Hôtesses & agents d''accueil',  11),

  ('videaste',       'image',        'Vidéaste / cadreur',             1),
  ('drone',          'image',        'Pilote de drone',                2),
  ('studio',         'image',        'Studio photo',                   3),
  ('cm',             'image',        'Community manager',              5),
  ('graphiste',      'image',        'Graphiste',                      6),
  ('monteur',        'image',        'Monteur vidéo',                  7),

  ('coiffeuse',      'beaute',       'Coiffeuse',                      1),
  ('tresseuse',      'beaute',       'Tresseuse',                      2),
  ('barbier',        'beaute',       'Barbier',                        3),
  ('ongles',         'beaute',       'Prothésiste ongulaire',          4),
  ('esthetique',     'beaute',       'Esthéticienne',                  5),
  ('cils',           'beaute',       'Technicienne cils & sourcils',   6),
  ('massage',        'beaute',       'Masseur / masseuse',             7),
  ('spa',            'beaute',       'Spa à domicile',                 8),
  ('coach_sport',    'beaute',       'Coach sportif',                  9),
  ('coach_bienetre', 'beaute',       'Coach bien-être',               10),

  ('styliste',       'mode',         'Styliste',                       0),
  ('couturier',      'mode',         'Couturier / couturière',         1),
  ('tailleur',       'mode',         'Tailleur',                       2),
  ('retoucheuse',    'mode',         'Retoucheuse',                    3),
  ('brodeur',        'mode',         'Brodeur / brodeuse',             4),
  ('accessoires',    'mode',         'Créateur d''accessoires',        5),

  ('electricien',    'maison',       'Électricien',                    0),
  ('plombier',       'maison',       'Plombier',                       1),
  ('macon',          'maison',       'Maçon',                          2),
  ('peintre',        'maison',       'Peintre en bâtiment',            3),
  ('carreleur',      'maison',       'Carreleur',                      4),
  ('menuisier',      'maison',       'Menuisier',                      5),
  ('soudeur',        'maison',       'Soudeur / ferronnier',           6),
  ('climaticien',    'maison',       'Climaticien / frigoriste',       7),
  ('serrurier',      'maison',       'Serrurier',                      8),
  ('platrier',       'maison',       'Plâtrier / staffeur',            9),
  ('etancheiste',    'maison',       'Étanchéiste',                   10),
  ('solaire',        'maison',       'Installateur solaire',          11),

  ('menage',         'domicile',     'Femme de ménage',                0),
  ('nettoyage_event','domicile',     'Nettoyage après événement',      1),
  ('repassage',      'domicile',     'Repassage & pressing',           2),
  ('babysitter',     'domicile',     'Baby-sitter / nounou',           3),
  ('aide_seniors',   'domicile',     'Aide aux personnes âgées',       4),
  ('cuisinier',      'domicile',     'Cuisinier(ère) à domicile',      5),
  ('jardinier',      'domicile',     'Jardinier / paysagiste',         6),
  ('deratisation',   'domicile',     'Dératisation',                   7),
  ('demenageur',     'domicile',     'Déménageur',                     8),
  ('coursier',       'domicile',     'Coursier / livreur',             9),

  ('mecanicien',     'auto',         'Mécanicien',                     0),
  ('carrossier',     'auto',         'Carrossier',                     1),
  ('lavage_auto',    'auto',         'Lavage auto à domicile',         2),
  ('chauffeur',      'auto',         'Chauffeur privé',                3),
  ('location_voiture','auto',        'Location de voiture',            4),
  ('transport_march','auto',         'Transport de marchandises',      5),

  ('cours_particuliers','pro',       'Cours particuliers',             0),
  ('prof_langues',   'pro',          'Professeur de langues',          1),
  ('formateur',      'pro',          'Coach / formateur',              2),
  ('dev_web',        'pro',          'Développeur web',                3),
  ('traducteur',     'pro',          'Traducteur',                     4),
  ('comptable',      'pro',          'Comptable freelance',            5),
  ('assistant_admin','pro',          'Assistant(e) administratif(ve)', 6)
) as m(key, parent_key, label, sort_order)
join public.categories p on p.key = m.parent_key
on conflict (key) do update set
  label = excluded.label,
  parent_id = excluded.parent_id,
  sort_order = excluded.sort_order;
