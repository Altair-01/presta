#!/usr/bin/env python3
"""Icônes de l'application, tirées des fichiers de marque (charte « Orange », 12/10/2026).

Les originaux viennent du handoff « 2a Orange » (`brand/orange/`) et vivent dans
`assets/brand/` : un « P » en trois formes (fût orange profond, panse orange, soleil
jaune), en dégradés. On ne les redessine plus ici ; on en tire les formats attendus
par Expo, pour qu'aucun ne dérive des autres :

    python3 apps/mobile/scripts/generer-icones.py

- icon.png, icon-dark.png : iOS, sans canal alpha (App Store Connect refuse une icône
  qui en porte un, même opaque) ;
- android-icon-foreground.png : icône adaptative (fond #FFFAF5 dans app.json) ;
- android-icon-monochrome.png : silhouette blanche du symbole, qu'Android teinte ;
- splash-icon.png : le symbole seul, le fond vient de app.json.
"""
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / 'assets'
MARQUE = ASSETS / 'brand'


def sans_alpha(nom_source, nom_cible, fond):
    image = Image.open(MARQUE / nom_source).convert('RGBA')
    toile = Image.new('RGBA', image.size, fond)
    toile.alpha_composite(image)
    ecrire(nom_cible, toile.convert('RGB'))


def symbole_centre(taille, part, blanc=False):
    """Le symbole sur une toile transparente, réduit à `part` du côté (zone sûre Android)."""
    symbole = Image.open(MARQUE / 'logo-symbole-transparent-512.png').convert('RGBA')
    cote = round(taille * part)
    symbole = symbole.resize((cote, cote), Image.LANCZOS)
    if blanc:
        symbole = Image.merge('RGBA', (*[Image.new('L', symbole.size, 255)] * 3, symbole.getchannel('A')))
    toile = Image.new('RGBA', (taille, taille), (0, 0, 0, 0))
    toile.alpha_composite(symbole, ((taille - cote) // 2, (taille - cote) // 2))
    return toile


def ecrire(nom, image):
    image.save(ASSETS / nom, 'PNG')
    print(f'{nom:34} {image.size[0]}×{image.size[1]}')


if __name__ == '__main__':
    sans_alpha('app-icon-1024.png', 'icon.png', (255, 250, 245, 255))
    sans_alpha('app-icon-dark-1024.png', 'icon-dark.png', (36, 20, 16, 255))
    ecrire('android-icon-foreground.png',
           Image.open(MARQUE / 'icon-512-maskable.png').convert('RGBA').resize((1024, 1024), Image.LANCZOS))
    ecrire('android-icon-monochrome.png', symbole_centre(1024, 0.5, blanc=True))
    ecrire('splash-icon.png', Image.open(MARQUE / 'logo-symbole-transparent-512.png').convert('RGBA'))
