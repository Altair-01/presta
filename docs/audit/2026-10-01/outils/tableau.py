"""Chiffres du tableau de bord (section 36 de la mission), tirés du registre.

    python3 docs/audit/2026-10-01/outils/tableau.py   → tableau.json
"""
import json
import re
from collections import Counter
from pathlib import Path

import registre as R

ICI = Path(__file__).resolve().parent
STATUTS = ['PASS', 'FAIL', 'BLOCKED', 'PARTIAL', 'N/A']
GRAVITES = ['Critical', 'High', 'Medium', 'Low', 'Informational']


def prefixe(t):
    return t['ID'].split('-')[0]


def texte(t):
    return ' '.join(str(t[k]) for k in ('Plateforme', 'Module', 'Use Case', 'Test', 'Evidence')).lower()


# Domaines demandés par la mission ; un test peut compter dans plusieurs.
DOMAINES = {
    'Web': lambda t: prefixe(t) == 'WEB' or (prefixe(t) == 'A11Y' and 'web' in t['Plateforme'].lower()),
    'API': lambda t: prefixe(t) in ('API', 'FRAUD', 'PAY', 'UPL', 'AUTHZ', 'ERR'),
    'iOS': lambda t: prefixe(t) == 'IOS' or ('ios' in t['Plateforme'].lower() and prefixe(t) in ('PERM', 'DL', 'NOTIF', 'PERF', 'A11Y')),
    'Android': lambda t: prefixe(t) == 'AND' or ('android' in t['Plateforme'].lower() and prefixe(t) in ('PERM', 'DL', 'NOTIF', 'PERF', 'A11Y')),
    'Admin': lambda t: bool(re.search(r'\badmin|équipe|super admin', texte(t))),
    'E2E': lambda t: 'e2e/' in str(t['Evidence']) or 'playwright' in texte(t),
    'Security': lambda t: prefixe(t) in ('SES', 'AUTHZ', 'SEC', 'UPL', 'FRAUD', 'ERR'),
    'Performance': lambda t: prefixe(t) == 'PERF',
    'Privacy': lambda t: prefixe(t) == 'RGPD' or prefixe(t) == 'NOTIF',
    'Code / CI-CD': lambda t: prefixe(t) in ('CODE', 'CICD'),
}


def etat_anomalie(a):
    s = a['Statut'].lower()
    if s.startswith('corrigée') or s.startswith('corrigé'):
        return 'corrigée'
    if 'partiellement' in s or 'code prêt' in s:
        return 'en partie'
    if s.startswith('ouverte'):
        return 'ouverte'
    return 'constat'


def calculer():
    tests, anomalies = R.TESTS, R.ANOMALIES
    statuts = Counter(t['Statut'] for t in tests)
    gravites = Counter(a['Sévérité'] for a in anomalies)
    etats = Counter(etat_anomalie(a) for a in anomalies)
    par_gravite_etat = {g: dict(Counter(etat_anomalie(a) for a in anomalies if a['Sévérité'] == g)) for g in GRAVITES}
    domaines = {}
    for nom, f in DOMAINES.items():
        c = Counter(t['Statut'] for t in tests if f(t))
        domaines[nom] = {s: c.get(s, 0) for s in STATUTS} | {'total': sum(c.values())}
    ouvertes = [{'id': a['ID'], 'titre': a['Titre'], 'gravite': a['Sévérité'], 'statut': a['Statut']}
                for a in anomalies if etat_anomalie(a) in ('ouverte', 'en partie')]
    a_deployer = [{'id': a['ID'], 'titre': a['Titre'], 'gravite': a['Sévérité'], 'statut': a['Statut']}
                  for a in anomalies if etat_anomalie(a) == 'corrigée' and re.search(r'pousser|build|déployer', a['Statut'])]
    return {
        'tests': {'total': len(tests)} | {s: statuts.get(s, 0) for s in STATUTS},
        'anomalies': {'total': len(anomalies)} | {g: gravites.get(g, 0) for g in GRAVITES},
        'etats_anomalies': dict(etats),
        'gravite_etat': par_gravite_etat,
        'domaines': domaines,
        'ouvertes': ouvertes,
        'a_deployer': a_deployer,
    }


if __name__ == '__main__':
    d = calculer()
    (ICI.parent / 'tableau.json').write_text(json.dumps(d, ensure_ascii=False, indent=1))
    print(json.dumps({k: d[k] for k in ('tests', 'anomalies', 'etats_anomalies')}, ensure_ascii=False))
    for nom, v in d['domaines'].items():
        print(f"{nom:14} {v}")
