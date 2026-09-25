#!/usr/bin/env python3
"""Activité de démonstration sur la base distante.

Les prestataires de démonstration (demo-prestataires.py) donnent quelque chose
à chercher, mais rien à regarder une fois connecté : pas de conversation, pas
de devis, pas de réservation. Ce script joue un scénario complet, en passant
par l'API comme le ferait l'application — chaque étape est donc vérifiée par
les mêmes règles serveur :

- horaires de la semaine pour chaque prestataire (lundi à samedi, 9 h – 18 h) ;
- une prestation « Décoration de baptême » chez l'Atelier Ndaari, et la
  réservation en série ouverte chez Salon Jéri ;
- un compte client, qui met Salon Jéri en favori, pose une question au
  traiteur, en reçoit un devis qu'il accepte, réserve une coiffure, une série
  de quatre rendez-vous, et attend un devis de l'Atelier Ndaari.

Les mots de passe des comptes de démonstration sont (re)tirés au hasard et
écrits dans ~/Developer/presta-cles/comptes-demo.txt.

    python3 scripts/demo-activite.py
"""

import json
import os
import secrets
import subprocess
import sys
import urllib.error
import urllib.request
from urllib.parse import quote
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "demo", os.path.join(os.path.dirname(os.path.abspath(__file__)), "demo-prestataires.py"))
demo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(demo)

DOMAINE = demo.DOMAINE
CLIENT = f"client@{DOMAINE}"


def motdepasse():
    """Aléatoire, avec minuscule, majuscule et chiffre, quelle que soit la politique du projet."""
    return secrets.token_urlsafe(12) + "Pk7"


def cle_anon():
    sortie = subprocess.run(
        ["supabase", "projects", "api-keys", "--project-ref", demo.REF, "-o", "json"],
        capture_output=True, text=True, check=True).stdout
    charge = json.loads(sortie)
    for k in charge["keys"] if isinstance(charge, dict) else charge:
        if k.get("id") == "anon":
            return k["api_key"]
    raise SystemExit("Clé anon introuvable.")


class Session:
    """Un utilisateur connecté : ses appels passent par ses propres droits."""

    def __init__(self, base, anon, email, motdepasse):
        self.base, self.anon = base, anon
        jeton = self._http("POST", "/auth/v1/token?grant_type=password",
                           {"email": email, "password": motdepasse}, jeton=None)
        self.jeton = jeton["access_token"]
        self.uid = jeton["user"]["id"]

    def _http(self, methode, chemin, corps=None, jeton="moi", entetes=None):
        requete = urllib.request.Request(
            self.base + chemin, method=methode,
            data=json.dumps(corps).encode() if corps is not None else None)
        requete.add_header("apikey", self.anon)
        requete.add_header("Authorization", "Bearer " + (self.jeton if jeton == "moi" else self.anon))
        requete.add_header("Content-Type", "application/json")
        for n, v in (entetes or {}).items():
            requete.add_header(n, v)
        try:
            with urllib.request.urlopen(requete) as r:
                texte = r.read().decode()
                return json.loads(texte) if texte.strip() else None
        except urllib.error.HTTPError as e:
            raise SystemExit(f"{methode} {chemin} → {e.code} {e.read().decode()[:400]}")

    def get(self, chemin):
        return self._http("GET", chemin)

    def post(self, chemin, corps, retour=True):
        return self._http("POST", chemin, corps,
                          entetes={"Prefer": "return=representation"} if retour else None)

    def patch(self, chemin, corps):
        return self._http("PATCH", chemin, corps, entetes={"Prefer": "return=representation"})

    def rpc(self, nom, corps):
        return self._http("POST", f"/rest/v1/rpc/{nom}", corps)


def reponses_requises(champs, lieu, prefere=None):
    """Une réponse plausible à chaque question obligatoire."""
    reponses = {}
    for champ in champs:
        if not champ.get("requis") or champ["type"] == "photos":
            continue
        choix = champ.get("choix") or []
        if champ["type"] == "choix":
            reponses[champ["cle"]] = prefere if prefere in choix else choix[0]
        elif champ["type"] == "nombre":
            reponses[champ["cle"]] = "80"
        elif champ["type"] == "oui_non":
            reponses[champ["cle"]] = "false"
        else:
            reponses[champ["cle"]] = lieu
    return reponses


def jour_libre(s, prestataire, apres, heure=None, duree=60):
    """Premier jour ouvert à partir de `apres`, où l'heure demandée tient."""
    du = apres
    for _ in range(4):
        au = du + timedelta(days=30)
        jours = s.rpc("calendrier_prestataire",
                      {"presta": prestataire, "du": du.isoformat(), "au": au.isoformat()})
        for j in jours:
            if j["etat"] != "libre":
                continue
            if heure is None:
                return date.fromisoformat(j["jour"])
            debut, fin = heure * 60, heure * 60 + duree
            ouvert = any(o <= debut and f >= fin for o, f in j["ouvertures"])
            pris = any(o < fin and f > debut for o, f in j["occupations"])
            if ouvert and not pris:
                return date.fromisoformat(j["jour"])
        du = au + timedelta(days=1)
    raise SystemExit(f"Aucun jour libre trouvé chez {prestataire}.")


def main():
    base, service = demo.cible(False)
    anon = cle_anon()

    def admin(methode, chemin, corps=None, entetes=None):
        return demo.appel(base, service, methode, chemin, corps, entetes)

    fiches = {p["nom_entreprise"]: p for p in admin(
        "GET", "/rest/v1/prestataires?select=id,profil_id,nom_entreprise")}
    manquants = [p[1] for p in demo.PROFILS if p[1] not in fiches]
    if manquants:
        raise SystemExit("Prestataires de démonstration absents : " + ", ".join(manquants)
                         + "\nLancez d'abord demo-prestataires.py --creer.")

    # ------------------------------------------------------------------
    # Comptes : mots de passe connus, et un client.
    # ------------------------------------------------------------------
    utilisateurs = {u["email"]: u for u in admin("GET", "/auth/v1/admin/users?per_page=200")["users"]}
    comptes = {}
    for cat, entreprise, gerant, *_ in demo.PROFILS:
        email = f"{cat}@{DOMAINE}"
        mdp = motdepasse()
        admin("PUT", f"/auth/v1/admin/users/{utilisateurs[email]['id']}", {"password": mdp})
        comptes[entreprise] = (email, mdp)

    motdepasse_client = motdepasse()
    if CLIENT in utilisateurs:
        admin("PUT", f"/auth/v1/admin/users/{utilisateurs[CLIENT]['id']}", {"password": motdepasse_client})
    else:
        admin("POST", "/auth/v1/admin/users", {
            "email": CLIENT, "password": motdepasse_client, "email_confirm": True,
            "user_metadata": {"role": "client", "nom_complet": "Mame Diarra Fall"},
        })

    dossier = os.path.expanduser("~/Developer/presta-cles")
    chemin = os.path.join(dossier, "comptes-demo.txt")
    with open(chemin, "w") as f:
        f.write("# Comptes de démonstration — Presta Konnect, base distante.\n\n")
        f.write(f"Client (Mame Diarra Fall) — {CLIENT} — {motdepasse_client}\n")
        for entreprise, (email, mdp) in comptes.items():
            f.write(f"{entreprise} — {email} — {mdp}\n")
    os.chmod(chemin, 0o600)
    print(f"Comptes : {chemin}")

    # ------------------------------------------------------------------
    # Réglages des prestataires, comme ils les feraient depuis l'application.
    # ------------------------------------------------------------------
    for entreprise, (email, mdp) in comptes.items():
        s = Session(base, anon, email, mdp)
        fiche = fiches[entreprise]["id"]
        if not s.get(f"/rest/v1/disponibilites_hebdo?select=id&prestataire_id=eq.{fiche}"):
            s.post("/rest/v1/disponibilites_hebdo", [
                {"prestataire_id": fiche, "jour_semaine": j, "heure_debut": "09:00", "heure_fin": "18:00"}
                for j in range(1, 7)], retour=False)
    print("Horaires de la semaine posés.")

    awa = Session(base, anon, *comptes["Atelier Ndaari"])
    atelier = fiches["Atelier Ndaari"]["id"]
    bapteme = awa.get(f"/rest/v1/prestations?select=id&prestataire_id=eq.{atelier}&titre=eq.{quote('Décoration de baptême')}")
    if not bapteme:
        modele = awa.get(f"/rest/v1/prestations?select=*&prestataire_id=eq.{atelier}&limit=1")[0]
        bapteme = awa.post("/rest/v1/prestations", {
            "prestataire_id": atelier,
            "titre": "Décoration de baptême",
            "description": "Arche florale, tentures et centres de table pour le ngénte, "
                           "installés le matin et démontés le soir.",
            "mecanique": "devis", "forme": "journee", "regle_prix": "devis",
            "champs": modele["champs"], "actif": True,
        })
    bapteme = bapteme[0]["id"]

    fatou = Session(base, anon, *comptes["Salon Jéri"])
    salon = fiches["Salon Jéri"]["id"]
    coiffure = fatou.get(f"/rest/v1/prestations?select=*,prestation_options(*)&prestataire_id=eq.{salon}")[0]
    fatou.patch(f"/rest/v1/prestations?id=eq.{coiffure['id']}", {"accepte_recurrence": True})
    print("Prestations réglées.")

    # ------------------------------------------------------------------
    # Le client.
    # ------------------------------------------------------------------
    client = Session(base, anon, CLIENT, motdepasse_client)
    if client.get("/rest/v1/reservations?select=id&limit=1"):
        print("Le client a déjà une activité : scénario ignoré.")
        return

    client.post("/rest/v1/favoris", {"profil_id": client.uid, "prestataire_id": salon}, retour=False)

    # Une question au traiteur, avant toute réservation.
    traiteur = fiches["Cuisine Yaay Fall"]["id"]
    conversation = client.rpc("ouvrir_conversation", {"prestataire": traiteur})
    client.post("/rest/v1/messages", {"conversation_id": conversation, "auteur_id": client.uid,
                                      "contenu": "Bonjour, vous faites le thiéboudienne pour 80 personnes ?"},
                retour=False)
    yaay = Session(base, anon, *comptes["Cuisine Yaay Fall"])
    yaay.post("/rest/v1/messages", {"conversation_id": conversation, "auteur_id": yaay.uid,
                                    "contenu": "Oui, bien sûr. Quelle date et quel quartier ?"}, retour=False)

    # La demande, le devis, l'acceptation.
    presta_traiteur = client.get(f"/rest/v1/prestations?select=*&prestataire_id=eq.{traiteur}")[0]
    reponses = reponses_requises(presta_traiteur["champs"], "Ouakam, Dakar", prefere="Baptême")
    jour = jour_libre(client, traiteur, date.today() + timedelta(days=21))
    demande = client.post("/rest/v1/reservations", {
        "prestataire_id": traiteur, "client_id": client.uid, "prestation_id": presta_traiteur["id"],
        "date_evenement": jour.isoformat(), "type_creneau": "journee", "reponses": reponses,
        "lieu": "Ouakam, Dakar", "nb_personnes": 80,
        "message": "Thiéboudienne pour 80, baptême. Boissons à prévoir aussi.",
    })[0]
    devis = yaay.rpc("proposer_devis", {
        "reservation": demande["id"],
        "lignes": [{"libelle": "Thiéboudienne, 80 couverts", "montant_fcfa": 320000},
                   {"libelle": "Boissons", "montant_fcfa": 60000},
                   {"libelle": "Service (3 personnes)", "montant_fcfa": 45000}],
        "message": "Vaisselle comprise. Livraison à Ouakam offerte.",
        "validite_jours": 7,
    })
    client.rpc("repondre_devis", {"proposition": devis, "accepter": True})
    print(f"Traiteur : devis accepté pour le {jour:%d/%m}.")

    # Une coiffure réservée directement, avec une option.
    duree = coiffure["duree_minutes"] or 90
    longueur = next((c for c in coiffure["champs"] if c["type"] == "choix"), None)
    jour = jour_libre(client, salon, date.today() + timedelta(days=1), heure=10, duree=duree)
    client.post("/rest/v1/reservations", {
        "prestataire_id": salon, "client_id": client.uid, "prestation_id": coiffure["id"],
        "date_evenement": jour.isoformat(), "type_creneau": "horaire",
        "heure_debut": "10:00", "duree_heures": duree / 60,
        "reponses": {longueur["cle"]: longueur["choix"][-1]} if longueur else {},
        "options_choisies": [{"id": o["id"], "quantite": 1} for o in coiffure["prestation_options"][:1]],
    }, retour=False)
    print(f"Salon Jéri : coiffure le {jour:%d/%m} à 10 h.")

    # Une série : quatre mardis à 16 h.
    debut = date.today() + timedelta(days=(1 - date.today().weekday()) % 7 or 7)
    for _ in range(6):
        try:
            client.post("/rest/v1/reservations", {
                "prestataire_id": salon, "client_id": client.uid, "prestation_id": coiffure["id"],
                "date_evenement": debut.isoformat(), "type_creneau": "horaire",
                "heure_debut": "16:00", "duree_heures": duree / 60,
                "serie_frequence": "hebdo", "serie_occurrences": 4,
                "message": "Entretien des tresses, chaque semaine.",
            }, retour=False)
            print(f"Salon Jéri : série de 4 mardis à partir du {debut:%d/%m}.")
            break
        except SystemExit as e:
            if "serie_indisponible" not in str(e) and "creneau_indisponible" not in str(e):
                raise
            debut += timedelta(days=7)

    # Un devis de l'Atelier Ndaari, laissé en attente de réponse.
    jour = jour_libre(client, atelier, date.today() + timedelta(days=14))
    presta_bapteme = client.get(f"/rest/v1/prestations?select=champs&id=eq.{bapteme}")[0]
    reponses = reponses_requises(presta_bapteme["champs"], "Sacré-Cœur 3, Dakar", prefere="Baptême")
    demande = client.post("/rest/v1/reservations", {
        "prestataire_id": atelier, "client_id": client.uid, "prestation_id": bapteme,
        "date_evenement": jour.isoformat(), "type_creneau": "journee", "reponses": reponses,
        "lieu": "Sacré-Cœur 3, Dakar", "nb_personnes": 120,
        "message": "Thème blanc et or, arche de fleurs à l'entrée.",
    })[0]
    awa.rpc("proposer_devis", {
        "reservation": demande["id"],
        "lignes": [{"libelle": "Arche florale et tentures", "montant_fcfa": 220000},
                   {"libelle": "Centres de table (12)", "montant_fcfa": 96000},
                   {"libelle": "Installation et démontage", "montant_fcfa": 34000}],
        "message": "Fleurs fraîches du marché de Castors, livrées le matin même.",
        "validite_jours": 14,
    })
    print(f"Atelier Ndaari : devis en attente pour le {jour:%d/%m}.")
    print("\nScénario en place.")


if __name__ == "__main__":
    main()
