# 06 — Qualité du site web

Outils : Playwright 1.63 + axe-core, déjà présents dans le dépôt. Deux suites :
- **campagne d'audit** (`pnpm --filter web test:audit`) : site **compilé en production** et servi en
  local (port 3400) sur la base locale ; projets Chromium, WebKit (Safari), téléphone, Firefox ;
- **suite E2E** (`pnpm --filter web test:e2e`) : site de développement, base locale (49 scénarios
  métier : réservation, clôture, litige, blocage, modération, validation, profil, SEO, anglais…).

## 1. Résultats (16/10/2026)

| Suite | Prévus | Réussis | Échoués | Bloqués | Remarque |
|---|---|---|---|---|---|
| Campagne d'audit — Chromium | 138 | 137 | 0 | 0 | 2 tests périmés **mis à jour** puis réussis (API-014 : second facteur avant le corps ; CAPTCHA-002 : portable obligatoire depuis le 13/10) |
| Campagne d'audit — WebKit (Safari) + téléphone | 7 | 7 | 0 | 0 | |
| Campagne d'audit — Firefox | 13 | 0 | 0 | **13** | Firefox ne démarre pas sur la machine d'audit (« Could not find profile folder », hors bac à sable aussi) : **environnement**, pas l'appli ; réinstallation non faite (téléchargement non autorisé) |
| Suite E2E (développement, métier) | 49 | 49 | 0 | 0 | après corrections, 3,3 min |

Chromium : 1 test sauté volontairement (`test.skip` conditionnel). Total campagne : 158 tests, **144 réussis**, 13 bloqués (Firefox), 1 sauté ; premier passage 142 réussis + 2 échecs périmés corrigés et rejoués.

## 2. Couverture par thème (campagne d'audit, tous réussis sauf Firefox)

| Thème | Tests |
|---|---|
| Responsive et affichage étroit | WEB-018 (téléphone, sans défilement horizontal), A11Y-005 (320 px ≈ zoom 400 %), UX-000…003 (balayage de toutes les pages, toutes tailles, quatre rôles) |
| Navigation, erreurs, pages absentes | WEB-001…003 (404 sans détail technique, identifiants mal formés) |
| Sessions et redirections | WEB-004 (retour conservé), WEB-011 (retour arrière après déconnexion), WEB-012 (deux onglets), WEB-013 (inactivité), SES-001…005 |
| Rôles | WEB-005…007, `06-autorisations` (21 scénarios) |
| Formulaires | WEB-008 (même message, pas d'énumération), WEB-009 (saisies invalides), MDP-001…004 |
| Doubles soumissions | WEB-010 (double clic → un message), `08-fraude` |
| États | ETAT-001 (listes vides), ETAT-002/003/005 (serveur indisponible → message et « Réessayer »), ETAT-004 (hors ligne), WEB-014 (lent), WEB-015 (envoi repris au retour du réseau), WEB-016 |
| Accessibilité | A11Y-001/002 (WCAG 2.1 AA, axe, pages publiques et connectées), A11Y-003/004 (clavier, focus visible), A11Y-006 (erreurs reliées aux champs), A11Y-007 (langue, repères, un seul `h1`) |
| Safari | WEB-019/020, NAV-001…004 |
| Performance | PERF-001 (LCP, CLS, poids, local et 4G lente) — voir 07 |
| SEO | `e2e/seo.spec.ts` (suite E2E) : métadonnées, canonique, `hreflang`, plan du site, données structurées |

## 3. Observations

- Le serveur de production local écrit « The destination stream closed early » quand un test
  quitte une page avant la fin de sa réponse : bruit de test, aucune erreur côté navigateur.
- Le site en ligne répond avec les en-têtes de sécurité attendus (voir 03) ; les nouvelles pages du
  profil redirigent vers la connexion sans session (vérifié en production le 15/10).
- Erreurs « #418 » (hydratation) vues dans la supervision le 13/10 : déjà analysées comme bénignes
  (extensions du navigateur) ; aucune dans les tests.

## 4. Non couvert

- Firefox (bloqué, voir ci-dessus) ; navigateurs Android réels ; appareils physiques.
- Parcours connectés **en production** (aucun compte de test n'y est créé, par règle).
