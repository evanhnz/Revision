/**
 * Essais du moteur d'exercices (src/lib/exercices.ts).
 *
 * Le moteur est pur : on lui donne des fiches fabriquées à la main et un
 * aléatoire déterministe, et l'on vérifie ce qui ne doit jamais casser sans
 * bruit — une bonne réponse absente des choix, un distracteur identique à la
 * bonne réponse, un ordre chronologique faux, une forme impossible proposée
 * quand même, ou une forme reprise deux fois de suite alors qu'une autre
 * était possible.
 */
import {
  composerSession,
  corriger,
  exercicePourBloc,
  formesPossibles,
  lireDate,
  texteBrut,
  trouer,
  type Exercice,
  type FormeExercice,
} from '../src/lib/exercices';
import type { Bloc, Fiche } from '../src/lib/contenu';

let echecs = 0;
function verifier(titre: string, obtenu: unknown, attendu: unknown) {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!ok) echecs += 1;
  console.log(`  ${ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${titre}`);
  if (!ok) console.log(`      obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`);
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function graine(n: number): () => number {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Fiches d'essai ─────────────────────────────────────────────────────── */

const arret = (id: string, nom: string, date: string, portee: string, formule?: string): Bloc => ({
  id,
  type: 'arret',
  nom,
  essentiel: true,
  champs: { nom, juridiction: 'CE', date, portee: `<span>${portee}</span>`, ...(formule ? { formule } : {}) },
  liste: [],
});
const definition = (id: string, terme: string, texte: string): Bloc => ({
  id,
  type: 'definition',
  nom: terme,
  essentiel: true,
  champs: { terme, texte },
  liste: [],
});

const A1 = arret('f1.a1', 'Benjamin', '19 mai 1933', 'La mesure de police doit être la moins attentatoire possible.', '« il doit concilier l&#39;exercice de ses pouvoirs avec le respect de la liberté de réunion »');
const A2 = arret('f1.a2', 'Morsang-sur-Orge', '27 octobre 1995', 'La dignité de la personne humaine est une composante de l&#39;ordre public.');
const A3 = arret('f1.a3', 'Blanco', '8 février 1873', 'La responsabilité de l&#39;État relève du juge administratif.');
const A4 = arret('f1.a4', 'Cadot', '1889', 'Le Conseil d&#39;État juge de droit commun.');
const D1 = definition('f1.d1', 'Police administrative', 'Pouvoir d&#39;adopter des mesures restrictives des libertés pour prévenir les troubles.');
const D2 = definition('f1.d2', 'Police judiciaire', 'Activité de recherche et de répression des infractions déterminées.');
const D3 = definition('f1.d3', 'Ordre public', 'Ensemble des conditions de sécurité, tranquillité et salubrité publiques.');
const T1: Bloc = {
  id: 'f1.t1',
  type: 'texte',
  nom: 'art. L. 2212-2 CGCT',
  essentiel: true,
  champs: { ref: 'art. L. 2212-2 CGCT', citation: '« La police municipale a pour objet d&#39;assurer le bon ordre, la sûreté, la sécurité et la salubrité publiques. »' },
  liste: [],
};
const E1: Bloc = {
  id: 'f1.e1',
  type: 'etapes',
  nom: 'Contrôler une mesure de police',
  essentiel: true,
  champs: { titre: 'Contrôler une mesure de police' },
  liste: ['But d&#39;ordre public ?', 'Menace réelle ?', 'Mesure proportionnée ?'],
};
const E2: Bloc = { ...E1, id: 'f1.e2', nom: 'Deux étapes', champs: { titre: 'Deux étapes' }, liste: ['Un', 'Deux'] };
const C1: Bloc = {
  id: 'f1.c1',
  type: 'comparer',
  nom: 'Polices',
  essentiel: true,
  champs: { titre: 'Polices', colonnes: ['Administrative', 'Judiciaire'] },
  liste: [
    { critere: 'Finalité', valeurs: ['Prévenir', 'Réprimer'] },
    { critere: 'Doublon', valeurs: ['Même chose', 'Même chose'] },
  ],
};
const R1: Bloc = {
  id: 'f1.r1',
  type: 'retenir',
  nom: 'Composantes',
  essentiel: true,
  champs: { titre: 'Composantes' },
  liste: ['Sécurité', 'Moralité', 'Dignité'],
};
const FIAB: Bloc = { id: 'f1.l0', type: 'fiabilite', nom: null, essentiel: false, champs: { texte: '<p>Sources</p>' }, liste: [] };

const fiche = (id: string, blocs: Bloc[], extra: Partial<Fiche> = {}): Fiche => ({
  id,
  titre: `Fiche ${id}`,
  matiere: 'Droit administratif',
  fascicule: 'Police',
  chemin: ['Droit administratif', 'Police'],
  tags: [],
  cours: [{ type: 'md', html: '<h3>I.</h3>' }, ...blocs.map((bloc) => ({ type: 'bloc' as const, bloc }))],
  sommaire: [],
  flashcards: [],
  quiz: [],
  podcast: null,
  ...extra,
});

const F1 = fiche('f1', [FIAB, A1, A2, A3, A4, D1, D2, D3, T1, E1, E2, C1, R1], {
  flashcards: [{ id: 'f1.c-x', question: 'Pourquoi <Benjamin> ?', reponse: 'Proportionnalité', blocs: ['f1.a1'] }],
  quiz: [{ id: 'f1.q-x', question: 'Benjamin ?', options: ['Oui', 'Non'], bonnes: [0], blocs: ['f1.a1'] }],
});
const voisins = F1.cours.flatMap((s) => (s.type === 'bloc' && s.bloc.essentiel ? [s.bloc] : []));
const seul = fiche('seul', [A2]);

/* ── Utilitaires ────────────────────────────────────────────────────────── */

console.log('\nTEXTE BRUT');
verifier('balises retirées, entités décodées', texteBrut('<b>l&#39;ordre</b>&nbsp;<span class="x">public</span> &amp; «&#x20AC;»'), "l'ordre public & «€»");
verifier('tableau joint', texteBrut(['a', '<i>b</i>']), 'a, b');

console.log('\nDATES');
verifier('date complète', lireDate('27 octobre 1995'), { cle: 19951027, anneeSeule: false });
verifier('1er et accents', lireDate('1er février 1990'), { cle: 19900201, anneeSeule: false });
verifier('année seule', lireDate('1889'), { cle: 18890000, anneeSeule: true });
verifier('illisible', lireDate('inconnue'), null);

console.log('\nTROUS');
{
  const t = trouer("« La police municipale a pour objet d'assurer le bon ordre »", graine(1))!;
  verifier('au moins un trou', t.manquants.length >= 1, true);
  verifier('les trous sont des mots porteurs', t.manquants.every((m) => m.replace(/^[a-z]['’]/i, '').length >= 5), true);
  verifier('le HTML de réponse rend les manquants', t.manquants.every((m) => t.reponse.includes(`<mark>${m}</mark>`)), true);
  verifier('texte sans mot porteur : impossible', trouer('Oui, et non.', graine(1)), null);
}

/* ── Formes par type ────────────────────────────────────────────────────── */

const formes = (b: Bloc, v = voisins, f = F1) => formesPossibles(b, f, v).sort();

console.log('\nFORMES POSSIBLES');
verifier(
  'arrêt riche (formule, voisins datés, vivier)',
  formes(A1),
  ['association', 'chronologie', 'inverse', 'qcm', 'rappel', 'trous', 'vivier', 'vrai-faux'],
);
verifier('arrêt seul, sans formule : rappel et inverse', formes(A2, [A2], seul), ['inverse', 'rappel']);
verifier('arrêt avec un seul voisin : pas de QCM ni d\'association', formes(A2, [A2, A3], seul), ['inverse', 'rappel', 'vrai-faux']);
verifier('définition', formes(D1), ['association', 'inverse', 'qcm', 'rappel', 'trous']);
verifier('texte', formes(T1), ['inverse', 'rappel', 'trous']);
verifier('étapes (3)', formes(E1), ['chronologie', 'rappel', 'trous']);
verifier('étapes (2) : pas de remise en ordre', formes(E2), ['rappel', 'trous']);
verifier('comparer', formes(C1), ['qcm', 'rappel', 'vrai-faux']);
verifier('retenir', formes(R1), ['rappel', 'trous']);

/* ── Cohérence de chaque exercice, sur beaucoup de tirages ─────────────── */

console.log('\nCOHÉRENCE DES EXERCICES (500 tirages par bloc)');
{
  const problemes: string[] = [];
  const vues = new Map<string, Set<FormeExercice>>();
  for (const b of voisins) {
    for (let s = 0; s < 500; s++) {
      const e = exercicePourBloc(b, F1, voisins, undefined, graine(s));
      (vues.get(b.id) ?? vues.set(b.id, new Set()).get(b.id)!).add(e.forme);
      const ids = (e.choix ?? []).map((c) => c.id);
      if (new Set(ids).size !== ids.length) problemes.push(`${e.id} : identifiants de choix en double`);
      const textes = (e.choix ?? []).map((c) => texteBrut(c.html));
      if (e.forme !== 'association' && new Set(textes).size !== textes.length) problemes.push(`${e.id} : deux choix identiques`);
      if (e.bonnes?.some((id) => !ids.includes(id))) problemes.push(`${e.id} : bonne réponse absente des choix`);
      if (e.autoCorrige && !(e.bonnes?.length || e.attendu?.length)) problemes.push(`${e.id} : auto-corrigé sans solution`);
      if (e.blocIds.join() !== b.id) problemes.push(`${e.id} : blocIds inattendus`);
      if (e.forme === 'chronologie') {
        if (!e.attendu || e.attendu.length < 3) problemes.push(`${e.id} : moins de trois éléments à ordonner`);
        if (e.choix!.map((c) => c.id).join() === e.attendu!.join()) problemes.push(`${e.id} : déjà dans l'ordre`);
        if (!corriger(e, e.attendu!)) problemes.push(`${e.id} : l'ordre attendu n'est pas accepté`);
      }
      if (e.forme === 'association') {
        if (!corriger(e, e.attendu!)) problemes.push(`${e.id} : les paires attendues ne sont pas acceptées`);
        if (corriger(e, [...e.attendu!.slice(1), 'g0=dX'])) problemes.push(`${e.id} : une paire fausse est acceptée`);
      }
      if (e.bonnes && !corriger(e, e.bonnes)) problemes.push(`${e.id} : la bonne réponse est refusée`);
      if (e.forme === 'qcm' && e.bonnes && corriger(e, ids.filter((id) => !e.bonnes!.includes(id)).slice(0, 1)))
        problemes.push(`${e.id} : un distracteur est accepté`);
    }
  }
  verifier('aucune incohérence', problemes.slice(0, 5), []);
  verifier('toutes les formes de l\'arrêt riche finissent par sortir', [...vues.get(A1.id)!].sort(), formes(A1));
}

console.log('\nCONTENU DES EXERCICES');
{
  // Chronologie : l'ordre attendu suit les dates (Blanco 1873, Cadot 1889, Benjamin 1933, Morsang 1995).
  const rang: Record<string, number> = { 'f1.a3': 1873, 'f1.a4': 1889, 'f1.a1': 1933, 'f1.a2': 1995 };
  let chrono: Exercice | null = null;
  for (let s = 0; s < 200 && !chrono; s++) {
    const e = exercicePourBloc(A1, F1, voisins, undefined, graine(s));
    if (e.forme === 'chronologie') chrono = e;
  }
  verifier('chronologie croissante', chrono!.attendu!.map((id) => rang[id]).every((v, i, t) => i === 0 || t[i - 1] < v), true);
  verifier('chronologie : les dates ne sont pas dans les choix', chrono!.choix!.some((c) => /1933|1995/.test(c.html)), false);

  // QCM sur un arrêt : distracteurs = portées d'autres arrêts.
  let qcm: Exercice | null = null;
  for (let s = 0; s < 200 && !qcm; s++) {
    const e = exercicePourBloc(A2, F1, voisins, undefined, graine(s));
    if (e.forme === 'qcm') qcm = e;
  }
  const portees = [A1, A2, A3, A4].map((b) => texteBrut(b.champs.portee));
  verifier('QCM : chaque choix est une portée d\'arrêt', qcm!.choix!.every((c) => portees.includes(texteBrut(c.html))), true);
  verifier('QCM : la bonne est la portée du bloc', texteBrut(qcm!.choix!.find((c) => c.id === qcm!.bonnes![0])!.html), portees[1]);

  // Vrai-faux : la réponse « vrai » correspond à la portée du bloc affichée.
  let coherents = true;
  for (let s = 0; s < 200; s++) {
    const e = exercicePourBloc(A1, F1, voisins, undefined, graine(s));
    if (e.forme !== 'vrai-faux') continue;
    const montreLaBonne = e.enonceHtml.includes(String(A1.champs.portee));
    if (montreLaBonne !== (e.bonnes![0] === 'vrai')) coherents = false;
  }
  verifier('vrai-faux cohérent avec la portée affichée', coherents, true);

  // Comparer : la bonne colonne porte la valeur affichée ; le doublon n'est jamais interrogé.
  let bonneColonne = true;
  let doublon = false;
  for (let s = 0; s < 200; s++) {
    const e = exercicePourBloc(C1, F1, voisins, undefined, graine(s));
    if (e.enonceHtml.includes('Doublon')) doublon = true;
    if (e.forme !== 'qcm') continue;
    const valeur = e.enonceHtml.includes('Prévenir') ? 'Prévenir' : 'Réprimer';
    const attendue = valeur === 'Prévenir' ? 'Administrative' : 'Judiciaire';
    if (e.choix!.find((c) => c.id === e.bonnes![0])!.html !== attendue) bonneColonne = false;
  }
  verifier('comparer : bonne colonne', bonneColonne, true);
  verifier('comparer : valeur commune aux deux colonnes jamais interrogée', doublon, false);

  // Étapes : l'ordre attendu est celui du cours.
  let etapes: Exercice | null = null;
  for (let s = 0; s < 200 && !etapes; s++) {
    const e = exercicePourBloc(E1, F1, voisins, undefined, graine(s));
    if (e.forme === 'chronologie') etapes = e;
  }
  verifier('étapes : ordre du cours', etapes!.attendu, ['e0', 'e1', 'e2']);
  verifier(
    'étapes : les choix portent le texte des étapes',
    etapes!.attendu!.map((id) => etapes!.choix!.find((c) => c.id === id)!.html),
    E1.liste,
  );

  // Vivier : le texte brut écrit dans la fiche est échappé.
  let vivierOuvert: Exercice | null = null;
  for (let s = 0; s < 400 && !vivierOuvert; s++) {
    const e = exercicePourBloc(A1, F1, voisins, undefined, graine(s));
    if (e.forme === 'vivier' && !e.autoCorrige) vivierOuvert = e;
  }
  verifier('vivier ouvert échappé', vivierOuvert!.enonceHtml, '<p>Pourquoi &lt;Benjamin&gt; ?</p>');
}

console.log('\nVARIATION (_eviter)');
{
  let reprises = 0;
  for (let s = 0; s < 300; s++) {
    const e = exercicePourBloc(A1, F1, voisins, 'qcm', graine(s));
    if (e.forme === 'qcm') reprises++;
  }
  verifier('la forme à éviter ne revient jamais quand une autre est possible', reprises, 0);
  const e = exercicePourBloc(A2, seul, [A2], 'rappel', graine(3));
  verifier('repli : forme à éviter écartée, il reste « inverse »', e.forme, 'inverse');
  const r = exercicePourBloc({ ...R1, liste: ['Un seul'] }, F1, voisins, 'rappel', graine(3));
  verifier('seule forme possible : reprise malgré _eviter', r.forme, 'rappel');
}

/* ── Sessions ───────────────────────────────────────────────────────────── */

console.log('\nSESSIONS');
{
  const F2 = fiche('f2', [arret('f2.a1', 'Société Commerciale de l’Ouest africain', '22 janvier 1921', 'Les SPIC relèvent du droit privé.')]);
  const ordre = composerSession([F1, F2], { type: 'tout-ordre' }, undefined, graine(1));
  verifier('tout-ordre : ordre du cours, blocs non essentiels exclus', ordre.map((e) => e.blocIds[0]), [...voisins.map((b) => b.id), 'f2.a1']);
  verifier('tout-ordre : ficheId de chaque exercice', ordre.map((e) => e.ficheId).slice(-2), ['f1', 'f2']);
  const melange = composerSession([F1, F2], { type: 'tout-hasard' }, undefined, graine(1));
  verifier('tout-hasard : tous les blocs, une fois', melange.map((e) => e.blocIds[0]).sort(), ordre.map((e) => e.blocIds[0]).sort());
  verifier('tout-hasard : ordre changé', melange.map((e) => e.blocIds[0]).join() !== ordre.map((e) => e.blocIds[0]).join(), true);
  const hasard = composerSession([F1, F2], { type: 'hasard', nombre: 5 }, undefined, graine(2));
  verifier('hasard : nombre demandé', hasard.length, 5);
  verifier('hasard : sans doublon', new Set(hasard.map((e) => e.blocIds[0])).size, 5);
  verifier('hasard : plafonné au nombre de blocs', composerSession([F2], { type: 'hasard', nombre: 9 }, undefined, graine(2)).length, 1);
  const restreinte = composerSession([F1, F2], { type: 'tout-ordre' }, ['f1.a2', 'f2.a1', 'inconnu'], graine(4));
  verifier('restreindreA : seulement ces blocs', restreinte.map((e) => e.blocIds[0]), ['f1.a2', 'f2.a1']);
  verifier(
    'restreindreA : les voisins restent disponibles (arrêt seul interrogeable en QCM)',
    formesPossibles(A2, F1, voisins).includes('qcm'),
    true,
  );
  const consecutifs = ordre.filter((e, i) => i > 0 && e.forme === ordre[i - 1].forme && formesPossibles(
    voisins.find((b) => b.id === e.blocIds[0]) ?? A1, F1, voisins).length > 1).length;
  verifier('deux exercices consécutifs n\'ont pas la même forme (sauf forme unique)', consecutifs, 0);
  // Matière différente : avec trois autres arrêts dans la même matière, les
  // distracteurs ne viennent jamais de l'autre.
  const F3 = { ...fiche('f3', [arret('f3.a1', 'Jand’heur', '13 février 1930', 'Présomption de responsabilité du gardien.')]), matiere: 'Droit civil' };
  let intrus = false;
  for (let s = 0; s < 100; s++) {
    for (const e of composerSession([F1, F3], { type: 'tout-ordre' }, ['f1.a1'], graine(s))) {
      if ((e.choix ?? []).some((c) => c.html.includes('gardien') || c.html.includes('Jand'))) intrus = true;
    }
  }
  verifier('distracteurs pris dans la même matière quand elle suffit', intrus, false);
  let vraisFaux = new Set<string>();
  for (let s = 0; s < 200; s++) {
    const e = exercicePourBloc(A1, F1, voisins, undefined, graine(s));
    if (e.forme === 'vrai-faux') vraisFaux.add(e.bonnes![0]);
  }
  verifier('vrai-faux : les deux réponses sortent', [...vraisFaux].sort(), ['faux', 'vrai']);
  const a = composerSession([F1, F2], { type: 'tout-hasard' }, undefined, graine(9));
  const b = composerSession([F1, F2], { type: 'tout-hasard' }, undefined, graine(9));
  verifier('reproductible avec la même graine', JSON.stringify(a) === JSON.stringify(b), true);
}

console.log(echecs ? `\n\x1b[31m${echecs} échec(s).\x1b[0m\n` : '\n\x1b[32mTous les essais passent.\x1b[0m\n');
process.exit(echecs ? 1 : 0);
