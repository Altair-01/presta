#!/usr/bin/env python3
"""Images de couverture des profils de démonstration.

Ces profils n'ont pas de photos de chantier, et une carte sans image affiche un
aplat vide. Plutôt que d'emprunter des photos qui ne sont pas les leurs — ce
qui reviendrait à faire passer le travail d'autrui pour le leur —, on dessine
des couvertures graphiques dans les couleurs de la marque. Personne ne les
prendra pour des photographies.

Chaque profil reçoit la sienne : la composition dépend d'une graine tirée de
son nom, donc elle est stable d'une exécution à l'autre.
"""
from io import BytesIO
import hashlib
import math

from PIL import Image, ImageDraw, ImageFilter

NUIT = (13, 17, 51)
SURFACE = (22, 28, 76)
HAUTE = (31, 38, 96)
CREME = (244, 239, 227)
LAITON = (201, 160, 75)
ROSE = (222, 79, 119)

LARGEUR, HAUTEUR = 1200, 900
SUR = 2


def _graine(cle: str) -> int:
    return int(hashlib.sha256(cle.encode()).hexdigest()[:8], 16)


def _degrade(taille, haut, bas):
    """Fond vertical, d'un bleu à l'autre."""
    l, h = taille
    image = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / max(h - 1, 1)
        image.putpixel((0, y), tuple(round(haut[i] + (bas[i] - haut[i]) * t) for i in range(3)))
    return image.resize((l, h), Image.BILINEAR)


def couverture(cle: str) -> bytes:
    """Une composition de disques, dans les couleurs de la marque."""
    g = _graine(cle)
    l, h = LARGEUR * SUR, HAUTEUR * SUR

    fond = _degrade((l, h), HAUTE if g % 2 else SURFACE, NUIT)
    calque = Image.new('RGBA', (l, h), (0, 0, 0, 0))
    dessin = ImageDraw.Draw(calque)

    # Trois disques, dont un seul en laiton : la couleur de la confiance ne se
    # répand pas, elle ponctue.
    teintes = [(LAITON, 210), (CREME, 42), (ROSE, 34)]
    for i, (teinte, alpha) in enumerate(teintes):
        angle = ((g >> (i * 5)) % 360) * math.pi / 180
        rayon = h * (0.30 + ((g >> (i * 3)) % 24) / 100)
        cx = l * 0.5 + math.cos(angle) * l * 0.26
        cy = h * 0.5 + math.sin(angle) * h * 0.22
        dessin.ellipse([cx - rayon, cy - rayon, cx + rayon, cy + rayon], fill=teinte + (alpha,))

    calque = calque.filter(ImageFilter.GaussianBlur(radius=h * 0.035))
    fond = Image.alpha_composite(fond.convert('RGBA'), calque).convert('RGB')

    # Un arc net, repris du disque du logo : il tient la composition.
    net = Image.new('RGBA', (l, h), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(net)
    r = h * 0.19
    cx = l * (0.24 + ((g >> 11) % 40) / 100)
    cy = h * (0.30 + ((g >> 7) % 40) / 100)
    d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=LAITON + (255,))
    barre_l = r * 0.52
    d2.rounded_rectangle(
        [cx - r * 1.32, cy - r * 0.9, cx - r * 1.32 + barre_l, cy + r * 1.9],
        radius=barre_l / 2, fill=CREME + (255,))
    fond = Image.alpha_composite(fond.convert('RGBA'), net).convert('RGB')

    fond = fond.resize((LARGEUR, HAUTEUR), Image.LANCZOS)
    tampon = BytesIO()
    fond.save(tampon, 'JPEG', quality=86, optimize=True)
    return tampon.getvalue()


if __name__ == '__main__':
    import sys
    cle = sys.argv[1] if len(sys.argv) > 1 else 'Atelier Ndaari'
    chemin = f'/tmp/couverture-{cle.replace(" ", "-").lower()}.jpg'
    with open(chemin, 'wb') as f:
        f.write(couverture(cle))
    print(chemin)
