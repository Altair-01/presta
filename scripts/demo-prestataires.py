#!/usr/bin/env python3
"""Prestataires de démonstration pour la bêta.

La base distante est vide : un testeur qui installe l'application n'a rien à
chercher ni à réserver. Ce script y place une poignée de profils, le temps que
de vrais prestataires soient recrutés et vérifiés.

Ces profils annoncent ce qu'ils sont : leur description le dit, pour qu'aucun
testeur ne croie réserver chez quelqu'un de réel. Ils portent tout de même le
badge « Vérifié », sans quoi ils resteraient invisibles — l'accueil et la
recherche ne montrent que des profils vérifiés.

    python3 scripts/demo-prestataires.py --creer
    python3 scripts/demo-prestataires.py --supprimer

Les identifiants des comptes créés sont écrits hors du dépôt, dans
~/Developer/presta-cles/. Ils permettent de se connecter en tant que prestataire
pour répondre aux testeurs.
"""
import json
import os
import secrets
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta

REF = "cvqzuwkmphngmutdpule"
URL = f"https://{REF}.supabase.co"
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


def cle_service() -> str:
    """Récupérée à la volée : aucun secret ne traîne sur le disque.

    `-o json` est indispensable : sans lui, la CLI détecte un terminal humain
    et affiche un tableau illisible par un programme.
    """
    sortie = subprocess.run(
        ["supabase", "projects", "api-keys", "--project-ref", REF, "-o", "json"],
        capture_output=True, text=True, check=True).stdout
    try:
        charge = json.loads(sortie)
        # Selon le format demandé, la CLI répond un tableau nu ou un objet.
        cles = charge["keys"] if isinstance(charge, dict) else charge
    except (json.JSONDecodeError, KeyError, TypeError):
        raise SystemExit(
            "Réponse inattendue de la CLI Supabase :\n" + sortie[:300]
            + "\nÊtes-vous connecté ? `supabase login`"
        )
    for k in cles:
        if k.get("id") == "service_role":
            return k["api_key"]
    raise SystemExit("Clé service_role introuvable.")


def appel(cle, methode, chemin, corps=None, entetes=None):
    donnees = json.dumps(corps).encode() if corps is not None else None
    requete = urllib.request.Request(URL + chemin, data=donnees, method=methode)
    requete.add_header("apikey", cle)
    requete.add_header("Authorization", "Bearer " + cle)
    requete.add_header("Content-Type", "application/json")
    for nom, valeur in (entetes or {}).items():
        requete.add_header(nom, valeur)
    try:
        with urllib.request.urlopen(requete) as reponse:
            texte = reponse.read().decode()
            return json.loads(texte) if texte.strip() else None
    except urllib.error.HTTPError as erreur:
        detail = erreur.read().decode()[:300]
        raise SystemExit(f"{methode} {chemin} → {erreur.code} {detail}")


def creer(cle):
    categories = {c["key"]: c["id"]
                  for c in appel(cle, "GET", "/rest/v1/categories?select=id,key")}
    dossier = os.path.expanduser("~/Developer/presta-cles")
    os.makedirs(dossier, exist_ok=True)
    lignes = ["# Comptes prestataires de démonstration — bêta Presta Konnect.",
              "# Permettent de répondre aux testeurs depuis l'application.", ""]

    for cat, entreprise, gerant, region, ville, quartier, prix, description in PROFILS:
        email = f"{cat}@{DOMAINE}"
        motdepasse = secrets.token_urlsafe(12)
        compte = appel(cle, "POST", "/auth/v1/admin/users", {
            "email": email,
            "password": motdepasse,
            "email_confirm": True,
            "user_metadata": {"role": "prestataire", "nom_complet": gerant},
        })
        appel(cle, "POST", "/rest/v1/prestataires", {
            "profil_id": compte["id"],
            "category_id": categories[cat],
            "nom_entreprise": entreprise,
            "description": f"{description}\n\n{MENTION}",
            "region": region,
            "ville": ville,
            "quartier": quartier,
            "a_partir_de_fcfa": prix,
            "verifie": True,
        })

        fiche = appel(cle, "GET",
                      f"/rest/v1/prestataires?select=id&profil_id=eq.{compte['id']}")[0]
        # Trois semaines d'ouverture, fermé le dimanche : de quoi réserver.
        creneaux = [
            {"prestataire_id": fiche["id"], "date": jour.isoformat(),
             "disponible": True, "heure_debut": "09:00", "heure_fin": "18:00"}
            for jour in (date.today() + timedelta(days=n) for n in range(1, 22))
            if jour.weekday() != 6
        ]
        appel(cle, "POST", "/rest/v1/disponibilites", creneaux)

        lignes.append(f"{entreprise} — {email} — {motdepasse}")
        print(f"  {entreprise} ({ville})")

    chemin = os.path.join(dossier, "comptes-demo.txt")
    with open(chemin, "w") as fichier:
        fichier.write("\n".join(lignes) + "\n")
    os.chmod(chemin, 0o600)
    print(f"\n{len(PROFILS)} profils créés. Identifiants : {chemin}")


def supprimer(cle):
    comptes = appel(cle, "GET", "/auth/v1/admin/users?per_page=200")["users"]
    efface = 0
    for compte in comptes:
        if (compte.get("email") or "").endswith("@" + DOMAINE):
            appel(cle, "DELETE", f"/auth/v1/admin/users/{compte['id']}")
            efface += 1
    print(f"{efface} comptes supprimés ; profils et fiches suivent en cascade.")


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    if action not in ("--creer", "--supprimer"):
        raise SystemExit(__doc__)
    (creer if action == "--creer" else supprimer)(cle_service())
