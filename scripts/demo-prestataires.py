#!/usr/bin/env python3
"""Prestataires de démonstration.

Une base vide ne montre rien : pas de prestataire à chercher, rien à réserver.
Ce script y place une poignée de profils, le temps que de vrais prestataires
soient recrutés et vérifiés.

Ces profils annoncent ce qu'ils sont : leur description le dit, pour qu'aucun
testeur ne croie réserver chez quelqu'un de réel. Ils portent tout de même le
badge « Vérifié », sans quoi ils resteraient invisibles — l'accueil et la
recherche ne montrent que des profils vérifiés.

    python3 scripts/demo-prestataires.py --creer            # base distante
    python3 scripts/demo-prestataires.py --creer --local    # base locale
    python3 scripts/demo-prestataires.py --photos           # couvertures manquantes
    python3 scripts/demo-prestataires.py --couvertures      # redessine les couvertures générées
    python3 scripts/demo-prestataires.py --supprimer

Les identifiants des comptes créés sont écrits hors du dépôt, dans
~/Developer/presta-cles/. Ils permettent de se connecter en tant que
prestataire pour répondre aux testeurs.
"""
import hashlib
import json
import os
import secrets
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from couvertures import couverture  # noqa: E402

REF = "cvqzuwkmphngmutdpule"
DOMAINE = "demo.presta-konnect.sn"
MENTION = (
    "Profil de démonstration, mis en place pour la bêta : "
    "ce prestataire n'existe pas encore."
)

# clé de catégorie, entreprise, gérant, région, ville, quartier, prix, description
PROFILS = [
    ("deco", "Atelier Ndaari", "Awa Ndiaye", "dakar", "Dakar", "Almadies", 75000,
     "Décoration de mariages et de baptêmes, du choix des tissus à "
     "l'installation le jour J."),
    ("photo", "Studio Teranga", "Moussa Diop", "dakar", "Dakar", "Point E", 50000,
     "Reportage mariage, portrait en studio et photos de famille. "
     "Livraison des retouches sous une semaine."),
    ("coiffeuse", "Salon Jéri", "Fatou Sarr", "dakar", "Dakar", "Sacré-Cœur", 15000,
     "Tresses, tissages et soins capillaires, au salon ou à domicile."),
    ("traiteur", "Cuisine Yaay Fall", "Mame Diarra Gueye", "dakar", "Dakar", "Ouakam", 120000,
     "Cuisine sénégalaise et internationale pour baptêmes, mariages et "
     "réceptions d'entreprise."),
    ("plombier", "Dépannage Sénégal Plus", "Ibrahima Ba", "dakar", "Dakar", "Grand Yoff", 10000,
     "Fuites, chauffe-eau, robinetterie. Intervention le jour même dans Dakar."),
    ("couturier", "Maison Sope Naby", "Aïssatou Cissé", "thies", "Thiès", "Centre-ville", 25000,
     "Tenues sur mesure, broderie et retouches. Essayages sur rendez-vous."),
    ("makeup", "Beauté Ndar", "Khadija Fall", "saint-louis", "Saint-Louis", "Sor", 30000,
     "Maquillage mariée et soirée, avec essai préalable inclus."),
    ("electricien", "Énergie Kaolack", "Cheikh Tidiane Sow", "kaolack", "Kaolack", "Médina Baye", 12000,
     "Installation, mise aux normes et dépannage électrique, particuliers "
     "et commerces."),
]


def cible(local: bool):
    """Adresse et clé d'administration de la base visée."""
    if local:
        sortie = subprocess.run(['supabase', 'status', '-o', 'json'],
                                capture_output=True, text=True, check=True,
                                cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        etat = json.loads(sortie.stdout)
        return etat['API_URL'], etat['SECRET_KEY']

    # `-o json` est indispensable : sans lui, la CLI détecte un terminal humain
    # et affiche un tableau illisible par un programme.
    sortie = subprocess.run(
        ["supabase", "projects", "api-keys", "--project-ref", REF, "-o", "json"],
        capture_output=True, text=True, check=True).stdout
    try:
        charge = json.loads(sortie)
        cles = charge["keys"] if isinstance(charge, dict) else charge
    except (json.JSONDecodeError, KeyError, TypeError):
        raise SystemExit(
            "Réponse inattendue de la CLI Supabase :\n" + sortie[:300]
            + "\nÊtes-vous connecté ? `supabase login`")
    for k in cles:
        if k.get("id") == "service_role":
            return f"https://{REF}.supabase.co", k["api_key"]
    raise SystemExit("Clé service_role introuvable.")


def appel(base, cle, methode, chemin, corps=None, entetes=None, brut=None):
    donnees = brut if brut is not None else (
        json.dumps(corps).encode() if corps is not None else None)
    requete = urllib.request.Request(base + chemin, data=donnees, method=methode)
    requete.add_header("apikey", cle)
    requete.add_header("Authorization", "Bearer " + cle)
    if brut is None:
        requete.add_header("Content-Type", "application/json")
    for nom, valeur in (entetes or {}).items():
        requete.add_header(nom, valeur)
    try:
        with urllib.request.urlopen(requete) as reponse:
            texte = reponse.read().decode()
            return json.loads(texte) if texte.strip() else None
    except urllib.error.HTTPError as erreur:
        raise SystemExit(f"{methode} {chemin} → {erreur.code} {erreur.read().decode()[:300]}")


def poser_couverture(base, cle, profil_id, nom, version=None):
    """Dépose l'image et renvoie son adresse publique.

    Une nouvelle version porte un autre nom de fichier : les téléphones et le
    CDN gardent l'ancienne image en cache tant que l'adresse ne change pas.
    """
    chemin = f"{profil_id}/couverture{'-' + version if version else ''}.jpg"
    appel(base, cle, "POST", f"/storage/v1/object/fiches/{chemin}",
          brut=couverture(nom),
          entetes={"Content-Type": "image/jpeg", "x-upsert": "true"})
    return f"{base}/storage/v1/object/public/fiches/{chemin}"


def creer(base, cle, local=False):
    categories = {c["key"]: c["id"]
                  for c in appel(base, cle, "GET", "/rest/v1/categories?select=id,key")}
    existants = {p["nom_entreprise"]
                 for p in appel(base, cle, "GET", "/rest/v1/prestataires?select=nom_entreprise")}
    dossier = os.path.expanduser("~/Developer/presta-cles")
    os.makedirs(dossier, exist_ok=True)
    lignes = ["# Comptes prestataires de démonstration — Presta Konnect.",
              "# Permettent de répondre aux testeurs depuis l'application.", ""]
    faits = 0

    for cat, entreprise, gerant, region, ville, quartier, prix, description in PROFILS:
        if entreprise in existants:
            print(f"  {entreprise} : déjà présent, ignoré")
            continue

        email = f"{cat}@{DOMAINE}"
        # Tiré au hasard, complété pour satisfaire la règle (minuscule, majuscule, chiffre) à coup sûr.
        motdepasse = secrets.token_urlsafe(12) + "aA1"
        compte = appel(base, cle, "POST", "/auth/v1/admin/users", {
            "email": email,
            "password": motdepasse,
            "email_confirm": True,
            "user_metadata": {"role": "prestataire", "nom_complet": gerant},
        })
        image = poser_couverture(base, cle, compte["id"], entreprise)
        appel(base, cle, "POST", "/rest/v1/prestataires", {
            "profil_id": compte["id"],
            "category_id": categories[cat],
            "nom_entreprise": entreprise,
            "description": f"{description}\n\n{MENTION}",
            "region": region,
            "ville": ville,
            "quartier": quartier,
            "a_partir_de_fcfa": prix,
            "verifie": True,
            "photos": [image],
            "cover_image_url": image,
        })

        fiche = appel(base, cle, "GET",
                      f"/rest/v1/prestataires?select=id&profil_id=eq.{compte['id']}")[0]
        # Trois semaines d'ouverture, fermé le dimanche : de quoi réserver.
        creneaux = [
            {"prestataire_id": fiche["id"], "date": jour.isoformat(),
             "disponible": True, "heure_debut": "09:00", "heure_fin": "18:00"}
            for jour in (date.today() + timedelta(days=n) for n in range(1, 22))
            if jour.weekday() != 6
        ]
        appel(base, cle, "POST", "/rest/v1/disponibilites", creneaux)

        lignes.append(f"{entreprise} — {email} — {motdepasse}")
        print(f"  {entreprise} ({ville})")
        faits += 1

    if faits:
        # Un fichier par base : sinon l'un écrase les mots de passe de l'autre.
        chemin = os.path.join(
            dossier, "comptes-demo-local.txt" if local else "comptes-demo.txt")
        with open(chemin, "w") as fichier:
            fichier.write("\n".join(lignes) + "\n")
        os.chmod(chemin, 0o600)
        print(f"\n{faits} profils créés. Identifiants : {chemin}")
    else:
        print("\nRien à créer.")


def photos(base, cle):
    """Donne une couverture aux fiches qui n'en ont pas."""
    fiches = appel(base, cle, "GET",
                   "/rest/v1/prestataires?select=id,profil_id,nom_entreprise,photos")
    faits = 0
    for f in fiches:
        if f.get("photos"):
            continue
        image = poser_couverture(base, cle, f["profil_id"], f["nom_entreprise"])
        appel(base, cle, "PATCH", f"/rest/v1/prestataires?id=eq.{f['id']}",
              {"photos": [image], "cover_image_url": image})
        print(f"  {f['nom_entreprise']}")
        faits += 1
    print(f"\n{faits} couvertures posées.")


def renouveler(base, cle):
    """Redessine les couvertures générées ; les vraies photos ne bougent pas."""
    version = hashlib.sha256(couverture("version")).hexdigest()[:8]
    fiches = appel(base, cle, "GET",
                   "/rest/v1/prestataires?select=id,profil_id,nom_entreprise,photos,cover_image_url")
    faits = 0
    for f in fiches:
        anciennes = [u for u in f.get("photos") or [] if "/fiches/" in u and "/couverture" in u]
        if not anciennes:
            continue
        image = poser_couverture(base, cle, f["profil_id"], f["nom_entreprise"], version)
        photos = [image if u in anciennes else u for u in f["photos"]]
        couv = image if f.get("cover_image_url") in anciennes or not f.get("cover_image_url") else f["cover_image_url"]
        appel(base, cle, "PATCH", f"/rest/v1/prestataires?id=eq.{f['id']}",
              {"photos": photos, "cover_image_url": couv})
        print(f"  {f['nom_entreprise']}")
        faits += 1
    print(f"\n{faits} couvertures redessinées.")


def supprimer(base, cle):
    comptes = appel(base, cle, "GET", "/auth/v1/admin/users?per_page=200")["users"]
    efface = 0
    for compte in comptes:
        if (compte.get("email") or "").endswith("@" + DOMAINE):
            appel(base, cle, "DELETE", f"/auth/v1/admin/users/{compte['id']}")
            efface += 1
    print(f"{efface} comptes supprimés ; profils et fiches suivent en cascade.")


if __name__ == "__main__":
    args = sys.argv[1:]
    local = "--local" in args
    actions = {"--creer": creer, "--photos": photos, "--couvertures": renouveler, "--supprimer": supprimer}
    choisies = [a for a in args if a in actions]
    if len(choisies) != 1:
        raise SystemExit(__doc__)
    base, cle = cible(local)
    print(f"base : {base}\n")
    if choisies[0] == "--creer":
        creer(base, cle, local)
    else:
        actions[choisies[0]](base, cle)
