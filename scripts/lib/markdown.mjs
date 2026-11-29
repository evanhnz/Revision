/**
 * Lecture d'une fiche Markdown : front-matter, découpage en sections,
 * rendu HTML (avec soulignement du glossaire) et extraction du texte brut.
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';
import { remarkGlossaire, normaliser } from './glossaire.mjs';

/** Titres de section reconnus -> clé interne. */
const SECTIONS = new Map([
  ['cours complet', 'cours'],
  ['cours', 'cours'],
  ['questions', 'questions'],
  ['vivier', 'questions'],
  ['pretest', 'pretest'],
  ['pre-test', 'pretest'],
  ['pre test', 'pretest'],
]);

/**
 * Sections de l'ancien format (avant la version 2) : elles ne sont plus lues,
 * et leur présence est signalée comme une erreur plutôt qu'ignorée — une fiche
 * à l'ancien format importée par mégarde perdrait sinon son contenu en silence.
 */
export const SECTIONS_ANCIENNES = new Set([
  'fiche simplifiee',
  'fiche de synthese',
  'fiche simplifie',
  'fiche de revision',
  'flashcards',
  'flashcard',
  'quiz',
  'qcm',
]);

/**
 * Découpe le corps Markdown en sections de niveau « ## ».
 * Un « ## » non reconnu est rattaché à la section en cours et signalé à
 * l'appelant ; un titre de l'ancien format est signalé à part.
 */
export function decouperSections(corps) {
  const lignes = corps.split(/\r?\n/);
  const sections = { cours: [], questions: [], pretest: [] };
  const inconnues = [];
  const anciennes = [];
  let courante = null;
  let dansBlocCode = false;

  for (const ligne of lignes) {
    if (/^\s*(```|~~~)/.test(ligne)) dansBlocCode = !dansBlocCode;

    const titre = !dansBlocCode && /^##\s+(.+?)\s*$/.exec(ligne);
    if (titre) {
      const norme = normaliser(titre[1]);
      const cle = SECTIONS.get(norme);
      if (cle) {
        courante = cle;
        continue;
      }
      if (SECTIONS_ANCIENNES.has(norme)) {
        anciennes.push(titre[1]);
        courante = null;
        continue;
      }
      if (courante) inconnues.push(titre[1]);
    }
    if (courante) sections[courante].push(ligne);
  }

  return {
    sections: Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, v.join('\n').trim()])),
    inconnues,
    anciennes,
  };
}

/**
 * Références entre doubles crochets : « [[art. 1137 C. civ.]] » (vérifiée) et
 * « [[?Crim. 23 avr. 1981]] » (à vérifier). Elles deviennent des pastilles
 * <span class="ref">, et l'incertitude est dite en toutes lettres, jamais par
 * la seule couleur (référentiel UX, T08-10).
 */
const MOTIF_REFERENCE = /\[\[(\??)([^\[\]\n]+?)\]\]/g;

function remarkReferences() {
  return (arbre) => {
    visit(arbre, 'text', (noeud, index, parent) => {
      if (!parent || index === undefined || !noeud.value.includes('[[')) return;
      const morceaux = [];
      let dernier = 0;
      for (const m of noeud.value.matchAll(MOTIF_REFERENCE)) {
        if (m.index > dernier) morceaux.push({ type: 'text', value: noeud.value.slice(dernier, m.index) });
        const aVerifier = m[1] === '?';
        const texte = m[2].trim();
        morceaux.push({
          type: 'emphasis',
          data: {
            hName: 'span',
            hProperties: { className: aVerifier ? ['ref', 'ref-verifier'] : ['ref'] },
          },
          children: [{ type: 'text', value: aVerifier ? `${texte} · à vérifier` : texte }],
        });
        dernier = m.index + m[0].length;
      }
      if (!morceaux.length) return;
      if (dernier < noeud.value.length) morceaux.push({ type: 'text', value: noeud.value.slice(dernier) });
      parent.children.splice(index, 1, ...morceaux);
      return index + morceaux.length;
    });
  };
}

/** Convertit un Markdown en HTML, en soulignant les termes du glossaire. */
export function rendreHtml(markdown, indexGlossaire, options = {}) {
  if (!markdown?.trim()) return '';
  const processeur = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkReferences)
    .use(remarkGlossaire, {
      index: indexGlossaire,
      premiereOccurrenceSeulement: options.premiereOccurrenceSeulement ?? false,
      dejaVus: options.dejaVus ?? new Set(),
    })
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeStringify);
  return String(processeur.processSync(markdown));
}

/**
 * Rendu d'un champ de bloc (une phrase, une citation) : même traitement, sans
 * le paragraphe englobant, pour pouvoir l'insérer dans une ligne.
 */
export function rendreHtmlEnLigne(markdown, indexGlossaire, options = {}) {
  const html = rendreHtml(markdown, indexGlossaire, options).trim();
  const m = /^<p>([\s\S]*)<\/p>$/.exec(html);
  return m && !m[1].includes('<p>') ? m[1] : html;
}

/** Texte brut d'un Markdown : sert à l'index de recherche. */
export function texteBrut(markdown) {
  if (!markdown?.trim()) return '';
  const arbre = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .parse(markdown.replace(MOTIF_REFERENCE, (_, _v, texte) => texte));
  const morceaux = [];
  visit(arbre, (noeud) => {
    if (noeud.type === 'text' || noeud.type === 'inlineCode') morceaux.push(noeud.value);
  });
  return morceaux.join(' ').replace(/\s+/g, ' ').trim();
}

/** Extrait la table des matières (titres ### et ####, soit h3 et h4) pour la navigation interne. */
export function extraireSommaire(html) {
  const sommaire = [];
  const regex = /<h([34])\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
  let m;
  while ((m = regex.exec(html)) !== null) {
    sommaire.push({
      niveau: Number(m[1]),
      id: m[2],
      titre: m[3].replace(/<[^>]+>/g, '').trim(),
    });
  }
  return sommaire;
}
