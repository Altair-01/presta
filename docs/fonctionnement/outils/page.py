"""Page HTML publiable de docs/fonctionnement/presta-konnect-fonctionnement.md.

    python3 docs/fonctionnement/outils/page.py   → docs/fonctionnement/presta-konnect-fonctionnement.html

Le Markdown reste la source : la page se régénère à chaque mise à jour, puis se
republie sur https://claude.ai/artifact/AdXWac3AAcNLkc6mCPJTRB (page privée).
"""
from __future__ import annotations

import html
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
SOURCE = ICI.parent / 'presta-konnect-fonctionnement.md'
SORTIE = ICI.parent / 'presta-konnect-fonctionnement.html'

# Mentions d'état du document, de la plus importante pour le juriste à la moins.
STATUTS = [
    ('juridique', 'À valider juridiquement', ('juridiquement',)),
    ('implementer', 'À implémenter', ('implémenter', 'développer')),
    ('decider', 'À décider', ('décider',)),
    ('verifier', 'À vérifier ou à activer', ('vérifier', 'activer')),
]
NOM = {cle: nom for cle, nom, _ in STATUTS}


def types_statut(texte: str) -> list[str]:
    if not re.search(r'(^|\s)À\s', texte):
        return []
    bas = texte.lower()
    return [cle for cle, _, mots in STATUTS if any(m in bas for m in mots)]


def en_ligne(t: str, releves: list[str] | None = None) -> str:
    codes: list[str] = []

    def garder(x):
        codes.append(f'<code>{html.escape(x.group(1), quote=False)}</code>')
        return f'\x00{len(codes) - 1}\x00'

    def gras(x):
        txt = x.group(1)
        types = types_statut(txt)
        if types:
            if releves is not None:
                releves.extend(types)
            return f'<strong class="statut {types[0]}">{txt}</strong>'
        return f'<strong>{txt}</strong>'

    s = re.sub(r'`([^`]+)`', garder, t)
    s = html.escape(s, quote=False)
    s = re.sub(r'\[([^\]]+)\]\(#(\d+)[^)]*\)', lambda x: f'<a href="#s{x.group(2)}">{x.group(1)}</a>', s)
    s = re.sub(r'\*\*(.+?)\*\*', gras, s)
    s = re.sub(r'(?<![\w*])\*(?!\s)([^*]+?)\*(?![\w*])', r'<em>\1</em>', s)
    return re.sub(r'\x00(\d+)\x00', lambda x: codes[int(x.group(1))], s)


def cellules(ligne: str) -> list[str]:
    return [c.strip() for c in ligne.strip().strip('|').split('|')]


def convertir(lignes: list[str]):
    blocs: list[str] = []
    sections: list[tuple[int, str]] = []
    marques: dict[int, set[str]] = {}
    intro: list[str] = []
    titre = ''
    section = 0
    i = 0

    def noter(releves):
        if section and releves:
            marques.setdefault(section, set()).update(releves)

    while i < len(lignes):
        l = lignes[i]
        if not l.strip() or l.strip() == '---':
            i += 1
            continue
        if l.startswith('# '):
            titre = l[2:].strip()
            i += 1
            continue
        if l.startswith('```'):
            corps, i = [], i + 1
            while not lignes[i].startswith('```'):
                corps.append(lignes[i])
                i += 1
            i += 1
            blocs.append(f'<pre><code>{html.escape(chr(10).join(corps), quote=False)}</code></pre>')
            continue
        if l.startswith('## '):
            t = l[3:].strip()
            if t == 'Sommaire':  # remplacé par le sommaire de la page
                i += 1
                while i < len(lignes) and not lignes[i].startswith('## ') and lignes[i].strip() != '---':
                    i += 1
                continue
            m = re.match(r'(\d+)\. (.*)', t)
            if m:
                section = int(m.group(1))
                sections.append((section, m.group(2)))
                blocs.append(f'<h2 id="s{section}"><span class="num">§ {section}</span><span>{en_ligne(m.group(2))}</span></h2>')
            else:
                blocs.append(f'<h2>{en_ligne(t)}</h2>')
            i += 1
            continue
        if l.startswith('### '):
            blocs.append(f'<h3>{en_ligne(l[4:].strip())}</h3>')
            i += 1
            continue
        if l.startswith('>'):
            paragraphes, courant = [], []
            while i < len(lignes) and lignes[i].startswith('>'):
                contenu = lignes[i][1:].strip()
                if contenu:
                    courant.append(contenu)
                elif courant:
                    paragraphes.append(' '.join(courant))
                    courant = []
                i += 1
            if courant:
                paragraphes.append(' '.join(courant))
            cible = intro if not sections else blocs
            cible.append('<div class="note">' + ''.join(f'<p>{en_ligne(p)}</p>' for p in paragraphes) + '</div>')
            continue
        if l.startswith('|'):
            rangs = []
            while i < len(lignes) and lignes[i].startswith('|'):
                rangs.append(cellules(lignes[i]))
                i += 1
            releves: list[str] = []
            tete = ''.join(f'<th scope="col">{en_ligne(c)}</th>' for c in rangs[0])
            corps = ''.join('<tr>' + ''.join(f'<td>{en_ligne(c, releves)}</td>' for c in r) + '</tr>' for r in rangs[2:])
            noter(releves)
            blocs.append(f'<div class="defile"><table><thead><tr>{tete}</tr></thead><tbody>{corps}</tbody></table></div>')
            continue
        image = re.fullmatch(r'!\[([^\]]*)\]\(([^)\s]+\.svg)\)\s*', l)
        if image:  # schéma dessiné : intégré à la page, il suit son thème
            svg = (SOURCE.parent / image.group(2)).read_text()
            blocs.append(f'<figure class="schema">{svg[svg.index("<svg"):].strip()}</figure>')
            i += 1
            continue
        puce = re.match(r'- ', l)
        numero = re.match(r'\d+\. ', l)
        if puce or numero:
            ordonnee = bool(numero)
            items: list[str] = []
            while i < len(lignes):
                x = lignes[i]
                if (ordonnee and re.match(r'\d+\. ', x)) or (not ordonnee and x.startswith('- ')):
                    items.append(re.sub(r'^(\d+\. |- )', '', x))
                elif x.startswith('  ') and items and x.strip():
                    items[-1] += ' ' + x.strip()
                else:
                    break
                i += 1
            releves = []
            contenu = ''.join(f'<li>{en_ligne(it, releves)}</li>' for it in items)
            noter(releves)
            blocs.append(f'<ol>{contenu}</ol>' if ordonnee else f'<ul>{contenu}</ul>')
            continue
        paragraphe = []
        while i < len(lignes) and lignes[i].strip() and not re.match(r'(#|>|\||- |\d+\. |```|---)', lignes[i]):
            paragraphe.append(lignes[i].strip())
            i += 1
        texte = ' '.join(paragraphe)
        seul_gras = re.fullmatch(r'\*\*([^*]+)\*\*', texte)
        if seul_gras:
            blocs.append(f'<h3>{html.escape(seul_gras.group(1), quote=False)}</h3>')
        else:
            releves = []
            classe = ' class="sources"' if texte.startswith('*Sources') else ''
            blocs.append(f'<p{classe}>{en_ligne(texte, releves)}</p>')
            noter(releves)
    return titre, intro, blocs, sections, marques


def points(marques, sections) -> str:
    titres = dict(sections)
    groupes = []
    for cle, nom, _ in STATUTS:
        nums = sorted(n for n, m in marques.items() if cle in m)
        if not nums:
            continue
        liens = ''.join(f'<li><a href="#s{n}"><span class="num">§ {n}</span> {html.escape(titres[n], quote=False)}</a></li>' for n in nums)
        groupes.append(f'<div class="groupe"><p class="statut {cle}">{nom}</p><ul>{liens}</ul></div>')
    return ''.join(groupes)


def sommaire(sections, marques) -> str:
    def points_section(n):
        dans = [c for c, _, _ in STATUTS if c in marques.get(n, ())]
        etiquette = ' ; '.join(NOM[c] for c in dans)
        return f'<span class="points-etat" title="{etiquette}" aria-label="{etiquette}">' + ''.join(f'<span class="point {c}"></span>' for c in dans) + '</span>'
    return ''.join(f'<li><a href="#s{n}"><span class="num">{n}</span><span class="intitule">{html.escape(t, quote=False)}</span>{points_section(n)}</a></li>' for n, t in sections)


def page() -> str:
    titre, intro, blocs, sections, marques = convertir(SOURCE.read_text().split('\n'))
    gabarit = (ICI / 'gabarit.html').read_text()
    return (gabarit
            .replace('{{INTRO}}', ''.join(intro))
            .replace('{{POINTS}}', points(marques, sections))
            .replace('{{SOMMAIRE}}', sommaire(sections, marques))
            .replace('{{NB}}', str(len(sections)))
            .replace('{{CONTENU}}', '\n'.join(blocs)))


if __name__ == '__main__':
    SORTIE.write_text(page())
    print(SORTIE, len(SORTIE.read_text()) // 1024, 'Ko')
