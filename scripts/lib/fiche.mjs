/**
 * Format standard d'une fiche (version 2) : lecture, validation et écriture.
 *
 * Ce module est partagé par le build (Node) et par l'éditeur intégré
 * (navigateur). Il ne dépend donc d'aucun module Node : une fiche déposée à la
 * main, importée dans l'éditeur ou écrite par lui passe par exactement les
 * mêmes règles, et l'éditeur réécrit exactement le format qu'il sait relire.
 *
 * Le format, détaillé dans NOTICE-FORMAT.md :
 *
 *   ---
 *   titre: "La police administrative"
 *   chemin: ["Droit administratif", "Police administrative"]
 *   contexte: "L2 · Séance 3"
 *   ---
 *
 *   ## Prétest         (facultatif ; liste YAML, format QCM)
 *   ## Cours complet   (Markdown + blocs :::arret, :::definition…)
 *   ## Questions       (liste YAML : sur / q / r, ou sur / q / options / reponse)
 *
 * L'ancien format (Fiche simplifiée, Flashcards, Quiz, matiere/fascicule)
 * est refusé avec un message explicite.
 */
import YAML from 'yaml';
import { frontMatterSchema, quizSchema } from './schema.mjs';
import { decouperSections } from './markdown.mjs';
import { analyserCours, analyserQuestions } from './blocs.mjs';

/** Ordre et titres canoniques des sections, tels que l'éditeur les écrit. */
export const SECTIONS_CANONIQUES = [
  { cle: 'pretest', titre: 'Prétest', yaml: true },
  { cle: 'cours', titre: 'Cours complet', yaml: false },
  { cle: 'questions', titre: 'Questions', yaml: true },
];

/** Bornes du vivier de prétest : en dehors, simple avertissement. */
export const PRETEST_MIN = 3;
export const PRETEST_MAX = 16;

/**
 * Sépare le front-matter (entre deux lignes « --- ») du corps.
 * Retourne { data, corps, ligneCorps } ou lève une erreur lisible.
 */
export function separerFrontMatter(texte) {
  const propre = texte.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(propre);
  if (!m) {
    throw new Error(
      'en-tête absent : la fiche doit commencer par une ligne « --- », ' +
        'les champs titre et chemin, puis une seconde ligne « --- ».',
    );
  }
  let data;
  try {
    data = YAML.parse(m[1]) ?? {};
  } catch (e) {
    throw new Error(`en-tête illisible (${String(e.message).split('\n')[0]})`);
  }
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('en-tête illisible : il doit contenir des champs « nom: valeur ».');
  }
  const ligneCorps = m[0].split('\n').length;
  return { data, corps: propre.slice(m[0].length), ligneCorps };
}

/** Lit une section YAML (liste), tolérante aux blocs de code ```yaml. */
function lireListe(texte, nomSection, erreurs) {
  if (!texte?.trim()) return [];
  const nettoye = texte.replace(/^\s*```(?:ya?ml)?\s*$/gim, '').trim();
  if (!nettoye) return [];
  let donnees;
  try {
    donnees = YAML.parse(nettoye);
  } catch (e) {
    const ligne = e.linePos?.[0]?.line;
    erreurs.push(
      `${nomSection} : liste YAML invalide${ligne ? ` (ligne ${ligne} de la section)` : ''} — ` +
        String(e.message).split('\n')[0],
    );
    return [];
  }
  if (donnees == null) return [];
  if (!Array.isArray(donnees)) {
    erreurs.push(`${nomSection} : la section doit être une liste d'éléments commençant par « - ».`);
    return [];
  }
  return donnees;
}

const messages = (r) => r.error.issues.map((i) => i.message).join(' ; ');

/**
 * Analyse complète d'une fiche.
 *
 * Ne lève jamais : tout problème est rapporté dans « erreurs » (la fiche est
 * alors refusée) ou « avertissements » (elle est acceptée). Retourne aussi les
 * sections brutes, dont l'éditeur a besoin pour pré-remplir ses onglets.
 *
 * « flashcards » et « quiz » sont dérivés du vivier de questions (questions
 * ouvertes et QCM) : ils alimentent les écrans de révision existants en
 * attendant le moteur d'exercices qui portera sur les blocs eux-mêmes.
 */
export function analyserFiche(texte) {
  const erreurs = [];
  const avertissements = [];
  const resultat = {
    erreurs,
    avertissements,
    meta: null,
    brut: { pretest: '', cours: '', questions: '' },
    cours: { segments: [], blocs: [] },
    questions: [],
    flashcards: [],
    quiz: [],
    pretest: [],
  };

  let entete;
  try {
    entete = separerFrontMatter(texte);
  } catch (e) {
    erreurs.push(e.message);
    return resultat;
  }

  const fm = frontMatterSchema.safeParse(entete.data);
  if (!fm.success) {
    erreurs.push(
      'en-tête : ' +
        fm.error.issues.map((i) => `${i.path.join('.') || 'racine'} : ${i.message}`).join(' ; '),
    );
    return resultat;
  }
  resultat.meta = fm.data;

  const { sections, inconnues, anciennes } = decouperSections(entete.corps);
  resultat.brut = sections;
  if (anciennes.length) {
    erreurs.push(
      `sections de l'ancien format, qui ne sont plus lues : ${anciennes.map((t) => `« ## ${t} »`).join(', ')}. ` +
        'Une fiche compte désormais « ## Prétest », « ## Cours complet » et « ## Questions » (voir la notice).',
    );
  }
  if (inconnues.length) {
    avertissements.push(
      `titres « ## » non reconnus, rattachés à la section précédente : ${inconnues.join(', ')}.`,
    );
  }

  if (!sections.cours.trim()) erreurs.push('section « ## Cours complet » absente ou vide.');
  const cours = analyserCours(sections.cours);
  erreurs.push(...cours.erreurs);
  avertissements.push(...cours.avertissements);
  resultat.cours = { segments: cours.segments, blocs: cours.blocs };
  if (sections.cours.trim() && !cours.blocs.some((b) => b.essentiel)) {
    avertissements.push('le cours ne contient aucun bloc essentiel : la vue Essentiel sera vide.');
  }

  const vivier = lireListe(sections.questions, 'Questions', erreurs);
  if (cours.blocs.some((b) => b.essentiel) && !sections.questions.trim()) {
    erreurs.push('section « ## Questions » absente ou vide : chaque bloc essentiel doit avoir au moins une question.');
  } else {
    const q = analyserQuestions(vivier, cours.blocs);
    erreurs.push(...q.erreurs);
    avertissements.push(...q.avertissements);
    resultat.questions = q.questions;
  }
  for (const x of resultat.questions) {
    if (x.options) resultat.quiz.push({ question: x.q, options: x.options, bonnes: x.bonnes, explication: x.explication });
    else resultat.flashcards.push({ question: x.q, reponse: x.r });
  }

  for (const item of lireListe(sections.pretest, 'Prétest', erreurs)) {
    const r = quizSchema.safeParse(item);
    if (r.success) resultat.pretest.push(r.data);
    else erreurs.push(`Prétest : ${messages(r)}`);
  }
  const n = resultat.pretest.length;
  if (n && (n < PRETEST_MIN || n > PRETEST_MAX)) {
    avertissements.push(
      `Prétest : ${n} question(s). Visez ${PRETEST_MIN} à ${PRETEST_MAX} : le site en tire trois ` +
        'au hasard, et un vivier fourni évite que deux passages se ressemblent.',
    );
  }
  const vus = new Set();
  for (const { question } of resultat.pretest) {
    const cle = question.trim().toLowerCase();
    if (vus.has(cle)) erreurs.push(`Prétest : question en double « ${question.slice(0, 70)} ».`);
    vus.add(cle);
  }

  return resultat;
}

/* ══════════════════════════════════════════════════════════════════════════
   Écriture
   ══════════════════════════════════════════════════════════════════════════ */

const optionsYaml = { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' };

/** Sérialise une liste d'objets en YAML lisible, chaînes entre guillemets. */
export function listeEnYaml(liste) {
  if (!liste?.length) return '';
  return YAML.stringify(liste, optionsYaml).trim();
}

/** Convertit les questions normalisées (« bonnes » en indices) au format écrit. */
export function questionsEnYaml(questions) {
  return listeEnYaml(
    questions.map((q) => {
      const sortie = { question: q.question, options: q.options };
      const textes = q.bonnes.map((i) => q.options[i]);
      if (textes.length === 1) sortie.reponse = textes[0];
      else sortie.reponses = textes;
      if (q.explication) sortie.explication = q.explication;
      return sortie;
    }),
  );
}

/**
 * Écrit une fiche au format standard.
 *
 * @param meta     { titre, chemin, contexte?, ordre?, tags? }
 * @param sections { pretest, cours, questions } — texte brut
 *                 (Markdown pour le cours, YAML pour les listes)
 */
export function ecrireFiche(meta, sections) {
  const entete = { titre: meta.titre, chemin: meta.chemin };
  if (meta.contexte) entete.contexte = meta.contexte;
  if (meta.ordre !== undefined && meta.ordre !== null && meta.ordre !== 999) entete.ordre = meta.ordre;
  entete.tags = meta.tags ?? [];
  const yamlEntete = YAML.stringify(entete, { ...optionsYaml, flowCollectionPadding: false })
    // Chemin et tags sur une ligne : c'est plus lisible et plus court.
    .replace(/^chemin:\n((?:\s+- .*\n)+)/m, (_, l) => `chemin: [${lignesEnListe(l)}]\n`)
    .replace(/^tags:\n((?:\s+- .*\n)+)/m, (_, l) => `tags: [${lignesEnListe(l)}]\n`)
    .replace(/^tags: \[\]\n/m, 'tags: []\n');

  let sortie = `---\n${yamlEntete.trim()}\n---\n`;
  for (const { cle, titre } of SECTIONS_CANONIQUES) {
    const contenu = (sections[cle] ?? '').trim();
    if (!contenu) continue;
    sortie += `\n## ${titre}\n\n${contenu}\n`;
  }
  return sortie;
}

function lignesEnListe(lignes) {
  return lignes
    .split('\n')
    .map((l) => l.replace(/^\s+- /, '').trim())
    .filter(Boolean)
    .join(', ');
}

/** Nom de fichier opaque et stable pour une nouvelle fiche. */
export function nouveauNomFichier() {
  const octets = new Uint8Array(6);
  globalThis.crypto.getRandomValues(octets);
  return `fiches/${Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('')}.md`;
}
