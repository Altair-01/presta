#!/usr/bin/env bash
# Déploie le site en production sur Vercel, depuis la racine du dépôt (le
# projet Vercel a apps/web pour dossier racine ; déployer depuis apps/web
# casse la résolution des paquets du monorepo).
#
# Le fichier d'environnement de développement est mis de côté le temps de la
# compilation — Next le lirait sinon, et la production pointerait la base
# locale — puis remis en place, même si une étape échoue.
#
#   ./scripts/deployer-site.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
  nvm use 24 >/dev/null
fi
# On déploie ce qui est dans le dépôt, pas un état de travail : sinon la production ferait
# tourner un code que ni Git ni la CI n'ont vu (26/10/2026).
if [ -n "$(git status --porcelain -- apps/web packages pnpm-lock.yaml)" ]; then
  echo "✗ Modifications non commitées dans le site ou les paquets :" >&2
  git status --short -- apps/web packages pnpm-lock.yaml >&2
  echo "Commitez et poussez d'abord." >&2
  exit 1
fi
# La CI du commit déployé : rouge, on s'arrête ; pas encore finie ou introuvable, on le dit.
if command -v gh >/dev/null 2>&1; then
  ci="$(gh run list --workflow ci.yml --commit "$(git rev-parse HEAD)" -L 1 --json status,conclusion -q '.[0] | "\(.status) \(.conclusion)"' 2>/dev/null || true)"
  case "$ci" in
    "completed success") ;;
    "completed "*) echo "✗ La CI a échoué sur ce commit ($ci) : gh run list --workflow ci.yml" >&2; exit 1 ;;
    "") echo "  (CI introuvable pour ce commit : pas encore poussé ?)" >&2 ;;
    *) echo "  (CI encore en cours sur ce commit : les contrôles locaux font foi)" >&2 ;;
  esac
fi

# Contrôles avant mise en production : rien ne part si l'un échoue.
./scripts/controles.sh

set -a
. "$HOME/Developer/presta-cles/vercel.env"
set +a

DEV=apps/web/.env.development.local
DE_COTE="$(mktemp -d)/env-dev"
remettre() { if [ -f "$DE_COTE" ]; then mv "$DE_COTE" "$DEV"; fi; }
trap remettre EXIT
if [ -f "$DEV" ]; then mv "$DEV" "$DE_COTE"; fi

# Pas de proposition de mise à jour de l'outil Vercel : elle attend une
# réponse au clavier et bloque le script.
export NO_UPDATE_NOTIFIER=1

# Repartir d'un fichier vierge : `vercel pull` garde une variable retirée du projet
# (« Kept … defined locally »), et le site restait en construction (27/10/2026).
rm -f .vercel/.env.production.local
npx vercel pull --yes --environment=production --token "$VERCEL_TOKEN"
# Une variable « sensible » ne se télécharge pas : la build lirait « [SENSITIVE] »
# à sa place, sans erreur (INDEXATION, 12/10/2026). Le site compile ici, il lui
# faut des variables ordinaires (`vercel env add … --no-sensitive`).
if grep -q '\[SENSITIVE\]' .vercel/.env.production.local; then
  echo "✗ Variables illisibles (sensibles) : $(grep '\[SENSITIVE\]' .vercel/.env.production.local | cut -d= -f1 | tr '\n' ' ')" >&2
  echo "  Les recréer avec : vercel env add <NOM> production --no-sensitive --force" >&2
  exit 1
fi
# Les fichiers produits par la build précédente : Vercel les signale
# (« You should not upload the .next directory »). Le cache, lui, reste.
rm -rf apps/web/.next/static
npx vercel build --prod --yes --token "$VERCEL_TOKEN"

# Sur une connexion instable, l'envoi échoue parfois (« fetch failed ») alors
# que la compilation a réussi : on ne retente que l'envoi.
for essai in 1 2 3; do
  if npx vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN"; then
    exit 0
  fi
  echo "Envoi interrompu (essai $essai sur 3)." >&2
  if [ "$essai" -lt 3 ]; then sleep 10; fi
done
echo "L'envoi a échoué trois fois : vérifier la connexion, puis relancer le script." >&2
exit 1
