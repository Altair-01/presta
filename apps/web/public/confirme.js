// Supabase renvoie ici après un clic sur le lien de confirmation, et glisse le
// résultat dans le fragment d'URL. En cas d'échec — lien expiré, déjà utilisé —
// il faut le dire clairement plutôt que d'afficher une réussite trompeuse.
document.addEventListener('DOMContentLoaded', function () {
  var fragment = new URLSearchParams(location.hash.replace(/^#/, ''));
  var erreur = fragment.get('error_description') || fragment.get('error');
  if (!erreur) return;

  var bloc = document.getElementById('resultat');
  if (!bloc) return;

  var expire = /expired|invalid/i.test(erreur);
  bloc.innerHTML = '';

  var titre = document.createElement('h1');
  titre.textContent = expire ? 'Ce lien n’est plus valable' : 'La confirmation a échoué';

  var texte = document.createElement('p');
  texte.className = 'chapeau';
  texte.textContent = expire
    ? 'Les liens de confirmation expirent au bout d’un moment, et ne servent qu’une fois. '
      + 'Rouvrez l’application et demandez un nouvel envoi.'
    : 'Rouvrez l’application et demandez un nouvel envoi. Si cela se reproduit, écrivez-nous.';

  var anglais = document.createElement('p');
  anglais.className = 'anglais';
  anglais.lang = 'en';
  anglais.textContent = expire
    ? 'This link has expired. Open the app again and ask for a new email.'
    : 'Confirmation failed. Open the app again and ask for a new email.';

  bloc.append(titre, texte, anglais);
});
