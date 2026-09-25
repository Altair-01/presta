#!/usr/bin/env python3
"""Génère les deux pages du site à partir de la source commune.

La source (la maquette publiée en aperçu) porte le style et le contenu
français. Ce script en extrait le style, y injecte le sélecteur de langue, et
écrit les deux fichiers servis par Vercel.
"""
import re
from pathlib import Path

SOURCE = Path('/private/tmp/claude-501/-Users-oumar-Desktop-AFIYA/'
              '60141a65-8204-41dd-9c27-40b51bd81369/scratchpad/presta-konnect.html')
SITE = Path('/Users/oumar/Developer/presta/apps/site')

src = SOURCE.read_text()
style = src[:src.index('</style>') + len('</style>')]
corps_fr = src[src.index('</style>') + len('</style>'):src.index('<script>')].strip()

# Le sélecteur ferme la navigation : c'est un lien vers l'autre page, pas une
# section de celle-ci.
BASCULE_FR = '<a class="langue" data-langue="en" href="/en.html" hreflang="en" lang="en">English</a>'
BASCULE_EN = '<a class="langue" data-langue="fr" href="/" hreflang="fr" lang="fr">Français</a>'

STYLE_LANGUE = """
  .langue {
    border: 1px solid var(--trait);
    border-radius: 999px;
    padding: 5px 13px;
    font-size: 14px;
    color: var(--creme-2);
  }
  .langue:hover { color: var(--creme); border-color: var(--creme-3); }
</style>"""

style = style.replace('</style>', STYLE_LANGUE)

corps_fr = corps_fr.replace(
    '<a class="nav-cta" href="#prestataires">Prestataires</a>',
    '<a class="nav-cta" href="#prestataires">Prestataires</a>\n      ' + BASCULE_FR)


def page(langue, corps, description, titre_og, autre):
    alt = ('<link rel="alternate" hreflang="fr" href="https://presta-konnect.vercel.app/">\n'
           '<link rel="alternate" hreflang="en" href="https://presta-konnect.vercel.app/en.html">\n'
           '<link rel="alternate" hreflang="x-default" href="https://presta-konnect.vercel.app/">')
    return f'''<!doctype html>
<html lang="{langue}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="{description}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
{alt}
<meta property="og:type" content="website">
<meta property="og:title" content="Presta Konnect">
<meta property="og:description" content="{titre_og}">
<meta property="og:locale" content="{'fr_SN' if langue == 'fr' else 'en_US'}">
<meta name="theme-color" content="#0D1133">
<script src="menu.js"></script>
{style}
<style>
  html {{ -webkit-text-size-adjust: 100%; }}
  img {{ max-width: 100%; }}
</style>
</head>
<body>
{corps}
</body>
</html>
'''


(SITE / 'index.html').write_text(page(
    'fr', corps_fr,
    "Presta Konnect réunit des prestataires sénégalais dont l'identité et le travail "
    "ont été vérifiés, dans les quatorze régions.",
    "Le bon prestataire, vérifié avant d'arriver chez vous.",
    'en'))

corps_en = (SOURCE.parent / 'corps-en.html').read_text().strip()
corps_en = corps_en.replace(
    '<a class="nav-cta" href="#providers">Providers</a>',
    '<a class="nav-cta" href="#providers">Providers</a>\n      ' + BASCULE_EN)

(SITE / 'en.html').write_text(page(
    'en', corps_en,
    "Presta Konnect brings together Senegalese professionals whose identity and work "
    "have been checked, across all fourteen regions.",
    "The right professional, vetted before they reach your door.",
    'fr'))

print('index.html :', len((SITE / 'index.html').read_text()), 'octets')
print('en.html    :', len((SITE / 'en.html').read_text()), 'octets')
