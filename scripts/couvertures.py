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

from PIL import Image, ImageDraw

NUIT = (13, 17, 51)
SURFACE = (22, 28, 76)
CREME = (244, 239, 227)
LAITON = (201, 160, 75)

LARGEUR, HAUTEUR = 1200, 900
SUR = 2


def _graine(cle: str) -> int:
    return int(hashlib.sha256(cle.encode()).hexdigest()[:8], 16)


def couverture(cle: str) -> bytes:
    """Un aplat bleu nuit, un grand disque plein et le signe du logo.

    Rien de flou, pas de dégradé : des formes nettes aux couleurs de la marque,
    placées différemment pour chaque profil.
    """
    g = _graine(cle)
    l, h = LARGEUR * SUR, HAUTEUR * SUR
    fond = Image.new('RGB', (l, h), NUIT)
    dessin = ImageDraw.Draw(fond)

    # Les cartes n'affichent qu'une bande horizontale au milieu de l'image, et
    # le badge « Vérifié » occupe le coin haut gauche : le signe se place à
    # droite, centré en hauteur.

    # Un grand disque, à peine plus clair que le fond, qui déborde du cadre.
    R = h * (0.62 + (g % 18) / 100)
    cx = l * (0.05 + ((g >> 4) % 25) / 100)
    cy = h * (0.35 + ((g >> 9) % 30) / 100)
    dessin.ellipse([cx - R, cy - R, cx + R, cy + R], fill=SURFACE)

    # Le signe du logo, net : la barre crème et le disque laiton.
    # Le signe s'étend de 0,9 r au-dessus du centre du disque à 1,9 r
    # en dessous : on centre l'ensemble, pas le disque.
    r = h * 0.085
    sx = l * (0.62 + ((g >> 13) % 14) / 100)
    sy = h * 0.5 - r * 0.5
    barre = r * 0.52
    dessin.rounded_rectangle(
        [sx - r * 1.32, sy - r * 0.9, sx - r * 1.32 + barre, sy + r * 1.9],
        radius=barre / 2, fill=CREME)
    dessin.ellipse([sx - r, sy - r, sx + r, sy + r], fill=LAITON)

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
