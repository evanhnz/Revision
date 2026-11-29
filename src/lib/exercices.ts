/**
 * Moteur d'exercices variés — CONTRAT D'INTERFACE.
 *
 * Chaque bloc essentiel est une connaissance ; à chaque passage, on pose une
 * question différente, fabriquée à partir des champs du bloc (niveau 1) ou
 * tirée du vivier écrit dans la fiche (niveau 2 : flashcards et quiz du
 * manifeste, rattachés à leurs blocs par « blocs »).
 */
import type { Bloc, Fiche } from './contenu';

export type FormeExercice =
  | 'rappel' // nom → contenu (portée, définition, citation…), réponse libre puis auto-évaluation
  | 'inverse' // contenu → nom (quel arrêt, quel terme, quel article)
  | 'qcm' // choix parmi des distracteurs pris dans les blocs voisins du même type
  | 'vrai-faux' // un champ du bloc, ou celui d'un bloc voisin
  | 'trous' // formule, citation ou définition à trous
  | 'chronologie' // remettre des arrêts dans l'ordre des dates
  | 'association' // relier noms et portées / termes et définitions
  | 'vivier'; // question écrite dans la fiche (ouverte ou QCM)

export interface Exercice {
  id: string;
  forme: FormeExercice;
  /** Blocs évalués par l'exercice (un su / pas su par bloc). */
  blocIds: string[];
  ficheId: string;
  /** Énoncé en HTML (issu du build, déjà rendu). */
  enonceHtml: string;
  /** Pour les QCM / vrai-faux / association / chronologie : les choix, et la ou les bonnes réponses. */
  choix?: { id: string; html: string }[];
  bonnes?: string[];
  /** Ordre attendu (chronologie) ou paires attendues (association : "gauche=droite"). */
  attendu?: string[];
  /** Réponse de référence à afficher après la tentative. */
  reponseHtml: string;
  /** Correction automatique possible (QCM, vrai-faux, chronologie, association) ou auto-évaluation (rappel, trous, vivier ouvert). */
  autoCorrige: boolean;
}

export type ModeSession =
  | { type: 'hasard'; nombre: number } // X exercices tirés au hasard
  | { type: 'tout-hasard' } // tout, dans un ordre aléatoire
  | { type: 'tout-ordre' }; // tout, dans l'ordre du cours

/** Génère un exercice pour un bloc, en évitant si possible la dernière forme utilisée. */
export function exercicePourBloc(
  _bloc: Bloc,
  _fiche: Fiche,
  _voisins: Bloc[],
  _eviter?: FormeExercice,
  _aleatoire?: () => number,
): Exercice {
  throw new Error('à implémenter');
}

/** Compose une session sur un ensemble de fiches et de blocs. */
export function composerSession(
  _fiches: Fiche[],
  _mode: ModeSession,
  _restreindreA?: string[],
  _aleatoire?: () => number,
): Exercice[] {
  throw new Error('à implémenter');
}
