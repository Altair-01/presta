import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { ARCHIVES, VERSION_JURIDIQUE, type ArchiveJuridique } from '@/contenu/juridique';
import type { TexteArchive } from '@presta/schemas';
import type { Outils } from '@/lib/outils';

/**
 * Un texte juridique, écrit en Markdown dans docs/legal (voir
 * scripts/juridique.mjs). Le sous-ensemble utile suffit : titres,
 * paragraphes, listes, tableaux, gras, italique, liens. Un champ encore à
 * compléter ([RAISON SOCIALE]) est surligné, pour qu'on ne le prenne pas pour
 * une information.
 *
 * `adresse` : la page du texte (« conditions »…), pour relier la version applicable et ses
 * versions précédentes. `archive` : la page montre une version précédente (/conditions/0.4,
 * 06/11/2026), consultable pendant la transition — jamais présentée comme applicable.
 */
export function TexteJuridique({
  source,
  o,
  adresse,
  archive,
}: {
  source: string;
  o: Outils;
  adresse?: TexteArchive;
  archive?: ArchiveJuridique;
}) {
  const { t } = o;
  const date = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(o.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const precedentes = adresse && !archive ? Object.keys(ARCHIVES).sort().reverse() : [];
  // Sommaire replié (audit UX du 05/10/2026) : un texte long se parcourt par ses sections.
  const sections = source
    .split('\n')
    .filter((l) => l.startsWith('## '))
    .map((l) => l.slice(3).trim());
  return (
    <article className="page etroite juridique">
      {archive && adresse ? (
        <p className="carte avertissement" role="note">
          {t('Version précédente {version} du {date}, consultable pendant la transition. Elle n’est plus celle qui s’applique aux nouveaux comptes.', {
            version: archive.numero,
            date: date(archive.dateIso),
          })}{' '}
          <Link className="lien" href={`/${adresse}`}>
            {t('Lire la version {version}', { version: VERSION_JURIDIQUE.numero })}
          </Link>
          {o.locale.startsWith('en') ? <> {t('Ce document n’existe qu’en français.')}</> : null}
        </p>
      ) : (
        <p className="carte avertissement" role="note">
          {t('Projet de document, version {version} du {date}, en cours de validation juridique. Les éléments surlignés seront complétés avant la publication définitive.', {
            version: VERSION_JURIDIQUE.numero,
            date: date(VERSION_JURIDIQUE.dateIso),
          })}
          {o.locale.startsWith('en') ? <> {t('Ce document n’existe qu’en français.')}</> : null}
          {precedentes.map((v) => (
            <Fragment key={v}>
              {' '}
              <Link className="lien" href={`/${adresse}/${v}`}>
                {t('Version précédente : {version}', { version: v })}
              </Link>
            </Fragment>
          ))}
        </p>
      )}
      {sections.length > 3 ? (
        <nav aria-label={t('Sommaire')}>
          <details className="carte question sommaire">
            <summary>{t('Sommaire')}</summary>
            <ol>
              {sections.map((titre) => (
                <li key={titre}>
                  <a className="lien" href={`#${ancre(titre)}`}>
                    {titre.replace(/^\d+\.\s*/, '')}
                  </a>
                </li>
              ))}
            </ol>
          </details>
        </nav>
      ) : null}
      {blocs(source)}
    </article>
  );
}

const CLE_ARCHIVE = { conditions: 'conditions', confidentialite: 'confidentialite', 'mentions-legales': 'mentions' } as const;

/** Le texte d'une version précédente, ou null (version inconnue : la page répond 404). */
export function texteArchive(adresse: TexteArchive, version: string): { archive: ArchiveJuridique; source: string } | null {
  const archive = Object.hasOwn(ARCHIVES, version) ? ARCHIVES[version] : undefined;
  return archive ? { archive, source: archive[CLE_ARCHIVE[adresse]] } : null;
}

function blocs(source: string): ReactNode[] {
  const lignes = source.split('\n');
  const rendu: ReactNode[] = [];
  let i = 0;
  while (i < lignes.length) {
    const ligne = lignes[i];
    const cle = `b${i}`;
    if (!ligne.trim() || ligne.trim() === '---') {
      i++;
    } else if (ligne.startsWith('#')) {
      const niveau = ligne.match(/^#+/)![0].length;
      const contenu = enLigne(ligne.slice(niveau).trim());
      const titre = ligne.slice(niveau).trim();
      rendu.push(
        niveau === 1 ? <h1 key={cle}>{contenu}</h1> : niveau === 2 ? <h2 key={cle} id={ancre(titre)}>{contenu}</h2> : <h3 key={cle}>{contenu}</h3>,
      );
      i++;
    } else if (ligne.startsWith('|')) {
      const rangees: string[][] = [];
      while (i < lignes.length && lignes[i].startsWith('|')) {
        const cellules = lignes[i].split('|').slice(1, -1).map((c) => c.trim());
        if (!cellules.every((c) => /^:?-+:?$/.test(c))) rangees.push(cellules);
        i++;
      }
      const [entete, ...corps] = rangees;
      rendu.push(
        <div key={cle} className="tableau-defilant">
          <table>
            <thead>
              <tr>{entete.map((c, j) => <th key={j}>{enLigne(c)}</th>)}</tr>
            </thead>
            <tbody>
              {corps.map((r, k) => (
                <tr key={k}>{r.map((c, j) => <td key={j}>{enLigne(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^(- |\d+\. )/.test(ligne)) {
      const ordonnee = /^\d+\. /.test(ligne);
      const elements: string[] = [];
      while (i < lignes.length && (/^(- |\d+\. )/.test(lignes[i]) || /^ {2,}\S/.test(lignes[i]))) {
        if (/^(- |\d+\. )/.test(lignes[i])) elements.push(lignes[i].replace(/^(- |\d+\. )/, ''));
        else elements[elements.length - 1] += ` ${lignes[i].trim()}`;
        i++;
      }
      const items = elements.map((e, j) => <li key={j}>{enLigne(e)}</li>);
      rendu.push(ordonnee ? <ol key={cle}>{items}</ol> : <ul key={cle}>{items}</ul>);
    } else {
      const paragraphe: string[] = [];
      while (i < lignes.length && lignes[i].trim() && !/^(#|\||- |\d+\. |---)/.test(lignes[i])) paragraphe.push(lignes[i++].trim());
      rendu.push(<p key={cle}>{enLigne(paragraphe.join(' '))}</p>);
    }
  }
  return rendu;
}

/** Ancre d'une section, tirée de son titre : « 5. Destinataires » → « destinataires ». */
function ancre(titre: string): string {
  return titre
    .replace(/^\d+\.\s*/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Gras, italique, liens, code, et champs à compléter entre crochets. */
function enLigne(texte: string): ReactNode {
  const morceaux = texte.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\[[^\]]+\]|`[^`]+`|\*[^*\s][^*]*\*)/g);
  return morceaux.map((m, i) => {
    if (m.startsWith('**') && m.endsWith('**')) return <strong key={i}>{enLigne(m.slice(2, -2))}</strong>;
    const lien = m.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (lien) {
      return lien[2].startsWith('/') ? (
        <Link key={i} className="lien" href={lien[2]}>
          {lien[1]}
        </Link>
      ) : (
        <a key={i} className="lien" href={lien[2]} rel="noreferrer">
          {lien[1]}
        </a>
      );
    }
    if (/^\[[^\]]+\]$/.test(m)) return <mark key={i}>{m}</mark>;
    if (m.startsWith('`') && m.endsWith('`')) return <code key={i}>{m.slice(1, -1)}</code>;
    if (/^\*[^*]+\*$/.test(m)) return <em key={i}>{m.slice(1, -1)}</em>;
    return <Fragment key={i}>{m}</Fragment>;
  });
}
