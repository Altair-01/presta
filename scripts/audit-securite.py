#!/usr/bin/env python3
"""Tests d'attaque de l'authentification et des autorisations — base LOCALE uniquement.

Jetons falsifiés, expirés, signés ailleurs ; accès croisé entre utilisateurs ;
visiteur anonyme ; stockage privé ; rejeu et rotation des jetons de
rafraîchissement ; déconnexion locale et globale ; changement de mot de passe ;
lien de réinitialisation à usage unique ; « salle blanche » (un second
utilisateur ne voit rien du premier).

    supabase start
    python3 scripts/audit-securite.py

Le script refuse de viser autre chose que 127.0.0.1 : il crée des comptes,
forge des jetons et tente des écritures interdites.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.request

ETAT = json.loads(subprocess.run(['supabase', 'status', '-o', 'json'], capture_output=True, text=True,
                                 cwd=__file__.rsplit('/scripts/', 1)[0]).stdout)
API = ETAT['API_URL']
if not API.startswith('http://127.0.0.1'):
    sys.exit(f'Refusé : {API} n’est pas la base locale.')
ANON, SERVICE, SECRET_JWT, MAILPIT = ETAT['ANON_KEY'], ETAT['SERVICE_ROLE_KEY'], ETAT['JWT_SECRET'], ETAT['MAILPIT_URL']

resultats = []


def verifier(nom, ok, detail=''):
    resultats.append((nom, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {nom}{'  — ' + detail if detail else ''}")


def noter(nom, constate, detail=''):
    """Comportement de la plateforme, documenté plutôt que jugé."""
    print(f"NOTE  {nom} : {'constaté' if constate else 'non constaté'}{'  — ' + detail if detail else ''}")


def http(methode, chemin, corps=None, jeton=None, cle=ANON, entetes=None):
    req = urllib.request.Request(API + chemin, method=methode,
                                 data=json.dumps(corps).encode() if corps is not None else None)
    req.add_header('apikey', cle)
    req.add_header('Authorization', f'Bearer {jeton or cle}')
    req.add_header('Content-Type', 'application/json')
    for k, v in (entetes or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req) as r:
            texte = r.read().decode()
            return r.status, (json.loads(texte) if texte.strip() else None)
    except urllib.error.HTTPError as e:
        texte = e.read().decode()
        try:
            return e.code, json.loads(texte)
        except json.JSONDecodeError:
            return e.code, texte


def b64(x):
    return base64.urlsafe_b64encode(x).rstrip(b'=').decode()


def signer(charge, secret=SECRET_JWT, alg='HS256'):
    tete = b64(json.dumps({'alg': alg, 'typ': 'JWT'}).encode())
    corps = b64(json.dumps(charge).encode())
    if alg == 'none':
        return f'{tete}.{corps}.'
    sig = hmac.new(secret.encode(), f'{tete}.{corps}'.encode(), hashlib.sha256).digest()
    return f'{tete}.{corps}.{b64(sig)}'


def charge_de(jeton):
    p = jeton.split('.')[1]
    return json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))


def connexion(email, mdp):
    s, d = http('POST', '/auth/v1/token?grant_type=password', {'email': email, 'password': mdp})
    assert s == 200, (email, s, d)
    return d


def rafraichir(rt):
    return http('POST', '/auth/v1/token?grant_type=refresh_token', {'refresh_token': rt})


def lignes(table, jeton, filtre=''):
    s, d = http('GET', f'/rest/v1/{table}?select=*{filtre}', jeton=jeton)
    return s, (d if isinstance(d, list) else [])


# ---------------------------------------------------------------------------
# Comptes de test (créés ici, supprimés à la fin).
# ---------------------------------------------------------------------------
MDP = 'Audit' + secrets.token_hex(4) + '9a'
comptes = {}
for nom, role in [('a', 'client'), ('b', 'client'), ('p', 'prestataire')]:
    email = f'audit-{nom}-{secrets.token_hex(3)}@audit.test'
    s, d = http('POST', '/auth/v1/admin/users', {
        'email': email, 'password': MDP, 'email_confirm': True,
        'user_metadata': {'role': role, 'nom_complet': f'Audit {nom.upper()}'}}, cle=SERVICE)
    assert s in (200, 201), d
    comptes[nom] = {'id': d['id'], 'email': email}

try:
    A = connexion(comptes['a']['email'], MDP)
    B = connexion(comptes['b']['email'], MDP)
    P = connexion(comptes['p']['email'], MDP)
    ja, jb, jp = A['access_token'], B['access_token'], P['access_token']

    # Un prestataire vérifié appartenant à quelqu'un d'autre, et sa conversation avec A.
    _, fiches = lignes('prestataires', SERVICE, '&verifie=eq.true&limit=1')
    if not fiches or os.environ.get('AUDIT_FICHE_TEMPORAIRE'):
        # Base neuve (CI, `supabase db reset`) : aucune fiche publiée. On en crée une, effacée à la
        # fin avec son compte.
        email = f'audit-v-{secrets.token_hex(3)}@audit.test'
        s, d = http('POST', '/auth/v1/admin/users', {
            'email': email, 'password': MDP, 'email_confirm': True,
            'user_metadata': {'role': 'prestataire', 'nom_complet': 'Audit V'}}, cle=SERVICE)
        assert s in (200, 201), d
        comptes['v'] = {'id': d['id'], 'email': email}
        _, metiers = lignes('categories', SERVICE, '&parent_id=not.is.null&slug=not.like.autre-*&limit=1')
        s, fiches = http('POST', '/rest/v1/prestataires', {
            'profil_id': d['id'], 'category_id': metiers[0]['id'], 'nom_entreprise': 'Atelier Audit',
            'region': 'dakar', 'verifie': True, 'verifie_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())},
            cle=SERVICE, entetes={'Prefer': 'return=representation'})
        assert s in (200, 201) and fiches, fiches
    autre_fiche = fiches[0]['id']
    s, conv = http('POST', '/rest/v1/rpc/ouvrir_conversation', {'prestataire': autre_fiche}, jeton=ja)
    http('POST', '/rest/v1/messages', {'conversation_id': conv, 'auteur_id': A['user']['id'],
                                       'contenu': 'Message privé de A'}, jeton=ja)
    http('POST', '/rest/v1/favoris', {'profil_id': A['user']['id'], 'prestataire_id': autre_fiche}, jeton=ja)

    print('\n# Jetons (JWT)')
    c = charge_de(ja)
    verifier('Algorithme de signature', True, f"HS256, exp {c['exp'] - c['iat']} s, aud {c.get('aud')}, iss {c.get('iss')}")
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton=ja)
    verifier('Jeton valide accepté', s == 200)
    trafique = ja.split('.')
    ch = charge_de(ja); ch['sub'] = B['user']['id']
    trafique[1] = b64(json.dumps(ch).encode())
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton='.'.join(trafique))
    verifier('Claims modifiés sans nouvelle signature → refusé', s == 401, f'HTTP {s}')
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton=signer({**charge_de(ja), 'sub': B['user']['id']}, alg='none'))
    verifier('alg=none → refusé', s == 401, f'HTTP {s}')
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton=signer(charge_de(ja), secret='autre-application-' + secrets.token_hex(16)))
    verifier('Signé par une autre application → refusé', s == 401, f'HTTP {s}')
    maintenant = int(time.time())
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton=signer({**charge_de(ja), 'iat': maintenant - 7200, 'exp': maintenant - 3600}))
    verifier('Jeton expiré → refusé', s == 401, f'HTTP {s}')
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton='pas.un.jwt')
    verifier('Jeton malformé → refusé', s == 401, f'HTTP {s}')
    s, d = http('GET', '/auth/v1/user', jeton=signer({**charge_de(ja), 'iat': maintenant - 7200, 'exp': maintenant - 3600}))
    verifier('Réponse d’erreur sans le jeton', s in (401, 403) and ja[:20] not in json.dumps(d), f'HTTP {s}')

    print('\n# Vol de jeton : le jeton de A ne donne que les droits de A')
    for table in ['messages', 'favoris', 'reservations', 'conversations', 'notifications']:
        _, d = lignes(table, jb)
        fuite = [x for x in d if A['user']['id'] in json.dumps(x)]
        verifier(f'B ne voit rien de A dans {table}', not fuite, f'{len(fuite)} ligne(s)')
    s, _ = http('POST', '/rest/v1/messages', {'conversation_id': conv, 'auteur_id': B['user']['id'], 'contenu': 'intrus'}, jeton=jb)
    verifier('B n’écrit pas dans la conversation de A', s in (401, 403), f'HTTP {s}')
    s, _ = http('POST', '/rest/v1/messages', {'conversation_id': conv, 'auteur_id': A['user']['id'], 'contenu': 'usurpation'}, jeton=jb)
    verifier('B n’écrit pas au nom de A', s in (401, 403), f'HTTP {s}')
    s, d = http('PATCH', f"/rest/v1/profils?id=eq.{A['user']['id']}", {'nom_complet': 'pirate'}, jeton=jb, entetes={'Prefer': 'return=representation'})
    verifier('B ne modifie pas le profil de A', s in (401, 403) or d == [], f'HTTP {s}')
    s, d = http('PATCH', f"/rest/v1/profils?id=eq.{B['user']['id']}", {'role': 'admin'}, jeton=jb, entetes={'Prefer': 'return=representation'})
    _, moi = lignes('profils', SERVICE, f"&id=eq.{B['user']['id']}")
    verifier('B ne se donne pas le rôle admin', moi[0]['role'] != 'admin', f"rôle {moi[0]['role']}")

    print('\n# Rôles : client, prestataire, équipe')
    s, _ = http('POST', '/rest/v1/prestations', {'prestataire_id': autre_fiche, 'titre': 'x', 'mecanique': 'demande',
                                                 'forme': 'journee', 'regle_prix': 'devis', 'champs': []}, jeton=ja)
    verifier('Client → créer une prestation chez un autre : refusé', s in (401, 403), f'HTTP {s}')
    s, _ = http('POST', '/rest/v1/prestataires', {'profil_id': A['user']['id'], 'category_id': fiches[0]['category_id'],
                                                  'nom_entreprise': 'Client déguisé', 'region': 'dakar'}, jeton=ja)
    verifier('Client → créer une fiche prestataire : refusé', s in (401, 403), f'HTTP {s}')
    s, _ = http('POST', '/rest/v1/prestataires', {'profil_id': P['user']['id'], 'category_id': fiches[0]['category_id'],
                                                  'nom_entreprise': 'Audit P', 'region': 'dakar', 'verifie': True}, jeton=jp)
    verifier('Prestataire → se créer déjà vérifié : refusé', s in (401, 403), f'HTTP {s}')
    s, _ = http('POST', '/rest/v1/prestataires', {'profil_id': P['user']['id'], 'category_id': fiches[0]['category_id'],
                                                  'nom_entreprise': 'Audit P', 'region': 'dakar'}, jeton=jp)
    _, mafiche = lignes('prestataires', jp, f"&profil_id=eq.{P['user']['id']}")
    s, d = http('PATCH', f"/rest/v1/prestataires?id=eq.{mafiche[0]['id']}", {'verifie': True}, jeton=jp, entetes={'Prefer': 'return=representation'})
    _, mafiche = lignes('prestataires', SERVICE, f"&profil_id=eq.{P['user']['id']}")
    verifier('Prestataire → s’attribuer le badge : refusé', not mafiche[0]['verifie'], f'HTTP {s}')
    s, d = http('PATCH', f'/rest/v1/prestataires?id=eq.{autre_fiche}', {'description': 'piraté'}, jeton=jp, entetes={'Prefer': 'return=representation'})
    verifier('Prestataire → modifier la fiche d’un autre : refusé', s in (401, 403) or d == [], f'HTTP {s}')
    s, d = http('POST', '/rest/v1/rpc/examiner_verification', {'prestataire': mafiche[0]['id'], 'valider': True}, jeton=jp)
    verifier('Prestataire → valider son propre dossier : refusé', s >= 400, f"HTTP {s} {d.get('hint') if isinstance(d, dict) else ''}")
    s, d = http('POST', '/rest/v1/rpc/dossiers_a_examiner', {}, jeton=ja)
    verifier('Client → liste des dossiers de l’équipe : vide', s == 200 and d == [], f'{len(d or [])} dossier(s)')

    print('\n# Visiteur anonyme')
    for table in ['profils', 'messages', 'reservations', 'conversations', 'favoris', 'notifications',
                  'pieces_verification', 'verifications', 'appareils', 'propositions']:
        s, d = http('GET', f'/rest/v1/{table}?select=*&limit=5')
        verifier(f'Anonyme → {table} : rien', s in (401, 403) or d == [], f'HTTP {s}, {len(d) if isinstance(d, list) else "-"} ligne(s)')
    s, d = http('GET', '/rest/v1/prestataires?select=id,verifie&verifie=eq.false')
    verifier('Anonyme → fiches non vérifiées : rien', d == [], f'{len(d or [])} ligne(s)')

    print('\n# Stockage privé')
    s, d = http('POST', f'/storage/v1/object/list/messages', {'prefix': conv}, jeton=jb)
    verifier('B → liste des pièces jointes de A : rien', s >= 400 or d == [], f'HTTP {s}')
    s, d = http('POST', f'/storage/v1/object/sign/messages/{conv}/x.jpg', {'expiresIn': 60}, jeton=jb)
    verifier('B → URL signée d’une pièce jointe de A : refusée', s >= 400, f'HTTP {s}')
    s, d = http('POST', f"/storage/v1/object/sign/verifications/{autre_fiche}/identite_recto.jpg", {'expiresIn': 60}, jeton=ja)
    verifier('Client → pièce d’identité d’un prestataire : refusée', s >= 400, f'HTTP {s}')
    s, d = http('POST', f"/storage/v1/object/sign/verifications/{autre_fiche}/identite_recto.jpg", {'expiresIn': 60})
    verifier('Anonyme → pièce d’identité : refusée', s >= 400, f'HTTP {s}')

    print('\n# Jetons de rafraîchissement')
    s1 = connexion(comptes['a']['email'], MDP)
    s, r1 = rafraichir(s1['refresh_token'])
    verifier('Rafraîchissement → nouveau jeton', s == 200 and r1['refresh_token'] != s1['refresh_token'], 'rotation active')
    s, _ = rafraichir('faux-' + secrets.token_hex(8))
    verifier('Jeton de rafraîchissement falsifié → refusé', s >= 400, f'HTTP {s}')
    _, r2 = rafraichir(r1['refresh_token'])
    time.sleep(11)
    s, _ = rafraichir(s1['refresh_token'])
    verifier('Jeton d’une génération antérieure réutilisé après 10 s → refusé', s >= 400, f'HTTP {s}')
    s, _ = rafraichir(r2['refresh_token'])
    noter('Rejeu détecté : la session en cours n’est pas révoquée', s == 200,
          'comportement du serveur d’authentification Supabase, non réglable')
    s0 = connexion(comptes['a']['email'], MDP)
    _, f1 = rafraichir(s0['refresh_token'])
    time.sleep(11)
    s, x = rafraichir(s0['refresh_token'])
    noter('Parent direct du jeton actif toléré (réponse perdue)', s == 200 and x['refresh_token'] == f1['refresh_token'],
          'renvoie le jeton actif, pas une nouvelle branche')

    print('\n# Déconnexion')
    d1 = connexion(comptes['b']['email'], MDP)
    d2 = connexion(comptes['b']['email'], MDP)
    s, _ = http('POST', '/auth/v1/logout?scope=local', {}, jeton=d1['access_token'])
    s1, _ = rafraichir(d1['refresh_token'])
    s2, x2 = rafraichir(d2['refresh_token'])
    verifier('Déconnexion locale : cet appareil révoqué', s1 >= 400, f'HTTP {s1}')
    verifier('Déconnexion locale : l’autre appareil reste connecté', s2 == 200, f'HTTP {s2}')
    s, _ = http('GET', '/rest/v1/profils?select=id', jeton=d1['access_token'])
    verifier('Jeton d’accès après déconnexion : valable jusqu’à son expiration (1 h, sans état)', True, f'HTTP {s} — comportement Supabase')
    s, _ = http('POST', '/auth/v1/logout?scope=global', {}, jeton=x2['access_token'])
    s3, _ = rafraichir(x2['refresh_token'])
    verifier('Déconnexion globale : tous les appareils révoqués', s3 >= 400, f'HTTP {s3}')

    print('\n# Changement de mot de passe')
    e1 = connexion(comptes['b']['email'], MDP)
    e2 = connexion(comptes['b']['email'], MDP)
    nouveau = MDP + 'X1'
    s, _ = http('PUT', '/auth/v1/user', {'password': nouveau}, jeton=e1['access_token'])
    verifier('Changement de mot de passe accepté', s == 200, f'HTTP {s}')
    s, _ = http('POST', '/auth/v1/logout?scope=others', {}, jeton=e1['access_token'])
    s2, _ = rafraichir(e2['refresh_token'])
    verifier('Après changement + « others » : l’autre appareil est déconnecté', s2 >= 400, f'HTTP {s2}')
    s, _ = http('POST', '/auth/v1/token?grant_type=password', {'email': comptes['b']['email'], 'password': MDP})
    verifier('Ancien mot de passe refusé', s == 400, f'HTTP {s}')
    s, _ = http('POST', '/auth/v1/signup', {'email': f'faible-{secrets.token_hex(3)}@audit.test', 'password': 'abcdef'})
    verifier('Mot de passe faible refusé par le serveur (base locale)', s >= 400, f'HTTP {s}')

    print('\n# Réinitialisation du mot de passe')
    s, _ = http('POST', '/auth/v1/recover', {'email': comptes['a']['email']})
    time.sleep(2)
    with urllib.request.urlopen(f"{MAILPIT}/api/v1/search?query=to:{comptes['a']['email']}") as r:
        courriels = json.loads(r.read())['messages']
    with urllib.request.urlopen(f"{MAILPIT}/api/v1/message/{courriels[0]['ID']}") as r:
        corps = json.loads(r.read())
    lien = re.search(r'token=([a-f0-9]+)&amp;type=recovery|token=([a-f0-9]+)&type=recovery', corps.get('HTML', '') + corps.get('Text', ''))
    jeton_lien = next(g for g in lien.groups() if g)
    verifier('Lien de réinitialisation : jeton aléatoire long', len(jeton_lien) >= 40, f'{len(jeton_lien)} caractères')
    s, _ = http('POST', '/auth/v1/verify', {'type': 'recovery', 'token_hash': jeton_lien[:-2] + ('00' if jeton_lien[-2:] != '00' else '11')})
    verifier('Lien modifié → refusé', s >= 400, f'HTTP {s}')
    s, v1 = http('POST', '/auth/v1/verify', {'type': 'recovery', 'token_hash': jeton_lien})
    verifier('Lien valide → session de récupération', s == 200 and 'access_token' in v1, f'HTTP {s}')
    s, _ = http('POST', '/auth/v1/verify', {'type': 'recovery', 'token_hash': jeton_lien})
    verifier('Lien déjà utilisé → refusé', s >= 400, f'HTTP {s}')

    print('\n# Salle blanche : un second utilisateur sur le même « navigateur »')
    for table in ['messages', 'favoris', 'conversations', 'reservations', 'notifications']:
        _, d = lignes(table, jb)
        verifier(f'B après A : {table} sans trace de A', not any(A['user']['id'] in json.dumps(x) or 'Message privé de A' in json.dumps(x) for x in d))
finally:
    for c in comptes.values():
        http('DELETE', f"/auth/v1/admin/users/{c['id']}", cle=SERVICE)


# ─── Invariants de la base, lus dans le catalogue Postgres ─────────────────
# Ils protègent de l'oubli : une table sans RLS, une fonction privilégiée sans
# garde ou ouverte aux visiteurs, un droit d'écriture laissé à anon.
def sql(requete):
    sortie = subprocess.run(['docker', 'exec', '-i', 'supabase_db_presta', 'psql', '-U', 'postgres', '-At', '-c', requete],
                            capture_output=True, text=True, check=True).stdout
    return [ligne for ligne in sortie.splitlines() if ligne]


if not ETAT['DB_URL'].startswith('postgresql://postgres:postgres@127.0.0.1'):
    sys.exit('Refusé : la base n’est pas locale.')
print('\n# Invariants de la base')
FONCTIONS_PUBLIQUES = {'a_la_permission', 'calendrier_prestataire', 'compte_actif', 'creneau_disponible', 'est_contrepartie',
                       'est_participant', 'fil_ouvert', 'is_admin', 'parametre_entier', 'rechercher_prestataires', 'signature_avis',
                       # Trois durées de session (le proxy du site les lit avant toute connexion).
                       'limites_session',
                       # Fiches publiques pour le plan du site : ce que la recherche montre déjà.
                       'seo_fiches',
                       # Remontée d'erreurs du site et de l'appli, visiteurs compris : masquée et bornée.
                       'signaler_erreur',
                       # Vérification avant chaque requête REST (db_pre_request), visiteurs compris.
                       'verifier_session'}
RESERVEES_AU_SERVEUR = ['journaliser', 'permission_de', 'admin_bloquer', 'envoyer_expo', 'notifier_litige',
                        'consigner_suppression_compte', 'preparer_suppression_compte', 'anonymiser_compte', 'langue_de',
                        'envoyer_email', 'email_souhaite', 'auth_telephone_confirme']
TABLES_ADMIN = ['admin_membres', 'admin_roles', 'admin_permissions', 'admin_role_permissions', 'journal_admin', 'signalements',
                'envois_push', 'litiges', 'litige_messages', 'parametres', 'demandes_donnees', 'langues_profils']
FONCTIONS = "from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'"
TABLES = "from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'"

x = sql(f"select c.relname {TABLES} and c.relkind in ('r', 'p') and not c.relrowsecurity")
verifier('Toutes les tables publiques ont la RLS', not x, ', '.join(x))
x = sql(f"select p.proname {FONCTIONS} and p.prosecdef and not exists "
        "(select 1 from unnest(coalesce(p.proconfig, '{}')) r where r like 'search_path=%')")
verifier('Fonctions SECURITY DEFINER : search_path fixé', not x, ', '.join(x))
x = sql(f"select p.proname {FONCTIONS} and p.proname like 'admin\\_%' and has_function_privilege('authenticated', p.oid, 'execute') "
        "and p.prosrc not like '%exiger(%' and p.prosrc not like '%a_la_permission(%' and p.prosrc not like '%is_admin()%' "
        "and not (p.proname = 'admin_moi' and p.prosrc like '%profil_id = auth.uid()%')")
verifier('Fonctions admin_* : toutes gardées par une permission', not x, ', '.join(x))
x = sql(f"select distinct p.proname {FONCTIONS} and p.prosecdef and p.prorettype <> 'trigger'::regtype "
        "and has_function_privilege('anon', p.oid, 'execute')")
verifier('Visiteur : seules les fonctions privilégiées prévues', set(x) <= FONCTIONS_PUBLIQUES, ', '.join(sorted(set(x) - FONCTIONS_PUBLIQUES)))
x = sql(f"select distinct p.proname {FONCTIONS} and p.proname in ({', '.join(repr(f) for f in RESERVEES_AU_SERVEUR)}) "
        "and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))")
verifier('Fonctions réservées au serveur : inaccessibles aux utilisateurs', not x, ', '.join(x))
x = sql(f"select c.relname {TABLES} and c.relkind in ('r', 'p', 'v', 'm') and ("
        "has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE') "
        "or has_table_privilege('anon', c.oid, 'DELETE') or has_table_privilege('anon', c.oid, 'TRUNCATE'))")
verifier('Visiteur : aucun droit d’écriture sur les tables', not x, ', '.join(x))
x = sql(f"select c.relname {TABLES} and c.relkind in ('r', 'p') and has_table_privilege('authenticated', c.oid, 'TRUNCATE')")
verifier('Aucun rôle d’API ne peut vider une table (TRUNCATE ignore la RLS)', not x, ', '.join(x))
x = sql(f"select c.relname {TABLES} and c.relname in ({', '.join(repr(t) for t in TABLES_ADMIN)}) and ("
        "has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'SELECT') "
        "or has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE') "
        "or has_table_privilege('authenticated', c.oid, 'DELETE'))")
verifier('Tables d’administration et langues des comptes : aucun accès direct', not x, ', '.join(x))
x = sql("select tgname from pg_trigger where tgrelid = 'public.journal_admin'::regclass and not tgisinternal")
verifier('Journal d’audit : déclencheurs d’inaltérabilité en place', {'journal_admin_immuable', 'journal_admin_non_vidable'} <= set(x), ', '.join(x))
# Un nom de secret est lisible en clair : jamais une clé à sa place (audit du 16/10, SEC-08 —
# vault.create_secret(secret, nom) appelé aux arguments inversés).
x = sql("select left(name, 4) || '…' from vault.secrets where name ~ '^(re_|sk_|pk_|rk_|SG\\.|ey[A-Za-z0-9_-]{10}|AC[0-9a-f]{32})' or length(name) > 40")
verifier('Coffre (Vault) : aucun nom de secret ne ressemble à une clé', not x, ', '.join(x))
x = sql("select id from storage.buckets where id in ('messages', 'verifications', 'litiges') and not public")
verifier('Compartiments privés : messages, pièces d’identité, litiges', set(x) == {'messages', 'verifications', 'litiges'}, ', '.join(x))

echecs = [r for r in resultats if not r[1]]
print(f"\n{len(resultats) - len(echecs)} PASS, {len(echecs)} FAIL")
sys.exit(1 if echecs else 0)
