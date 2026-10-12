#!/usr/bin/env python3
"""Icônes de l'application, dessinées depuis le logo de l'identité visuelle.

Le logo tient en trois formes sur une grille de 32 : un carré bleu nuit, une
barre crème arrondie, un disque laiton. Plutôt que d'exporter des images à la
main et de les voir dériver, on les redessine ici à la demande.

    python3 apps/mobile/scripts/generer-icones.py

Le dessin se fait quatre fois trop grand puis se réduit : les formes rondes de
Pillow sont crénelées, ce détour leur donne des bords nets.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / 'assets'

NUIT = (13, 17, 51, 255)
CREME = (244, 239, 227, 255)
LAITON = (201, 160, 75, 255)
BLANC = (255, 255, 255, 255)
TRANSPARENT = (0, 0, 0, 0)

SUR = 4  # facteur de suréchantillonnage


def dessiner(taille, fond, teinte_barre, teinte_disque, marge=0.0, coins=0.0):
    """Le logo sur une toile carrée.

    `marge` réduit le logo vers le centre — la zone sûre des icônes Android.
    `coins` arrondit le fond, en fraction du côté.
    """
    g = taille * SUR
    image = Image.new('RGBA', (g, g), TRANSPARENT)
    dessin = ImageDraw.Draw(image)

    if fond is not None:
        if coins:
            dessin.rounded_rectangle([0, 0, g - 1, g - 1], radius=coins * g, fill=fond)
        else:
            dessin.rectangle([0, 0, g - 1, g - 1], fill=fond)

    # Grille du logo : 32 unités de côté, éventuellement rentrée.
    cote = g * (1 - 2 * marge)
    u = cote / 32
    ox = oy = g * marge

    def x(v): return ox + v * u
    def y(v): return oy + v * u

    # Barre : rect x=8 y=6 l=6 h=20 rayon=3
    dessin.rounded_rectangle([x(8), y(6), x(14), y(26)], radius=3 * u, fill=teinte_barre)
    # Disque : centre (17, 13) rayon 7
    dessin.ellipse([x(10), y(6), x(24), y(20)], fill=teinte_disque)

    return image.resize((taille, taille), Image.LANCZOS)


def ecrire(nom, image):
    chemin = ASSETS / nom
    image.save(chemin, 'PNG')
    print(f'{nom:34} {image.size[0]}×{image.size[1]}')


if __name__ == '__main__':
    # iOS : pas de transparence, pas de coins arrondis — le système masque.
    ecrire('icon.png', dessiner(1024, NUIT, CREME, LAITON))

    # Écran de démarrage : le logo seul, le fond vient de app.json — clair depuis le
    # 12/10/2026 (thème Émeraude) : la barre passe en bleu nuit, comme sur le site.
    ecrire('splash-icon.png', dessiner(512, None, NUIT, LAITON, marge=0.22))

    # Android, icône adaptative : le contenu doit tenir dans la zone visible,
    # soit 72 unités sur 108 — d'où la marge.
    ecrire('android-icon-foreground.png',
           dessiner(1024, None, CREME, LAITON, marge=0.25))
    ecrire('android-icon-background.png', dessiner(1024, NUIT, NUIT, NUIT))
    # Version monochrome : Android la teinte lui-même, elle doit être unie.
    ecrire('android-icon-monochrome.png',
           dessiner(1024, None, BLANC, BLANC, marge=0.25))

    # Web.
    ecrire('favicon.png', dessiner(64, NUIT, CREME, LAITON, coins=0.22))
