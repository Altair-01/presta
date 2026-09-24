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
