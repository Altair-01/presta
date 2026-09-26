// Progressive : la classe arrive avant le premier rendu, sinon la barre
// d'onglets apparaîtrait une fraction de seconde avant d'être remplacée.
document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', function () {
  var bouton = document.querySelector('.menu-bouton');
  var menu = document.getElementById('menu');
  if (!bouton || !menu) return;

  function etat(ouvert) {
    menu.classList.toggle('ouvert', ouvert);
    bouton.setAttribute('aria-expanded', String(ouvert));
    bouton.setAttribute('aria-label', ouvert ? 'Fermer le menu' : 'Ouvrir le menu');
  }

  bouton.addEventListener('click', function () {
    etat(!menu.classList.contains('ouvert'));
  });

  // Aller à une section referme le menu : le panneau masquerait la cible.
  menu.addEventListener('click', function (e) {
    if (e.target.closest('a')) etat(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') etat(false);
  });

  // Repassé en grand écran, le panneau n'a plus lieu d'être ouvert.
  window.addEventListener('resize', function () {
    if (window.innerWidth > 720) etat(false);
  });
});

// ---------------------------------------------------------------------------
// Langue. Deux pages : « / » en français, « /en » en anglais. On regarde
// les langues du navigateur dans leur ordre de préférence et on envoie le
// visiteur sur la bonne — une seule fois. Dès qu'il choisit lui-même, son
// choix est retenu et la détection ne le déplace plus jamais.
// Ce bloc s'exécute avant le premier rendu : sinon on verrait la page défiler
// dans la mauvaise langue avant de basculer.
// ---------------------------------------------------------------------------
(function () {
  var CLE = 'presta.langue';
  var chemin = location.pathname;
  var surAnglais = /^\/en(\.html)?\/?$/.test(chemin);
  var surAccueil = surAnglais || chemin === '/' || /\/index\.html$/.test(chemin);
  if (!surAccueil) return;

  try {
    if (localStorage.getItem(CLE)) return;
  } catch (e) {
    // Navigation privée ou stockage bloqué : on laisse la détection agir.
  }

  var langues = navigator.languages || [navigator.language || ''];
  var voulue = 'fr';
  for (var i = 0; i < langues.length; i++) {
    if (/^fr/i.test(langues[i])) { voulue = 'fr'; break; }
    if (/^en/i.test(langues[i])) { voulue = 'en'; break; }
  }

  if (voulue === 'en' && !surAnglais) location.replace('/en');
  else if (voulue === 'fr' && surAnglais) location.replace('/');
})();

document.addEventListener('DOMContentLoaded', function () {
  var bascule = document.querySelector('[data-langue]');
  if (!bascule) return;
  bascule.addEventListener('click', function () {
    try {
      localStorage.setItem('presta.langue', bascule.getAttribute('data-langue'));
    } catch (e) {
      // Sans stockage, la détection reprendra la main au prochain passage.
    }
    // La plateforme lit le même choix, dans un cookie.
    try {
      document.cookie = 'langue=' + bascule.getAttribute('data-langue') + '; path=/; max-age=31536000; samesite=lax' +
        (location.protocol === 'https:' ? '; secure' : '');
    } catch (e) {
      // Sans stockage, la détection reprendra la main au prochain passage.
    }
  });
});
