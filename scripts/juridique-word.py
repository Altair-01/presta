"""Convertit un texte juridique de docs/legal (Markdown simple) en document Word.

    python3 scripts/juridique-word.py <source.md> <cible.docx> <version>

Titres, paragraphes, listes, tableaux ; gras, champs [À COMPLÉTER] surlignés en jaune ;
notes de travail (lignes « > ») encadrées en italique. Appelé par juridique-word.sh.
"""
import re
import sys
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BRUN = RGBColor(0x35, 0x15, 0x0F)
ACCENT = RGBColor(0xC4, 0x43, 0x1F)
GRIS = RGBColor(0x5C, 0x40, 0x38)


def ombrer(pr, couleur):
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), couleur)
    pr.append(shd)


def bordure_gauche(p, couleur='E5532A'):
    bdr = OxmlElement('w:pBdr')
    g = OxmlElement('w:left')
    for k, v in (('val', 'single'), ('sz', '18'), ('space', '8'), ('color', couleur)):
        g.set(qn('w:' + k), v)
    bdr.append(g)
    p._p.get_or_add_pPr().append(bdr)


def en_ligne(p, texte, italique=False, couleur=None, taille=None):
    texte = re.sub(r'\[([^\]]+)\]\((/[^)]*|https?://[^)]*)\)', r'\1', texte)  # liens : le texte seul
    for morceau in re.split(r'(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\])', texte):
        if not morceau:
            continue
        gras = morceau.startswith('**') and morceau.endswith('**')
        code = morceau.startswith('`') and morceau.endswith('`')
        crochet = morceau.startswith('[') and morceau.endswith(']')
        r = p.add_run(morceau[2:-2] if gras else morceau[1:-1] if code else morceau)
        r.bold = gras
        r.italic = italique
        if code:
            r.font.name = 'Consolas'
        if crochet:
            r.font.highlight_color = WD_COLOR_INDEX.YELLOW
        if couleur:
            r.font.color.rgb = couleur
        if taille:
            r.font.size = Pt(taille)


def convertir(source, cible, version):
    doc = Document()
    normal = doc.styles['Normal']
    normal.font.name = 'Calibri'
    normal.font.size = Pt(11)
    normal.font.color.rgb = BRUN
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.15
    for s in doc.sections:
        s.left_margin = s.right_margin = Cm(2.2)
        s.top_margin = s.bottom_margin = Cm(2)
    for niveau, taille in ((1, 20), (2, 14), (3, 12)):
        h = doc.styles[f'Heading {niveau}']
        h.font.name = 'Calibri'
        h.font.size = Pt(taille)
        h.font.bold = True
        h.font.color.rgb = BRUN if niveau == 1 else ACCENT

    lignes = open(source, encoding='utf-8').read().split('\n')
    paragraphe = []

    def vider():
        if paragraphe:
            en_ligne(doc.add_paragraph(), ' '.join(paragraphe))
            paragraphe.clear()

    i = 0
    while i < len(lignes):
        l = lignes[i]
        if not l.strip() or l.strip() == '---':
            vider()
            i += 1
            continue
        m = re.match(r'^(#{1,3}) (.*)', l)
        if m:
            vider()
            doc.add_heading(m.group(2), level=len(m.group(1)))
            i += 1
            continue
        if l.startswith('>'):
            vider()
            courant = []

            def sortir():
                if courant:
                    p = doc.add_paragraph()
                    bordure_gauche(p)
                    ombrer(p._p.get_or_add_pPr(), 'FFF1E6')
                    p.paragraph_format.left_indent = Cm(0.3)
                    en_ligne(p, ' '.join(courant), italique=True, couleur=GRIS, taille=10)
                    courant.clear()

            while i < len(lignes) and lignes[i].startswith('>'):
                b = lignes[i][1:].strip()
                i += 1
                if not b:
                    sortir()
                elif b.startswith('- '):
                    sortir()
                    courant.append('• ' + b[2:])
                else:
                    courant.append(b)
            sortir()
            continue
        if l.startswith('|'):
            vider()
            rangs = []
            while i < len(lignes) and lignes[i].startswith('|'):
                cellules = [c.strip() for c in lignes[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{3,}:?', c) for c in cellules):
                    rangs.append(cellules)
                i += 1
            t = doc.add_table(rows=len(rangs), cols=len(rangs[0]))
            t.style = 'Table Grid'
            for r, rang in enumerate(rangs):
                for c, texte in enumerate(rang):
                    cel = t.cell(r, c)
                    p = cel.paragraphs[0]
                    p.paragraph_format.space_after = Pt(2)
                    en_ligne(p, f'**{texte}**' if r == 0 and not texte.startswith('**') else texte, taille=9.5)
                    if r == 0:
                        ombrer(cel._tc.get_or_add_tcPr(), 'FFE3CC')
            doc.add_paragraph()
            continue
        m = re.match(r'^(\s*)(- \[ \] |- |\d+\. )(.*)', l)
        if m:
            vider()
            retrait, marque, texte = len(m.group(1)), m.group(2), m.group(3)
            i += 1
            while (i < len(lignes) and lignes[i].strip() and lignes[i].startswith(' ' * (retrait + 2))
                   and not re.match(r'^\s*(- |\d+\. )', lignes[i])):
                texte += ' ' + lignes[i].strip()
                i += 1
            style = 'List Number' if marque[0].isdigit() else 'List Bullet'
            if marque == '- [ ] ':
                texte = '☐ ' + texte
            p = doc.add_paragraph(style=style)
            if retrait:
                p.paragraph_format.left_indent = Cm(1.5)
            en_ligne(p, texte)
            continue
        paragraphe.append(l.strip())
        i += 1
    vider()

    pied = doc.sections[0].footer.paragraphs[0]
    pied.text = f'Presta Konnect — projet à faire valider par un avocat — version {version}'
    pied.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for r in pied.runs:
        r.font.size = Pt(8)
        r.font.color.rgb = GRIS
    doc.save(cible)


if __name__ == '__main__':
    convertir(sys.argv[1], sys.argv[2], sys.argv[3])
