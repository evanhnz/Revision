/**
 * Planificateur par objectifs — CONTRAT D'INTERFACE.
 *
 * Les signatures ci-dessous sont figées : les pages (src/pages/aujourdhui,
 * src/pages/objectifs) et la page Fiche les appellent. L'implémentation
 * remplace les corps « à implémenter ».
 *
 * Règles décidées avec l'utilisateur :
 *  - Unité de charge : fiches par jour. Découvrir une fiche = 1 ; la
 *    rappeler (tester ses blocs dus) = ½.
 *  - Rappels BLOC PAR BLOC. Premier rappel d'un bloc : 2 jours après la
 *    découverte de sa fiche. Ensuite, résultat du dernier test du bloc :
 *    pas su → le lendemain (écart remis à 1) ; su → écart × 3.
 *    Au niveau de la fiche, le taux du dernier test (part des blocs sus)
 *    module l'écart des blocs sus : < 50 % → le lendemain pour toute la
 *    fiche ; 50-79 % → écart inchangé ; 80-99 % → × 1,5 ; 100 % → × 3.
 *    (Concrètement : on applique le multiplicateur du taux de la fiche aux
 *    blocs sus, et « lendemain » aux blocs ratés.)
 *  - Intensité : soutenue = écarts ÷ 2 ; normale ; légère = écarts × 1,5.
 *  - Jamais de rappel au-delà de l'échéance d'un objectif.
 *  - Fiche acquise = tous ses blocs essentiels sus à leur dernier test.
 *  - Sprint final : dans les 3 derniers jours avant l'échéance, toute fiche
 *    non acquise revient chaque jour, et toute fiche est testée au moins une
 *    fois.
 *  - Pas de date limite de découverte.
 *  - Surcharge ou retard : rien n'est décidé seul ; on renvoie des
 *    propositions chiffrées (augmenter le rythme, décaler l'échéance,
 *    retirer des fiches).
 *  - Estimation de faisabilité : charge d'une fiche = 1 + 0,5 × 2 rappels.
 */
import type { EtatBloc, Intensite, Objectif } from './db';

/** Les blocs essentiels d'une fiche, tels que le manifeste ou la fiche les donnent. */
export interface BlocsDeFiche {
  ficheId: string;
  titre: string;
  matiere: string;
  blocIds: string[];
}

export type EtatFicheObjectif = 'pas-vue' | 'a-revoir' | 'acquise';

export interface SuiviFicheObjectif {
  ficheId: string;
  titre: string;
  matiere: string;
  etat: EtatFicheObjectif;
  /** Dernier test : blocs sus / blocs testés (null si jamais testée). */
  dernierTest: { sus: number; total: number; le: string } | null;
  /** Prochain rappel de la fiche (le plus proche de ses blocs), AAAA-MM-JJ, ou null si pas vue. */
  prochainRappel: string | null;
  /** Blocs à tester aujourd'hui pour cette fiche. */
  blocsDus: string[];
}

export interface Proposition {
  type: 'rythme' | 'echeance' | 'retirer' | 'ajouter-aujourdhui';
  libelle: string;
  /** Valeur à appliquer : nouveau rythme, nouvelle échéance, ou fiches à retirer. */
  valeur: number | string | string[];
}

export interface StatutObjectif {
  objectif: Objectif;
  joursRestants: number;
  suivi: SuiviFicheObjectif[];
  compte: { acquises: number; aRevoir: number; pasVues: number; total: number };
  /** Vrai si, au rythme actuel, tout est découvert et rappelé avant l'échéance. */
  dansLesTemps: boolean;
  /** Phrase factuelle : « Dans les temps : toutes les fiches vues le 6 janvier », ou le manque. */
  phrase: string;
  /** Vide si dans les temps. */
  propositions: Proposition[];
  sprintFinal: boolean;
}

export interface ElementDuJour {
  ficheId: string;
  titre: string;
  matiere: string;
  /** « tester » : rappeler les blocs dus ; « decouvrir » : prétest, cours, restitution. */
  action: 'tester' | 'decouvrir';
  blocsDus: string[];
  /** Pourquoi aujourd'hui, en une phrase (« 4/6 au dernier test : revient 2 jours après »). */
  raison: string;
  objectifIds: string[];
  /** 1 pour une découverte, 0,5 pour un rappel. */
  charge: number;
}

export interface Journee {
  jour: string;
  aTester: ElementDuJour[];
  aDecouvrir: ElementDuJour[];
  charge: number;
  capacite: number;
}

export interface Faisabilite {
  tient: boolean;
  chargeTotale: number;
  joursNecessaires: number;
  joursDisponibles: number;
  /** Date à laquelle toutes les fiches seraient découvertes au rythme donné. */
  finDecouverte: string;
  phrase: string;
  propositions: Proposition[];
}

export interface Oubli {
  blocId: string;
  ficheId: string;
  oublis: number;
  dernierOubli: string;
}

/** Facteur d'intensité appliqué aux écarts. */
export function facteurIntensite(intensite: Intensite): number {
  return intensite === 'soutenue' ? 0.5 : intensite === 'legere' ? 1.5 : 1;
}

/**
 * Enregistre le résultat d'un test de fiche (mode « Me tester ») : met à jour
 * le calendrier de chaque bloc testé, ajoute les événements TestBloc. À
 * appeler une fois par test de fiche, avec tous les blocs testés.
 */
export async function enregistrerTestFiche(
  _fiche: { ficheId: string; matiere: string },
  _resultats: { blocId: string; su: boolean }[],
  _source: 'tester' | 'exercice' | 'restitution' | 'ia' = 'tester',
): Promise<{ sus: number; total: number; prochainRappel: string; regle: string }> {
  throw new Error('à implémenter');
}

/** Marque une fiche comme découverte aujourd'hui (crée le calendrier de ses blocs). */
export async function marquerDecouverte(_fiche: BlocsDeFiche): Promise<void> {
  throw new Error('à implémenter');
}

/** État d'un objectif, à partir des blocs des fiches (fournis par l'appelant via le manifeste). */
export async function statutObjectif(
  _objectif: Objectif,
  _fiches: BlocsDeFiche[],
  _aujourdhui?: string,
): Promise<StatutObjectif> {
  throw new Error('à implémenter');
}

/** Le programme du jour, tous objectifs actifs confondus. */
export async function journee(_fiches: BlocsDeFiche[], _aujourdhui?: string): Promise<Journee> {
  throw new Error('à implémenter');
}

/** Calendrier prévisionnel d'un objectif : découvertes et rappels par jour jusqu'à l'échéance. */
export async function calendrier(
  _objectif: Objectif,
  _fiches: BlocsDeFiche[],
  _aujourdhui?: string,
): Promise<{ jour: string; decouvertes: number; rappels: number; charge: number; sprint: boolean }[]> {
  throw new Error('à implémenter');
}

/** Faisabilité d'un objectif en cours de création (fonction pure). */
export function faisabilite(
  _nbFiches: number,
  _rythme: number,
  _echeance: string,
  _aujourdhui?: string,
): Faisabilite {
  throw new Error('à implémenter');
}

/** Oublis principaux (blocs ratés le plus souvent) parmi des fiches. */
export async function oublisPrincipaux(_ficheIds: string[], _limite?: number): Promise<Oubli[]> {
  throw new Error('à implémenter');
}

/** Calcul pur du prochain écart d'un bloc : exporté pour les essais. */
export function prochainEcart(
  _bloc: Pick<EtatBloc, 'ecart'> | null,
  _su: boolean,
  _tauxFiche: number,
  _intensite: Intensite,
): number {
  throw new Error('à implémenter');
}
