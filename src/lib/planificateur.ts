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
import {
  ajouterJours,
  ajouterTestBloc,
  blocsDeFiche,
  ecartJours,
  ecrireBloc,
  jourISO,
  tousLesBlocs,
  tousLesObjectifs,
  tousLesTestsBlocs,
  type EtatBloc,
  type Intensite,
  type Objectif,
  type TestBloc,
} from './db';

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

/* ------------------------------------------------------------------------
   Choix d'implémentation (ce que les règles ci-dessus ne tranchent pas)

   - `EtatBloc.ecart` est l'écart DE BASE, avant intensité (c'est ce que dit
     db.ts). L'intensité est appliquée au moment de fixer `du` : changer
     l'intensité d'un objectif vaut ainsi pour la suite sans que les écarts
     déjà multipliés ne se composent. Le nombre de jours réel est
     `joursEffectifs(ecart, intensite)`.
   - « Le lendemain » vaut 1 jour quelle que soit l'intensité : un bloc raté
     revient demain, même en intensité légère.
   - Un objectif est ACTIF s'il n'est pas archivé et que son échéance n'est pas
     passée (échéance ≥ aujourd'hui). Le sprint final couvre les trois jours
     qui précèdent l'échéance et le jour même (J-3 à J).
   - Le plafond de « du » est la veille de l'échéance active la plus proche
     qui laisse au moins un jour (échéance ≥ après-demain) : un objectif qui
     se termine aujourd'hui ou demain est entièrement couvert par le sprint
     final, inutile de lui sacrifier le calendrier des autres.
   - Le jour de découverte est noté dans un champ facultatif `decouverte` de
     l'état du bloc (voir EtatBlocPlan). Sans lui, rien ne distinguerait une
     fiche découverte ce matin d'une fiche ancienne, et chaque découverte
     rouvrirait la capacité du jour : on en découvrirait sans fin.
   - Une fiche sans bloc essentiel (format v1) reçoit, à sa découverte, un état
     marqueur `<fiche>#vue` (jamais dû, réputé su) : elle compte alors comme
     vue et acquise au lieu de rester éternellement « à découvrir ».
   ------------------------------------------------------------------------ */

/** État de bloc tel que le planificateur l'écrit : `decouverte` en plus. */
export type EtatBlocPlan = EtatBloc & { decouverte?: string };

/** Les deux rappels « standard » de l'estimation : J+2, puis écart × 3. */
const ECART_PREMIER = 2;
const MULT_PLEIN = 3;
/** Le sprint final commence à J-3. */
export const JOURS_SPRINT = 3;
/** Au-delà, une projection s'arrête : un rythme absurde ne doit pas boucler. */
const HORIZON_MAX = 3650;
const SUFFIXE_MARQUEUR = '#vue';

const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

/** « 6 janvier » (l'année n'est donnée que si elle diffère de celle de référence). */
export function dateLongue(jour: string, reference?: string): string {
  const [a, m, j] = jour.split('-').map(Number);
  const annee = reference && reference.slice(0, 4) !== jour.slice(0, 4) ? ` ${a}` : '';
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}${annee}`;
}

function nombre(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
function jours(n: number): string {
  return `${nombre(n)} jour${n >= 2 ? 's' : ''}`;
}
function fichesParJour(n: number): string {
  return `${nombre(n)} fiche${n >= 2 ? 's' : ''} par jour`;
}
function min(a: string, b: string) {
  return a < b ? a : b;
}
function max(a: string, b: string) {
  return a > b ? a : b;
}

/** Jour local (AAAA-MM-JJ) d'un horodatage ISO. */
export function jourDe(horodatage: string): string {
  return jourISO(new Date(horodatage));
}

/** Facteur d'intensité appliqué aux écarts. */
export function facteurIntensite(intensite: Intensite): number {
  return intensite === 'soutenue' ? 0.5 : intensite === 'legere' ? 1.5 : 1;
}

/* ---------------------------------------------------------------- Règle */

export type Tranche = 'moins-50' | '50-79' | '80-99' | '100';

export function trancheDuTaux(taux: number): Tranche {
  if (taux < 0.5) return 'moins-50';
  if (taux < 0.8) return '50-79';
  if (taux < 1) return '80-99';
  return '100';
}

const MULTIPLICATEUR: Record<Tranche, number> = { 'moins-50': 0, '50-79': 1, '80-99': 1.5, '100': 3 };

/**
 * Nouvel écart DE BASE d'un bloc (avant intensité). Un bloc jamais calendé
 * part de l'écart du premier rappel (2 jours) ; raté, ou fiche sous 50 % :
 * remis à 1.
 */
export function nouvelEcartBase(ecart: number | null, su: boolean, tauxFiche: number): number {
  const tranche = trancheDuTaux(tauxFiche);
  if (!su || tranche === 'moins-50') return 1;
  return (ecart ?? ECART_PREMIER) * MULTIPLICATEUR[tranche];
}

/** Jours réels correspondant à un écart de base, à une intensité donnée (au moins 1). */
export function joursEffectifs(ecartBase: number, intensite: Intensite): number {
  return Math.max(1, Math.round(ecartBase * facteurIntensite(intensite)));
}

/** Calcul pur du prochain écart d'un bloc : exporté pour les essais. */
export function prochainEcart(
  bloc: Pick<EtatBloc, 'ecart'> | null,
  su: boolean,
  tauxFiche: number,
  intensite: Intensite,
): number {
  const base = nouvelEcartBase(bloc?.ecart ?? null, su, tauxFiche);
  // « Le lendemain » ne s'étire pas avec l'intensité légère.
  if (base === 1 && (!su || trancheDuTaux(tauxFiche) === 'moins-50')) return 1;
  return joursEffectifs(base, intensite);
}

/* ---------------------------------------------------- Objectifs d'une fiche */

export function objectifActif(objectif: Objectif, aujourdhui: string): boolean {
  return !objectif.archive && objectif.echeance >= aujourdhui;
}

function parEcheance(a: Objectif, b: Objectif) {
  return a.echeance < b.echeance ? -1 : a.echeance > b.echeance ? 1 : a.creeLe < b.creeLe ? -1 : 1;
}

/** Objectif actif le plus proche contenant la fiche (ou null). */
export function objectifLePlusProche(objectifs: Objectif[], ficheId: string, aujourdhui: string): Objectif | null {
  return (
    objectifs.filter((o) => objectifActif(o, aujourdhui) && o.ficheIds.includes(ficheId)).sort(parEcheance)[0] ?? null
  );
}

/** Intensité appliquée à une fiche : celle de son objectif actif le plus proche, normale sinon. */
export function intensiteDeFiche(objectifs: Objectif[], ficheId: string, aujourdhui: string): Intensite {
  return objectifLePlusProche(objectifs, ficheId, aujourdhui)?.intensite ?? 'normale';
}

/**
 * Dernier jour possible d'un rappel pour la fiche : la veille de l'échéance
 * active la plus proche qui laisse au moins un jour, ou null.
 */
export function plafondDeFiche(objectifs: Objectif[], ficheId: string, aujourdhui: string): string | null {
  const demain = ajouterJours(aujourdhui, 1);
  const echeances = objectifs
    .filter((o) => objectifActif(o, aujourdhui) && o.ficheIds.includes(ficheId))
    .map((o) => ajouterJours(o.echeance, -1))
    .filter((veille) => veille >= demain)
    .sort();
  return echeances[0] ?? null;
}

/* ------------------------------------------------------- Test d'une fiche */

export interface ContexteTest {
  ficheId: string;
  matiere: string;
  aujourdhui: string;
  /** Horodatage ISO de l'écriture. */
  maintenant: string;
  intensite: Intensite;
  plafond: string | null;
}

export interface ResultatTest {
  sus: number;
  total: number;
  /** États mis à jour (seulement les blocs testés). */
  etats: EtatBlocPlan[];
  prochainRappel: string;
  regle: string;
}

/**
 * Applique un test de fiche aux états de ses blocs (fonction pure).
 * `existants` : tous les états connus de la fiche (testés ou non), pour le
 * prochain rappel.
 */
export function appliquerTest(
  existants: EtatBlocPlan[],
  resultats: { blocId: string; su: boolean }[],
  ctx: ContexteTest,
): ResultatTest {
  // Un bloc noté deux fois dans le même test : le dernier résultat l'emporte.
  const parBloc = new Map(resultats.map((r) => [r.blocId, r.su]));
  const total = parBloc.size;
  const sus = [...parBloc.values()].filter(Boolean).length;
  const taux = total ? sus / total : 0;
  const index = new Map(existants.map((e) => [e.id, e]));
  const demain = ajouterJours(ctx.aujourdhui, 1);

  const etats: EtatBlocPlan[] = [];
  const joursSus: number[] = [];
  let plafonne = false;
  for (const [blocId, su] of parBloc) {
    const avant = index.get(blocId) ?? null;
    // Test passé le jour même de la découverte (restitution qui la clôt) : il
    // ne remplace pas le premier rappel. Un bloc su garde son rappel à J+2 ;
    // un bloc raté revient le lendemain, comme toujours.
    const jourDeDecouverte = Boolean(avant && avant.decouverte === ctx.aujourdhui && (avant.tests ?? 0) === 0);
    const ecart = jourDeDecouverte && su ? avant!.ecart : nouvelEcartBase(avant?.ecart ?? null, su, taux);
    const nbJours = jourDeDecouverte && su ? ecartJours(ctx.aujourdhui, avant!.du) : prochainEcart(avant, su, taux, ctx.intensite);
    let du = ajouterJours(ctx.aujourdhui, nbJours);
    if (ctx.plafond && du > ctx.plafond) {
      du = max(ctx.plafond, demain);
      plafonne = plafonne || (su && taux >= 0.5);
    }
    if (su && taux >= 0.5) joursSus.push(nbJours);
    const etat: EtatBlocPlan = {
      id: blocId,
      ficheId: ctx.ficheId,
      matiere: ctx.matiere,
      ecart,
      du,
      dernier: { le: ctx.maintenant, su },
      tests: (avant?.tests ?? 0) + 1,
      succes: (avant?.succes ?? 0) + (su ? 1 : 0),
      oublis: (avant?.oublis ?? 0) + (su ? 0 : 1),
      majLe: ctx.maintenant,
    };
    if (avant?.decouverte) etat.decouverte = avant.decouverte;
    etats.push(etat);
    index.set(blocId, etat);
  }

  const dus = [...index.values()].filter((e) => !e.id.endsWith(SUFFIXE_MARQUEUR)).map((e) => e.du);
  const prochainRappel = dus.length ? dus.reduce(min) : demain;
  return { sus, total, etats, prochainRappel, regle: phraseRegle(sus, total, joursSus, plafonne, ctx) };
}

function phraseRegle(sus: number, total: number, joursSus: number[], plafonne: boolean, ctx: ContexteTest): string {
  if (!total) return 'Aucun bloc testé : rien ne change.';
  const score = `${sus}/${total}`;
  const rates = total - sus;
  const lo = Math.min(...joursSus);
  const hi = Math.max(...joursSus);
  const duree = lo === hi ? jours(lo) : `${lo} à ${hi} jours`;
  const nuance =
    (ctx.intensite !== 'normale' ? ` (intensité ${ctx.intensite === 'soutenue' ? 'soutenue' : 'légère'})` : '') +
    (plafonne && ctx.plafond ? `, ramené au plus tard au ${dateLongue(ctx.plafond, ctx.aujourdhui)}, veille de l'échéance` : '');
  const ratesDemain = rates ? `, ${rates > 1 ? 'les blocs ratés reviennent' : 'le bloc raté revient'} demain` : '';
  switch (trancheDuTaux(sus / total)) {
    case 'moins-50':
      return `${score}, moins de 50 % : toute la fiche revient demain.`;
    case '50-79':
      return `${score}, entre 50 et 79 % : l'écart reste de ${duree}${nuance}${ratesDemain}.`;
    case '80-99':
      return `${score}, entre 80 et 99 % : l'écart des blocs sus passe à ${duree}${nuance}${ratesDemain}.`;
    default:
      return `${score}, 100 % : l'écart passe à ${duree}${nuance}.`;
  }
}

/**
 * Enregistre le résultat d'un test de fiche (mode « Me tester ») : met à jour
 * le calendrier de chaque bloc testé, ajoute les événements TestBloc. À
 * appeler une fois par test de fiche, avec tous les blocs testés.
 */
export async function enregistrerTestFiche(
  fiche: { ficheId: string; matiere: string },
  resultats: { blocId: string; su: boolean }[],
  source: 'tester' | 'exercice' | 'restitution' | 'ia' = 'tester',
): Promise<{ sus: number; total: number; prochainRappel: string; regle: string }> {
  const instant = new Date();
  const aujourdhui = jourISO(instant);
  const [existants, objectifs] = await Promise.all([blocsDeFiche(fiche.ficheId), tousLesObjectifs()]);
  const r = appliquerTest(existants, resultats, {
    ficheId: fiche.ficheId,
    matiere: fiche.matiere,
    aujourdhui,
    maintenant: instant.toISOString(),
    intensite: intensiteDeFiche(objectifs, fiche.ficheId, aujourdhui),
    plafond: plafondDeFiche(objectifs, fiche.ficheId, aujourdhui),
  });
  for (const etat of r.etats) {
    await ecrireBloc(etat);
    await ajouterTestBloc({
      blocId: etat.id,
      ficheId: fiche.ficheId,
      matiere: fiche.matiere,
      le: etat.dernier!.le,
      jour: aujourdhui,
      su: etat.dernier!.su,
      source,
    });
  }
  return { sus: r.sus, total: r.total, prochainRappel: r.prochainRappel, regle: r.regle };
}

/* ------------------------------------------------------------- Découverte */

/** États à créer à la découverte d'une fiche (fonction pure) ; ceux qui existent ne sont pas touchés. */
export function etatsDeDecouverte(
  fiche: BlocsDeFiche,
  existants: Set<string>,
  ctx: Omit<ContexteTest, 'ficheId' | 'matiere'>,
): EtatBlocPlan[] {
  const base = { ficheId: fiche.ficheId, matiere: fiche.matiere, tests: 0, succes: 0, oublis: 0, majLe: ctx.maintenant };
  if (!fiche.blocIds.length) {
    const id = fiche.ficheId + SUFFIXE_MARQUEUR;
    if (existants.has(id)) return [];
    return [{ ...base, id, ecart: 0, du: '9999-12-31', dernier: { le: ctx.maintenant, su: true }, tests: 0, decouverte: ctx.aujourdhui }];
  }
  let du = ajouterJours(ctx.aujourdhui, joursEffectifs(ECART_PREMIER, ctx.intensite));
  if (ctx.plafond && du > ctx.plafond) du = max(ctx.plafond, ajouterJours(ctx.aujourdhui, 1));
  return fiche.blocIds
    .filter((id) => !existants.has(id))
    .map((id) => ({ ...base, id, ecart: ECART_PREMIER, du, dernier: null, decouverte: ctx.aujourdhui }));
}

/** Marque une fiche comme découverte aujourd'hui (crée le calendrier de ses blocs). */
export async function marquerDecouverte(fiche: BlocsDeFiche): Promise<void> {
  const instant = new Date();
  const aujourdhui = jourISO(instant);
  const [existants, objectifs] = await Promise.all([blocsDeFiche(fiche.ficheId), tousLesObjectifs()]);
  const nouveaux = etatsDeDecouverte(fiche, new Set(existants.map((e) => e.id)), {
    aujourdhui,
    maintenant: instant.toISOString(),
    intensite: intensiteDeFiche(objectifs, fiche.ficheId, aujourdhui),
    plafond: plafondDeFiche(objectifs, fiche.ficheId, aujourdhui),
  });
  for (const etat of nouveaux) await ecrireBloc(etat);
}

/* ------------------------------------------------------- Suivi d'une fiche */

function grouperParFiche(etats: EtatBlocPlan[]): Map<string, EtatBlocPlan[]> {
  const m = new Map<string, EtatBlocPlan[]>();
  for (const e of etats) {
    const l = m.get(e.ficheId);
    if (l) l.push(e);
    else m.set(e.ficheId, [e]);
  }
  return m;
}

/** État d'une fiche à partir des états de ses blocs (fonction pure). */
export function suivreFiche(fiche: BlocsDeFiche, etatsFiche: EtatBlocPlan[], aujourdhui: string): SuiviFicheObjectif {
  const commun = { ficheId: fiche.ficheId, titre: fiche.titre, matiere: fiche.matiere };
  if (!etatsFiche.length) {
    return { ...commun, etat: 'pas-vue', dernierTest: null, prochainRappel: null, blocsDus: [] };
  }
  if (!fiche.blocIds.length) {
    return { ...commun, etat: 'acquise', dernierTest: null, prochainRappel: null, blocsDus: [] };
  }
  const index = new Map(etatsFiche.map((e) => [e.id, e]));
  const etats = fiche.blocIds.map((id) => index.get(id));
  // Un bloc ajouté au cours après la découverte n'a pas d'état : il est à tester.
  const blocsDus = fiche.blocIds.filter((_id, i) => !etats[i] || etats[i]!.du <= aujourdhui);
  const connus = etats.filter((e): e is EtatBlocPlan => !!e);
  const prochainRappel = etats.some((e) => !e) ? aujourdhui : connus.map((e) => e.du).reduce(min);
  const testes = connus.filter((e) => e.dernier);
  let dernierTest: SuiviFicheObjectif['dernierTest'] = null;
  if (testes.length) {
    const le = testes.map((e) => e.dernier!.le).reduce(max);
    const duTest = testes.filter((e) => e.dernier!.le === le);
    dernierTest = { sus: duTest.filter((e) => e.dernier!.su).length, total: duTest.length, le };
  }
  const acquise = etats.every((e) => e?.dernier?.su === true);
  return { ...commun, etat: acquise ? 'acquise' : 'a-revoir', dernierTest, prochainRappel, blocsDus };
}

export function joursRestantsAvant(echeance: string, aujourdhui: string): number {
  return ecartJours(aujourdhui, echeance);
}

/** Sprint final : de J-3 au jour de l'échéance. */
export function enSprintFinal(echeance: string, aujourdhui: string): boolean {
  const j = joursRestantsAvant(echeance, aujourdhui);
  return j >= 0 && j <= JOURS_SPRINT;
}

/* ----------------------------------------------------------- La journée */

export interface JourneeDetaillee extends Journee {
  /** Charge déjà faite aujourd'hui (découvertes et rappels), déduite de la capacité. */
  dejaFait: number;
}

/** Compose le programme du jour (fonction pure). */
export function composerJournee(
  objectifs: Objectif[],
  fiches: BlocsDeFiche[],
  etats: EtatBlocPlan[],
  aujourdhui: string,
): JourneeDetaillee {
  const nonArchives = objectifs.filter((o) => !o.archive).sort(parEcheance);
  const actifs = nonArchives.filter((o) => objectifActif(o, aujourdhui));
  const capacite = actifs.reduce((s, o) => s + o.rythme, 0);
  const parId = new Map(fiches.map((f) => [f.ficheId, f]));
  const etatsParFiche = grouperParFiche(etats);

  // Fiches concernées, dans l'ordre : objectif le plus proche d'abord, puis l'ordre de l'objectif.
  const ordre: string[] = [];
  const objectifsDe = new Map<string, Objectif[]>();
  for (const o of nonArchives) {
    for (const id of o.ficheIds) {
      const l = objectifsDe.get(id);
      if (l) l.push(o);
      else {
        objectifsDe.set(id, [o]);
        ordre.push(id);
      }
    }
  }

  let dejaFait = 0;
  for (const [ficheId, liste] of etatsParFiche) {
    if (!objectifsDe.has(ficheId)) continue;
    if (liste.some((e) => e.decouverte === aujourdhui)) dejaFait += 1;
    else if (liste.some((e) => e.dernier && e.tests > 0 && jourDe(e.dernier.le) === aujourdhui)) dejaFait += 0.5;
  }

  const aTester: ElementDuJour[] = [];
  const pasVues: string[] = [];
  for (const id of ordre) {
    const fiche = parId.get(id);
    if (!fiche) continue;
    const etatsFiche = etatsParFiche.get(id) ?? [];
    const suivi = suivreFiche(fiche, etatsFiche, aujourdhui);
    if (suivi.etat === 'pas-vue') {
      pasVues.push(id);
      continue;
    }
    const objs = objectifsDe.get(id)!;
    const element = (blocsDus: string[], raison: string): ElementDuJour => ({
      ficheId: id,
      titre: fiche.titre,
      matiere: fiche.matiere,
      action: 'tester',
      blocsDus,
      raison,
      objectifIds: objs.map((o) => o.id),
      charge: 0.5,
    });
    if (suivi.blocsDus.length) {
      aTester.push(element(suivi.blocsDus, raisonRappel(suivi, fiche, etatsFiche, aujourdhui)));
      continue;
    }
    const sprint = objs.find((o) => objectifActif(o, aujourdhui) && enSprintFinal(o.echeance, aujourdhui));
    if (!sprint) continue;
    const derniers = etatsFiche.filter((e) => e.dernier && e.tests > 0).map((e) => jourDe(e.dernier!.le));
    const dernierJour = derniers.length ? derniers.reduce(max) : null;
    const jr = joursRestantsAvant(sprint.echeance, aujourdhui);
    const quand = jr === 0 ? "jour de l'échéance" : `J-${jr}`;
    if (suivi.etat === 'a-revoir' && dernierJour !== aujourdhui) {
      const index = new Map(etatsFiche.map((e) => [e.id, e]));
      const nonSus = fiche.blocIds.filter((b) => index.get(b)?.dernier?.su !== true);
      aTester.push(
        element(nonSus, `Sprint final de « ${sprint.nom} » (${quand}) : fiche pas encore acquise, elle revient chaque jour.`),
      );
    } else if (!dernierJour || dernierJour < ajouterJours(sprint.echeance, -JOURS_SPRINT)) {
      aTester.push(
        element(fiche.blocIds, `Sprint final de « ${sprint.nom} » (${quand}) : un dernier contrôle, même pour une fiche acquise.`),
      );
    }
  }

  // Découvertes : ce qui reste de la capacité après les rappels (les rappels passent toujours).
  const reste = capacite - dejaFait - 0.5 * aTester.length;
  const place = Math.max(0, Math.floor(reste + 1e-9));
  const aDecouvrir: ElementDuJour[] = [];
  for (const id of pasVues) {
    if (aDecouvrir.length >= place) break;
    const objs = (objectifsDe.get(id) ?? []).filter((o) => objectifActif(o, aujourdhui));
    if (!objs.length) continue;
    const fiche = parId.get(id)!;
    const o = objs[0];
    const rang = o.ficheIds.indexOf(id) + 1;
    aDecouvrir.push({
      ficheId: id,
      titre: fiche.titre,
      matiere: fiche.matiere,
      action: 'decouvrir',
      blocsDus: [],
      raison: `Fiche suivante de « ${o.nom} » (${rang}/${o.ficheIds.length}), échéance le ${dateLongue(o.echeance, aujourdhui)}.`,
      objectifIds: objs.map((x) => x.id),
      charge: 1,
    });
  }

  const charge = aTester.length * 0.5 + aDecouvrir.length;
  return { jour: aujourdhui, aTester, aDecouvrir, charge, capacite, dejaFait };
}

function raisonRappel(suivi: SuiviFicheObjectif, fiche: BlocsDeFiche, etatsFiche: EtatBlocPlan[], aujourdhui: string): string {
  const n = suivi.blocsDus.length;
  const quoi = n === fiche.blocIds.length ? 'toute la fiche revient' : `${n} bloc${n > 1 ? 's' : ''} sur ${fiche.blocIds.length} à revoir`;
  const index = new Map(etatsFiche.map((e) => [e.id, e]));
  const prevus = suivi.blocsDus.map((b) => index.get(b)?.du).filter((d): d is string => !!d);
  const prevu = prevus.length ? prevus.reduce(min) : aujourdhui;
  const retard = prevu < aujourdhui ? ` (prévu le ${dateLongue(prevu, aujourdhui)})` : '';
  if (!suivi.dernierTest) {
    const decouverte = etatsFiche.find((e) => e.decouverte)?.decouverte;
    const depuis = decouverte ? `découverte le ${dateLongue(decouverte, aujourdhui)}` : 'après la découverte';
    return `Premier rappel, ${depuis}${retard}.`;
  }
  const t = suivi.dernierTest;
  return `${t.sus}/${t.total} au dernier test, le ${dateLongue(jourDe(t.le), aujourdhui)} : ${quoi} aujourd'hui${retard}.`;
}

/** Le programme du jour, tous objectifs actifs confondus. */
export async function journee(fiches: BlocsDeFiche[], aujourdhui?: string): Promise<Journee> {
  const [objectifs, etats] = await Promise.all([tousLesObjectifs(), tousLesBlocs()]);
  return composerJournee(objectifs, fiches, etats, aujourdhui ?? jourISO());
}

/* ------------------------------------------------------------ Projection */

export interface JourProjete {
  jour: string;
  decouvertes: number;
  rappels: number;
  charge: number;
  sprint: boolean;
}

export interface Projection {
  /** Jours d'aujourd'hui jusqu'à la dernière découverte ou la veille de l'échéance (le plus tard des deux). */
  jours: JourProjete[];
  /** Jour de la dernière découverte (aujourd'hui s'il n'y a rien à découvrir), null si jamais. */
  finDecouverte: string | null;
  tient: boolean;
}

/**
 * Projection simple et déterministe (fonction pure). Chaque jour, la
 * capacité `rythme` paie d'abord les rappels prévus (½ chacun, ils passent
 * toujours), le reste paie les découvertes (1 chacune) ; une fraction non
 * dépensée est reportée au lendemain, pour qu'un reste de ½ par jour donne
 * une découverte tous les deux jours. Chaque fiche découverte apporte deux
 * rappels (J+2, puis écart × 3, à l'intensité donnée) — d'où la charge
 * « 1 + 0,5 × 2 » —, sauf ceux qui tomberaient au-delà de la veille de
 * l'échéance (jamais de rappel après).
 */
export function projeter(p: {
  aDecouvrir: number;
  rythme: number;
  aujourdhui: string;
  echeance: string;
  intensite?: Intensite;
  /** Rappels déjà connus (fiches vues), un par entrée, à leur date. */
  rappelsPrevus?: string[];
}): Projection {
  const intensite = p.intensite ?? 'normale';
  const veille = ajouterJours(p.echeance, -1);
  const e1 = joursEffectifs(ECART_PREMIER, intensite);
  const e2 = e1 + joursEffectifs(ECART_PREMIER * MULT_PLEIN, intensite);
  const rappels = new Map<string, number>();
  const prevoir = (jour: string) => {
    if (jour <= veille) rappels.set(jour, (rappels.get(jour) ?? 0) + 1);
  };
  for (const r of p.rappelsPrevus ?? []) prevoir(max(r, p.aujourdhui));

  const jours: JourProjete[] = [];
  let restant = Math.max(0, Math.floor(p.aDecouvrir));
  let finDecouverte: string | null = restant ? null : p.aujourdhui;
  let credit = 0;
  for (let i = 0; i < HORIZON_MAX; i += 1) {
    const jour = ajouterJours(p.aujourdhui, i);
    if (jour > veille && restant === 0) break;
    if (jour > veille && p.rythme <= 0) break;
    const nR = rappels.get(jour) ?? 0;
    credit += p.rythme - 0.5 * nR;
    const d = Math.min(restant, Math.max(0, Math.floor(credit + 1e-9)));
    credit = Math.max(0, credit - d);
    restant -= d;
    if (d) {
      finDecouverte = jour;
      for (let k = 0; k < d; k += 1) {
        prevoir(ajouterJours(jour, e1));
        prevoir(ajouterJours(jour, e2));
      }
    }
    jours.push({ jour, decouvertes: d, rappels: nR, charge: d + 0.5 * nR, sprint: enSprintFinal(p.echeance, jour) });
  }
  return { jours, finDecouverte, tient: finDecouverte !== null && finDecouverte <= veille };
}

type ParamsProjection = Parameters<typeof projeter>[0];

/** Plus petit rythme (par pas de ½) qui tient, ou null. */
export function rythmeMinimal(p: ParamsProjection): number | null {
  const plafond = Math.max(1, p.aDecouvrir) + 0.5 * (p.rappelsPrevus?.length ?? 0);
  for (let r = 0.5; r <= plafond + 1e-9; r += 0.5) if (projeter({ ...p, rythme: r }).tient) return r;
  return null;
}

/** Plus proche échéance qui tient au rythme donné, ou null. */
export function echeanceMinimale(p: ParamsProjection): string | null {
  if (p.rythme <= 0) return null;
  // Sans plafond, la dernière découverte ne peut qu'arriver plus tôt : on part de là.
  let e = ajouterJours(max(p.echeance, p.aujourdhui), 1);
  for (let i = 0; i < HORIZON_MAX; i += 1) {
    const proj = projeter({ ...p, echeance: e });
    if (proj.tient) return e;
    e = proj.finDecouverte ? max(ajouterJours(proj.finDecouverte, 1), ajouterJours(e, 1)) : ajouterJours(e, 1);
  }
  return null;
}

/** Plus petit nombre de fiches à retirer (au plus `retirables`) pour tenir, ou null. */
export function fichesARetirer(p: ParamsProjection, retirables: number): number | null {
  for (let k = 1; k <= Math.min(retirables, p.aDecouvrir); k += 1) {
    if (projeter({ ...p, aDecouvrir: p.aDecouvrir - k }).tient) return k;
  }
  return null;
}

function propositionsChiffrees(p: ParamsProjection, retirables: string[] | number): Proposition[] {
  const propositions: Proposition[] = [];
  const r = rythmeMinimal(p);
  if (r !== null && r > p.rythme) {
    const fin = projeter({ ...p, rythme: r }).finDecouverte!;
    propositions.push({
      type: 'rythme',
      libelle: `Passer à ${fichesParJour(r)} : tout est vu le ${dateLongue(fin, p.aujourdhui)}.`,
      valeur: r,
    });
  }
  const e = echeanceMinimale(p);
  if (e) {
    propositions.push({ type: 'echeance', libelle: `Décaler l'échéance au ${dateLongue(e, p.aujourdhui)}.`, valeur: e });
  }
  const nbRetirables = typeof retirables === 'number' ? retirables : retirables.length;
  const k = fichesARetirer(p, nbRetirables);
  if (k !== null) {
    const fiches = k === 1 ? 'la dernière fiche' : `les ${k} dernières fiches`;
    propositions.push({
      type: 'retirer',
      libelle: `Retirer ${fiches} de la liste${typeof retirables === 'number' ? '' : ' (jamais les prioritaires)'}.`,
      valeur: typeof retirables === 'number' ? k : retirables.slice(-k),
    });
  }
  return propositions;
}

function phraseProjection(proj: Projection, rythme: number, echeance: string, aujourdhui: string, toutVu: boolean): string {
  if (toutVu) return 'Toutes les fiches sont vues : il reste à les rappeler.';
  if (proj.tient) return `Dans les temps : toutes les fiches vues le ${dateLongue(proj.finDecouverte!, aujourdhui)}.`;
  if (echeance <= aujourdhui) {
    return echeance < aujourdhui
      ? `L'échéance du ${dateLongue(echeance, aujourdhui)} est passée, des fiches restent à découvrir.`
      : `L'échéance est aujourd'hui, des fiches restent à découvrir.`;
  }
  if (!proj.finDecouverte || rythme <= 0) return 'Avec un rythme nul, aucune fiche ne sera découverte.';
  const retard = ecartJours(ajouterJours(echeance, -1), proj.finDecouverte);
  return `À ${fichesParJour(rythme)}, la dernière fiche serait vue le ${dateLongue(proj.finDecouverte, aujourdhui)} : ${jours(retard)} après la veille de l'échéance (${dateLongue(echeance, aujourdhui)}).`;
}

/** Faisabilité d'un objectif en cours de création (fonction pure). */
export function faisabilite(nbFiches: number, rythme: number, echeance: string, aujourdhui?: string): Faisabilite {
  const auj = aujourdhui ?? jourISO();
  const p: ParamsProjection = { aDecouvrir: nbFiches, rythme, aujourdhui: auj, echeance };
  const proj = projeter(p);
  const finDecouverte = proj.finDecouverte ?? '';
  const joursNecessaires = proj.finDecouverte && nbFiches > 0 ? ecartJours(auj, proj.finDecouverte) + 1 : 0;
  return {
    tient: proj.tient,
    chargeTotale: nbFiches * (1 + 0.5 * 2),
    joursNecessaires,
    joursDisponibles: Math.max(0, ecartJours(auj, echeance)),
    finDecouverte,
    phrase: nbFiches === 0 ? 'Aucune fiche choisie.' : phraseProjection(proj, rythme, echeance, auj, false),
    propositions: proj.tient ? [] : propositionsChiffrees(p, nbFiches),
  };
}

/* ------------------------------------------------------ Statut d'objectif */

/** Fiches de l'objectif, dans son ordre, parmi celles du manifeste. */
function fichesDeLObjectif(objectif: Objectif, fiches: BlocsDeFiche[]): BlocsDeFiche[] {
  const parId = new Map(fiches.map((f) => [f.ficheId, f]));
  return objectif.ficheIds.map((id) => parId.get(id)).filter((f): f is BlocsDeFiche => !!f);
}

function parametresObjectif(objectif: Objectif, suivi: SuiviFicheObjectif[], aujourdhui: string): ParamsProjection {
  return {
    aDecouvrir: suivi.filter((s) => s.etat === 'pas-vue').length,
    rythme: objectif.rythme,
    aujourdhui,
    echeance: objectif.echeance,
    intensite: objectif.intensite,
    rappelsPrevus: suivi.map((s) => s.prochainRappel).filter((d): d is string => !!d),
  };
}

/** État d'un objectif (fonction pure). */
export function calculerStatut(
  objectif: Objectif,
  fiches: BlocsDeFiche[],
  etats: EtatBlocPlan[],
  aujourdhui: string,
): StatutObjectif {
  const etatsParFiche = grouperParFiche(etats);
  const suivi = fichesDeLObjectif(objectif, fiches).map((f) => suivreFiche(f, etatsParFiche.get(f.ficheId) ?? [], aujourdhui));
  const compte = {
    acquises: suivi.filter((s) => s.etat === 'acquise').length,
    aRevoir: suivi.filter((s) => s.etat === 'a-revoir').length,
    pasVues: suivi.filter((s) => s.etat === 'pas-vue').length,
    total: suivi.length,
  };
  const p = parametresObjectif(objectif, suivi, aujourdhui);
  const proj = projeter(p);
  const dansLesTemps = compte.pasVues === 0 || proj.tient;
  const prioritaires = new Set(objectif.prioritaires ?? []);
  const retirables = suivi.filter((s) => s.etat === 'pas-vue' && !prioritaires.has(s.ficheId)).map((s) => s.ficheId);
  return {
    objectif,
    joursRestants: joursRestantsAvant(objectif.echeance, aujourdhui),
    suivi,
    compte,
    dansLesTemps,
    phrase: phraseProjection(proj, objectif.rythme, objectif.echeance, aujourdhui, compte.pasVues === 0),
    propositions: dansLesTemps ? [] : propositionsChiffrees(p, retirables),
    sprintFinal: !objectif.archive && enSprintFinal(objectif.echeance, aujourdhui),
  };
}

/** État d'un objectif, à partir des blocs des fiches (fournis par l'appelant via le manifeste). */
export async function statutObjectif(
  objectif: Objectif,
  fiches: BlocsDeFiche[],
  aujourdhui?: string,
): Promise<StatutObjectif> {
  return calculerStatut(objectif, fiches, await tousLesBlocs(), aujourdhui ?? jourISO());
}

/** Calendrier prévisionnel (fonction pure) : d'aujourd'hui à la veille de l'échéance. */
export function calculerCalendrier(
  objectif: Objectif,
  fiches: BlocsDeFiche[],
  etats: EtatBlocPlan[],
  aujourdhui: string,
): JourProjete[] {
  const etatsParFiche = grouperParFiche(etats);
  const suivi = fichesDeLObjectif(objectif, fiches).map((f) => suivreFiche(f, etatsParFiche.get(f.ficheId) ?? [], aujourdhui));
  const veille = ajouterJours(objectif.echeance, -1);
  return projeter(parametresObjectif(objectif, suivi, aujourdhui)).jours.filter((j) => j.jour <= veille);
}

/** Calendrier prévisionnel d'un objectif : découvertes et rappels par jour jusqu'à l'échéance. */
export async function calendrier(
  objectif: Objectif,
  fiches: BlocsDeFiche[],
  aujourdhui?: string,
): Promise<{ jour: string; decouvertes: number; rappels: number; charge: number; sprint: boolean }[]> {
  return calculerCalendrier(objectif, fiches, await tousLesBlocs(), aujourdhui ?? jourISO());
}

/* ----------------------------------------------------------------- Oublis */

/** Oublis principaux (fonction pure) : blocs ratés le plus souvent, puis le plus récemment. */
export function calculerOublis(tests: TestBloc[], ficheIds: string[], limite = 5): Oubli[] {
  const fichesVisees = new Set(ficheIds);
  const parBloc = new Map<string, Oubli>();
  for (const t of tests) {
    if (t.su || !fichesVisees.has(t.ficheId)) continue;
    const o = parBloc.get(t.blocId);
    if (o) {
      o.oublis += 1;
      if (t.jour > o.dernierOubli) o.dernierOubli = t.jour;
    } else parBloc.set(t.blocId, { blocId: t.blocId, ficheId: t.ficheId, oublis: 1, dernierOubli: t.jour });
  }
  return [...parBloc.values()]
    .sort((a, b) => b.oublis - a.oublis || (a.dernierOubli < b.dernierOubli ? 1 : a.dernierOubli > b.dernierOubli ? -1 : 0))
    .slice(0, limite);
}

/** Oublis principaux (blocs ratés le plus souvent) parmi des fiches. */
export async function oublisPrincipaux(ficheIds: string[], limite?: number): Promise<Oubli[]> {
  return calculerOublis(await tousLesTestsBlocs(), ficheIds, limite);
}
