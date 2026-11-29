/**
 * Essais du planificateur par objectifs.
 *
 * Le planificateur ne produit jamais d'erreur visible quand il se trompe : une
 * règle d'écart inversée, un plafond oublié ou une capacité mal comptée donnent
 * simplement un programme du jour plausible et faux, qu'on ne relie à rien
 * des semaines plus tard. On éprouve donc les règles décidées avec
 * l'utilisateur sur des données fictives, par les fonctions pures que les
 * fonctions d'accès à IndexedDB se contentent d'alimenter.
 */
import {
  appliquerTest,
  calculerCalendrier,
  calculerOublis,
  calculerStatut,
  composerJournee,
  enSprintFinal,
  etatsDeDecouverte,
  faisabilite,
  intensiteDeFiche,
  plafondDeFiche,
  prochainEcart,
  projeter,
  suivreFiche,
  type BlocsDeFiche,
  type EtatBlocPlan,
} from '../src/lib/planificateur';
import { ajouterJours, type Intensite, type Objectif, type TestBloc } from '../src/lib/db';

let echecs = 0;
function verifier(titre: string, obtenu: unknown, attendu: unknown) {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!ok) echecs += 1;
  console.log(`  ${ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${titre}`);
  if (!ok) console.log(`      obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`);
}

const AUJ = '2026-12-01';
const MAINTENANT = '2026-12-01T10:00:00.000Z';

function fiche(id: string, n = 4): BlocsDeFiche {
  return { ficheId: id, titre: `Fiche ${id}`, matiere: 'Droit civil', blocIds: Array.from({ length: n }, (_, i) => `${id}.b${i}`) };
}
function objectif(o: Partial<Objectif> & Pick<Objectif, 'id' | 'echeance' | 'ficheIds'>): Objectif {
  return { nom: o.id, rythme: 2, intensite: 'normale', creeLe: '2026-11-01', majLe: '2026-11-01', ...o };
}
function etat(id: string, ficheId: string, e: Partial<EtatBlocPlan> = {}): EtatBlocPlan {
  return {
    id, ficheId, matiere: 'Droit civil', ecart: 2, du: AUJ, dernier: null,
    tests: 0, succes: 0, oublis: 0, majLe: '2026-11-20T10:00:00.000Z', ...e,
  };
}
const ctx = (intensite: Intensite = 'normale', plafond: string | null = null) => ({
  ficheId: 'f', matiere: 'Droit civil', aujourdhui: AUJ, maintenant: MAINTENANT, intensite, plafond,
});
/** Test de `n` blocs dont `sus` réussis, sur des blocs d'écart de base `ecart`. */
function tester(sus: number, n: number, ecart = 2, intensite: Intensite = 'normale', plafond: string | null = null) {
  const existants = Array.from({ length: n }, (_, i) => etat(`f.b${i}`, 'f', { ecart }));
  const resultats = existants.map((e, i) => ({ blocId: e.id, su: i < sus }));
  return appliquerTest(existants, resultats, ctx(intensite, plafond));
}

console.log('\nRÈGLE D’ÉCART — les quatre tranches');
{
  verifier('< 50 % : un bloc su revient le lendemain', prochainEcart({ ecart: 6 }, true, 0.4, 'normale'), 1);
  verifier('50-79 % : écart inchangé', prochainEcart({ ecart: 3 }, true, 0.6, 'normale'), 3);
  verifier('80-99 % : écart × 1,5', prochainEcart({ ecart: 4 }, true, 0.8, 'normale'), 6);
  verifier('100 % : écart × 3', prochainEcart({ ecart: 2 }, true, 1, 'normale'), 6);
  verifier('bloc raté : le lendemain, quel que soit le taux', prochainEcart({ ecart: 9 }, false, 0.9, 'normale'), 1);
  verifier('bloc jamais calendé : part de 2 jours', prochainEcart(null, true, 1, 'normale'), 6);
  verifier('bornes : 79 % reste dans 50-79', prochainEcart({ ecart: 3 }, true, 0.79, 'normale'), 3);
  verifier('bornes : 50 % pile est dans 50-79', prochainEcart({ ecart: 3 }, true, 0.5, 'normale'), 3);
}

console.log('\nRÈGLE D’ÉCART — intensités');
{
  verifier('soutenue : écarts ÷ 2', prochainEcart({ ecart: 2 }, true, 1, 'soutenue'), 3);
  verifier('légère : écarts × 1,5', prochainEcart({ ecart: 2 }, true, 1, 'legere'), 9);
  verifier('légère : un bloc raté revient quand même le lendemain', prochainEcart({ ecart: 2 }, false, 1, 'legere'), 1);
  verifier('soutenue : jamais moins d’un jour', prochainEcart({ ecart: 1 }, true, 0.6, 'soutenue'), 1);
}

console.log('\nTEST D’UNE FICHE — états et phrase de la règle');
{
  const r = tester(4, 6, 3);
  verifier('4/6 : score', [r.sus, r.total], [4, 6]);
  verifier('4/6 : blocs sus à J+3, ratés à J+1', r.etats.map((e) => e.du), [
    '2026-12-04', '2026-12-04', '2026-12-04', '2026-12-04', '2026-12-02', '2026-12-02',
  ]);
  verifier('4/6 : écart de base des ratés remis à 1', r.etats.map((e) => e.ecart), [3, 3, 3, 3, 1, 1]);
  verifier('4/6 : phrase', r.regle, "4/6, entre 50 et 79 % : l'écart reste de 3 jours, les blocs ratés reviennent demain.");
  verifier('prochain rappel : le plus proche', r.prochainRappel, '2026-12-02');
  verifier('compteurs', [r.etats[0].tests, r.etats[0].succes, r.etats[4].oublis], [1, 1, 1]);
  verifier('dernier test horodaté', r.etats[0].dernier, { le: MAINTENANT, su: true });

  verifier('2/6 : toute la fiche demain', tester(2, 6).etats.every((e) => e.du === '2026-12-02'), true);
  verifier('2/6 : phrase', tester(2, 6).regle, '2/6, moins de 50 % : toute la fiche revient demain.');
  verifier('5/6 : phrase (× 1,5 d’un écart de 2 = 3 jours)', tester(5, 6).regle,
    "5/6, entre 80 et 99 % : l'écart des blocs sus passe à 3 jours, le bloc raté revient demain.");
  verifier('6/6 : phrase', tester(6, 6).regle, "6/6, 100 % : l'écart passe à 6 jours.");
  verifier('6/6 soutenue : la phrase dit l’intensité', tester(6, 6, 2, 'soutenue').regle,
    "6/6, 100 % : l'écart passe à 3 jours (intensité soutenue).");
  verifier('aucun bloc : rien ne change', appliquerTest([], [], ctx()).regle, 'Aucun bloc testé : rien ne change.');
}

console.log('\nPLAFOND — jamais de rappel au-delà de l’échéance');
{
  const r = tester(6, 6, 4, 'normale', '2026-12-05');
  verifier('12 jours ramenés à la veille de l’échéance', r.etats.every((e) => e.du === '2026-12-05'), true);
  verifier('la phrase le dit', r.regle,
    "6/6, 100 % : l'écart passe à 12 jours, ramené au plus tard au 5 décembre, veille de l'échéance.");
  const objs = [
    objectif({ id: 'loin', echeance: '2027-01-30', ficheIds: ['f'], intensite: 'legere' }),
    objectif({ id: 'proche', echeance: '2026-12-10', ficheIds: ['f'], intensite: 'soutenue' }),
    objectif({ id: 'archive', echeance: '2026-12-03', ficheIds: ['f'], archive: true }),
    objectif({ id: 'autre', echeance: '2026-12-04', ficheIds: ['g'] }),
  ];
  verifier('plafond : veille de l’échéance active la plus proche contenant la fiche', plafondDeFiche(objs, 'f', AUJ), '2026-12-09');
  verifier('intensité : celle de l’objectif le plus proche', intensiteDeFiche(objs, 'f', AUJ), 'soutenue');
  verifier('fiche hors objectif : normale, sans plafond', [intensiteDeFiche(objs, 'h', AUJ), plafondDeFiche(objs, 'h', AUJ)], ['normale', null]);
  const demain = [objectif({ id: 'demain', echeance: '2026-12-02', ficheIds: ['f'] })];
  verifier('échéance demain : pas de plafond avant demain', plafondDeFiche(demain, 'f', AUJ), null);
}

console.log('\nDÉCOUVERTE');
{
  const f = fiche('f', 3);
  const n = etatsDeDecouverte(f, new Set(['f.b1']), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'normale', plafond: null });
  verifier('crée les blocs absents seulement', n.map((e) => e.id), ['f.b0', 'f.b2']);
  verifier('premier rappel à J+2', n.map((e) => [e.ecart, e.du]), [[2, '2026-12-03'], [2, '2026-12-03']]);
  verifier('jour de découverte noté', n[0].decouverte, AUJ);
  const leg = etatsDeDecouverte(f, new Set(), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'legere', plafond: null });
  verifier('légère : premier rappel à J+3', leg[0].du, '2026-12-04');
  const sout = etatsDeDecouverte(f, new Set(), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'soutenue', plafond: null });
  verifier('soutenue : premier rappel à J+1', sout[0].du, '2026-12-02');
  const vide = etatsDeDecouverte(fiche('v', 0), new Set(), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'normale', plafond: null });
  verifier('fiche sans bloc essentiel : un marqueur, puis « acquise »', [vide.length, suivreFiche(fiche('v', 0), vide, AUJ).etat], [1, 'acquise']);
}

console.log('\nSUIVI D’UNE FICHE');
{
  const f = fiche('f', 3);
  verifier('aucun état : pas vue', suivreFiche(f, [], AUJ).etat, 'pas-vue');
  const tous = f.blocIds.map((id) => etat(id, 'f', { du: '2026-12-08', dernier: { le: MAINTENANT, su: true }, tests: 1 }));
  verifier('tous sus au dernier test : acquise', suivreFiche(f, tous, AUJ).etat, 'acquise');
  const un = [...tous.slice(0, 2), etat('f.b2', 'f', { du: '2026-11-30', dernier: { le: MAINTENANT, su: false }, tests: 1 })];
  const s = suivreFiche(f, un, AUJ);
  verifier('un raté : à revoir, ce bloc est dû', [s.etat, s.blocsDus], ['a-revoir', ['f.b2']]);
  verifier('dernier test : 2/3', s.dernierTest, { sus: 2, total: 3, le: MAINTENANT });
  verifier('prochain rappel : le plus proche', s.prochainRappel, '2026-11-30');
}

console.log('\nRESTITUTION LE JOUR DE LA DÉCOUVERTE');
{
  const f = fiche('d', 3);
  const decouverts = etatsDeDecouverte(f, new Set(), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'normale', plafond: null });
  const r = appliquerTest(
    decouverts,
    [
      { blocId: 'd.b0', su: true },
      { blocId: 'd.b1', su: true },
      { blocId: 'd.b2', su: false },
    ],
    { ficheId: 'd', matiere: 'M', aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'normale', plafond: null },
  );
  const parId = new Map(r.etats.map((e) => [e.id, e]));
  verifier('bloc su : garde son premier rappel à J+2', parId.get('d.b0')!.du, ajouterJours(AUJ, 2));
  verifier('bloc su : écart de base inchangé', parId.get('d.b0')!.ecart, 2);
  verifier('bloc raté : revient le lendemain', parId.get('d.b2')!.du, ajouterJours(AUJ, 1));
}

console.log('\nFAISABILITÉ');
{
  const ok = faisabilite(10, 2, '2026-12-31', AUJ);
  verifier('10 fiches à 2 par jour en 30 jours : tient', ok.tient, true);
  verifier('charge totale 10 × 2', ok.chargeTotale, 20);
  verifier('jours disponibles', ok.joursDisponibles, 30);
  verifier('pas de proposition quand ça tient', ok.propositions, []);
  verifier('phrase', ok.phrase.startsWith('Dans les temps : toutes les fiches vues le '), true);
  verifier('déterministe', JSON.stringify(faisabilite(10, 2, '2026-12-31', AUJ)), JSON.stringify(ok));

  const ko = faisabilite(40, 1, '2026-12-21', AUJ);
  verifier('40 fiches à 1 par jour en 20 jours : ne tient pas', ko.tient, false);
  verifier('la fin de découverte dépasse la veille', ko.finDecouverte > '2026-12-20', true);
  verifier('trois propositions', ko.propositions.map((p) => p.type), ['rythme', 'echeance', 'retirer']);
  const [r, e, k] = ko.propositions;
  verifier('rythme proposé : tient', faisabilite(40, r.valeur as number, '2026-12-21', AUJ).tient, true);
  verifier('rythme proposé : minimal (½ de moins ne tient pas)', faisabilite(40, (r.valeur as number) - 0.5, '2026-12-21', AUJ).tient, false);
  verifier('échéance proposée : tient', faisabilite(40, 1, e.valeur as string, AUJ).tient, true);
  verifier('échéance proposée : la plus proche', faisabilite(40, 1, ajouterJours(e.valeur as string, -1), AUJ).tient, false);
  const n = 40 - (k.valeur as number);
  verifier('fiches retirées : le reste tient', faisabilite(n, 1, '2026-12-21', AUJ).tient, true);
  verifier('fiches retirées : le minimum', faisabilite(n + 1, 1, '2026-12-21', AUJ).tient, false);
  verifier('phrase factuelle du retard', /^À 1 fiche par jour, la dernière fiche serait vue le .+ après la veille de l'échéance/.test(ko.phrase), true);
  verifier('échéance passée : ne tient pas, sans rythme proposé', [
    faisabilite(3, 2, '2026-11-30', AUJ).tient,
    faisabilite(3, 2, '2026-11-30', AUJ).propositions.some((p) => p.type === 'rythme'),
  ], [false, false]);
}

console.log('\nPROJECTION');
{
  const p = projeter({ aDecouvrir: 2, rythme: 1, aujourdhui: AUJ, echeance: '2026-12-20' });
  verifier('deux découvertes les deux premiers jours', p.jours.slice(0, 2).map((j) => j.decouvertes), [1, 1]);
  verifier('rappels à J+2 et J+8 de chaque découverte', p.jours.filter((j) => j.rappels).map((j) => j.jour), [
    '2026-12-03', '2026-12-04', '2026-12-09', '2026-12-10',
  ]);
  const charge = p.jours.reduce((s, j) => s + j.charge, 0);
  verifier('charge totale = 2 × (1 + 0,5 × 2)', charge, 4);
  const court = projeter({ aDecouvrir: 1, rythme: 1, aujourdhui: AUJ, echeance: '2026-12-06' });
  verifier('pas de rappel au-delà de la veille', court.jours.filter((j) => j.rappels).map((j) => j.jour), ['2026-12-03']);
  const demi = projeter({ aDecouvrir: 3, rythme: 0.5, aujourdhui: AUJ, echeance: '2027-01-30' });
  verifier('½ par jour : une découverte tous les deux jours, retardée par le rappel', demi.jours.slice(0, 6).map((j) => j.decouvertes), [0, 1, 0, 0, 1, 0]);
}

console.log('\nSPRINT FINAL');
{
  verifier('J-4 : pas encore', enSprintFinal('2026-12-05', AUJ), false);
  verifier('J-3 à J : sprint', ['2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01'].map((e) => enSprintFinal(e, AUJ)), [true, true, true, true]);
  verifier('échéance passée : plus de sprint', enSprintFinal('2026-11-30', AUJ), false);

  const fA = fiche('a', 2); // acquise, testée avant le sprint
  const fB = fiche('b', 2); // non acquise, rien de dû
  const fC = fiche('c', 2); // acquise, testée pendant le sprint
  const obj = objectif({ id: 'exam', nom: 'Partiel', echeance: '2026-12-03', ficheIds: ['a', 'b', 'c'], rythme: 0 });
  const etats = [
    ...fA.blocIds.map((id) => etat(id, 'a', { du: '2026-12-02', dernier: { le: '2026-11-25T10:00:00.000Z', su: true }, tests: 2 })),
    etat('b.b0', 'b', { du: '2026-12-02', dernier: { le: '2026-11-30T10:00:00.000Z', su: true }, tests: 1 }),
    etat('b.b1', 'b', { du: '2026-12-02', dernier: { le: '2026-11-30T10:00:00.000Z', su: false }, tests: 1 }),
    ...fC.blocIds.map((id) => etat(id, 'c', { du: '2026-12-02', dernier: { le: '2026-11-30T10:00:00.000Z', su: true }, tests: 3 })),
  ];
  const j = composerJournee([obj], [fA, fB, fC], etats, AUJ);
  verifier('à tester : a (jamais testée depuis J-3) et b (non acquise)', j.aTester.map((e) => e.ficheId), ['a', 'b']);
  verifier('b : seulement ses blocs non sus', j.aTester[1].blocsDus, ['b.b1']);
  verifier('raison du sprint', j.aTester[1].raison, 'Sprint final de « Partiel » (J-2) : fiche pas encore acquise, elle revient chaque jour.');
  verifier('rappels au-delà de la capacité : ils passent quand même', [j.capacite, j.charge], [0, 1]);
  const statut = calculerStatut(obj, [fA, fB, fC], etats, AUJ);
  verifier('statut : sprint final, 2 acquises, 1 à revoir', [statut.sprintFinal, statut.compte.acquises, statut.compte.aRevoir], [true, 2, 1]);
}

console.log('\nJOURNÉE — composition sur des données fictives');
{
  const fiches = ['p1', 'p2', 'p3', 'p4', 'q1', 'q2', 'q3', 'r1'].map((id) => fiche(id, 3));
  const proche = objectif({ id: 'proche', nom: 'Obligations', echeance: '2026-12-20', ficheIds: ['p1', 'p2', 'p3', 'p4'], rythme: 2 });
  const loin = objectif({ id: 'loin', nom: 'Contrats', echeance: '2027-01-20', ficheIds: ['q1', 'q2', 'q3', 'p3'], rythme: 1, creeLe: '2026-10-01' });
  const archive = objectif({ id: 'vieux', echeance: '2027-02-01', ficheIds: ['r1'], rythme: 5, archive: true });
  const etats: EtatBlocPlan[] = [
    // p1 : vue, un bloc dû (raté le 28 nov.).
    etat('p1.b0', 'p1', { du: '2026-12-04', dernier: { le: '2026-11-28T10:00:00.000Z', su: true }, tests: 1 }),
    etat('p1.b1', 'p1', { du: '2026-12-04', dernier: { le: '2026-11-28T10:00:00.000Z', su: true }, tests: 1 }),
    etat('p1.b2', 'p1', { du: '2026-11-29', dernier: { le: '2026-11-28T10:00:00.000Z', su: false }, tests: 1 }),
    // q1 : découverte le 29 nov., premier rappel aujourd'hui.
    ...['q1.b0', 'q1.b1', 'q1.b2'].map((id) => etat(id, 'q1', { du: AUJ, decouverte: '2026-11-29' })),
    // p2 : vue, rien de dû.
    ...['p2.b0', 'p2.b1', 'p2.b2'].map((id) => etat(id, 'p2', { du: '2026-12-09', dernier: { le: '2026-11-30T10:00:00.000Z', su: true }, tests: 1 })),
  ];
  const j = composerJournee([loin, archive, proche], fiches, etats, AUJ);
  verifier('capacité : somme des rythmes des objectifs actifs', j.capacite, 3);
  verifier('à tester : p1 puis q1 (objectif le plus proche d’abord)', j.aTester.map((e) => e.ficheId), ['p1', 'q1']);
  verifier('p1 : seul le bloc dû', j.aTester[0].blocsDus, ['p1.b2']);
  verifier('raison de p1', j.aTester[0].raison,
    "2/3 au dernier test, le 28 novembre : 1 bloc sur 3 à revoir aujourd'hui (prévu le 29 novembre).");
  verifier('raison de q1', j.aTester[1].raison, 'Premier rappel, découverte le 29 novembre.');
  verifier('à découvrir : 3 − 2 × ½ = 2 fiches, dans l’ordre de l’objectif le plus proche', j.aDecouvrir.map((e) => e.ficheId), ['p3', 'p4']);
  verifier('p3 appartient aux deux objectifs', j.aDecouvrir[0].objectifIds, ['proche', 'loin']);
  verifier('raison d’une découverte', j.aDecouvrir[0].raison, 'Fiche suivante de « Obligations » (3/4), échéance le 20 décembre.');
  verifier('charge', [j.charge, j.aTester[0].charge, j.aDecouvrir[0].charge], [3, 0.5, 1]);
  verifier('objectif archivé ignoré', [...j.aTester, ...j.aDecouvrir].some((e) => e.ficheId === 'r1'), false);

  // Après avoir découvert p3 dans la journée, la capacité ne se rouvre pas.
  const apres = [...etats, ...etatsDeDecouverte(fiches[2], new Set(), { aujourdhui: AUJ, maintenant: MAINTENANT, intensite: 'normale', plafond: null })];
  const j2 = composerJournee([loin, archive, proche], fiches, apres, AUJ);
  verifier('une découverte faite compte dans la journée', [j2.dejaFait, j2.aDecouvrir.map((e) => e.ficheId)], [1, ['p4']]);

  // Beaucoup de rappels : pas de découverte, mais tous les rappels restent.
  const charges = fiches.slice(0, 7).flatMap((f) => f.blocIds.map((id) => etat(id, f.ficheId, { du: '2026-11-30', dernier: { le: '2026-11-27T10:00:00.000Z', su: false }, tests: 1 })));
  const j3 = composerJournee([loin, proche], fiches, charges, AUJ);
  verifier('7 rappels pour une capacité de 3 : tous passent, aucune découverte', [j3.aTester.length, j3.aDecouvrir.length], [7, 0]);
}

console.log('\nSTATUT ET CALENDRIER D’UN OBJECTIF');
{
  const fiches = Array.from({ length: 12 }, (_, i) => fiche(`s${i}`, 2));
  const obj = objectif({ id: 'o', echeance: '2026-12-08', ficheIds: fiches.map((f) => f.ficheId), rythme: 1, prioritaires: ['s11'] });
  const st = calculerStatut(obj, fiches, [], AUJ);
  verifier('12 fiches à 1 par jour en 7 jours : en retard', [st.dansLesTemps, st.joursRestants], [false, 7]);
  const retirer = st.propositions.find((p) => p.type === 'retirer');
  verifier('fiches à retirer : les dernières, jamais la prioritaire', (retirer?.valeur as string[]).includes('s11'), false);
  verifier('fiches à retirer : prises en fin de liste', (retirer?.valeur as string[]).at(-1), 's10');
  const cal = calculerCalendrier(obj, fiches, [], AUJ);
  verifier('calendrier : d’aujourd’hui à la veille', [cal[0].jour, cal.at(-1)!.jour], [AUJ, '2026-12-07']);
  verifier('calendrier : sprint sur les trois derniers jours', cal.filter((j) => j.sprint).map((j) => j.jour), ['2026-12-05', '2026-12-06', '2026-12-07']);
  const large = objectif({ ...obj, echeance: '2027-01-31', rythme: 2 });
  const st2 = calculerStatut(large, fiches, [], AUJ);
  verifier('dans les temps : phrase et aucune proposition', [st2.dansLesTemps, st2.phrase, st2.propositions], [
    true, 'Dans les temps : toutes les fiches vues le 9 décembre.', [],
  ]);
}

console.log('\nOUBLIS PRINCIPAUX');
{
  const t = (blocId: string, jour: string, su = false): TestBloc => ({
    id: `${blocId}-${jour}`, blocId, ficheId: blocId.split('.')[0], matiere: 'Droit civil', le: `${jour}T10:00:00.000Z`, jour, su, source: 'tester',
  });
  const tests = [
    t('a.b1', '2026-11-20'), t('a.b1', '2026-11-22'), t('a.b2', '2026-11-25'), t('a.b3', '2026-11-21'),
    t('a.b3', '2026-11-23'), t('a.b2', '2026-11-26', true), t('z.b1', '2026-11-27'), t('z.b1', '2026-11-28'), t('z.b1', '2026-11-29'),
  ];
  const o = calculerOublis(tests, ['a']);
  verifier('groupés par bloc, triés par oublis puis date', o.map((x) => [x.blocId, x.oublis, x.dernierOubli]), [
    ['a.b3', 2, '2026-11-23'], ['a.b1', 2, '2026-11-22'], ['a.b2', 1, '2026-11-25'],
  ]);
  verifier('limite', calculerOublis(tests, ['a', 'z'], 1).map((x) => x.blocId), ['z.b1']);
}

console.log(echecs ? `\n\x1b[31m${echecs} échec(s)\x1b[0m\n` : '\n\x1b[32mTout passe.\x1b[0m\n');
process.exit(echecs ? 1 : 0);
