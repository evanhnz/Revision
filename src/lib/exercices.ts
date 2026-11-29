/**
 * Moteur d'exercices variés.
 *
 * Chaque bloc essentiel est une connaissance ; à chaque passage, on pose une
 * question différente, fabriquée à partir des champs du bloc (niveau 1) ou
 * tirée du vivier écrit dans la fiche (niveau 2 : flashcards et quiz du
 * manifeste, rattachés à leurs blocs par « blocs »).
 *
 * Le module est pur : ni DOM, ni base, ni hasard caché. Les essais
 * (scripts/essais-exercices.mts) l'exécutent sous Node avec un aléatoire
 * déterministe, d'où le petit nettoyeur de balises maison plutôt que
 * DOMParser, absent de Node.
 *
 * Confiance : le HTML des champs vient du build (même confiance que le reste
 * du contenu déchiffré) et peut être réinséré tel quel. Tout texte que l'on
 * découpe ici (trous) ou qui vient du vivier (écrit en texte brut) est
 * échappé avant d'être assemblé en HTML.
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

/* ══════════════════════════════════════════════════════════════════════════
   Utilitaires de texte
   ══════════════════════════════════════════════════════════════════════════ */

const ENTITES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  rsquo: '’',
  lsquo: '‘',
  hellip: '…',
};

/**
 * Texte brut d'un fragment HTML inline (balises retirées, entités décodées,
 * espaces resserrés). Suffit pour le HTML du build : pas de script, pas de
 * commentaire, seulement des balises de mise en forme et des renvois.
 */
export function texteBrut(html: string | string[] | undefined | null): string {
  const source = Array.isArray(html) ? html.join(', ') : (html ?? '');
  return source
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code: string) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : tout;
      }
      return ENTITES[code.toLowerCase()] ?? tout;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Échappe un texte pour l'insérer dans du HTML. */
export function echapperHtml(texte: string): string {
  return texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Clé de comparaison : deux portées « identiques » au mot près ne font pas deux choix. */
const cleTexte = (html: string | string[] | undefined) =>
  texteBrut(html)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const MOIS: Record<string, number> = {
  janvier: 1,
  fevrier: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
};

/**
 * Date d'un arrêt, rendue comparable (AAAAMMJJ). La notice demande la date en
 * toutes lettres (« 27 octobre 1995 », « 1er juillet 1990 ») ou l'année
 * seule ; une année seule vaut AAAA0000 et sa précision est signalée, pour ne
 * pas ordonner deux arrêts de la même année dont on ignore le mois.
 */
export function lireDate(html: string | string[] | undefined): { cle: number; anneeSeule: boolean } | null {
  const t = cleTexte(html);
  const complete = t.match(/(\d{1,2})(?:er)? ([a-z]+) (\d{4})/);
  if (complete && MOIS[complete[2]]) {
    return { cle: Number(complete[3]) * 10000 + MOIS[complete[2]] * 100 + Number(complete[1]), anneeSeule: false };
  }
  const moisAnnee = t.match(/([a-z]+) (\d{4})/);
  if (moisAnnee && MOIS[moisAnnee[1]]) {
    return { cle: Number(moisAnnee[2]) * 10000 + MOIS[moisAnnee[1]] * 100, anneeSeule: false };
  }
  const annee = t.match(/\b(\d{4})\b/);
  if (annee) return { cle: Number(annee[1]) * 10000, anneeSeule: true };
  return null;
}

/** Deux dates sont-elles ordonnables sans ambiguïté ? */
function ordonnables(a: { cle: number; anneeSeule: boolean }, b: { cle: number; anneeSeule: boolean }) {
  if (a.cle === b.cle) return false;
  if ((a.anneeSeule || b.anneeSeule) && Math.floor(a.cle / 10000) === Math.floor(b.cle / 10000)) return false;
  return true;
}

/* ══════════════════════════════════════════════════════════════════════════
   Hasard injectable
   ══════════════════════════════════════════════════════════════════════════ */

type Alea = () => number;

function melanger<T>(tableau: readonly T[], alea: Alea): T[] {
  const copie = [...tableau];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

const tirer = <T>(tableau: readonly T[], alea: Alea): T => tableau[Math.floor(alea() * tableau.length)];

/** Mélange un ordre en s'assurant qu'il n'est pas déjà le bon (sinon l'exercice est donné). */
function melangerSansDonner<T>(tableau: readonly T[], alea: Alea): T[] {
  if (tableau.length < 2) return [...tableau];
  for (let essai = 0; essai < 8; essai++) {
    const m = melanger(tableau, alea);
    if (m.some((x, i) => x !== tableau[i])) return m;
  }
  // Repli déterministe : une rotation d'un cran n'est jamais l'ordre initial.
  return [...tableau.slice(1), tableau[0]];
}

/* ══════════════════════════════════════════════════════════════════════════
   Accès aux champs
   ══════════════════════════════════════════════════════════════════════════ */

const champ = (bloc: Bloc, cle: string): string => {
  const v = bloc.champs[cle];
  return Array.isArray(v) ? v.join(', ') : (v ?? '');
};

const lignes = (bloc: Bloc): string[] => bloc.liste.filter((l): l is string => typeof l === 'string');

const criteres = (bloc: Bloc) =>
  bloc.liste.filter((l): l is { critere: string; valeurs: string[] } => typeof l !== 'string');

const colonnes = (bloc: Bloc): string[] => {
  const c = bloc.champs.colonnes;
  return Array.isArray(c) ? c : c ? [c] : [];
};

/** Le nom affiché d'un bloc, en HTML (le champ qui l'identifie, rendu par le build). */
function nomHtml(bloc: Bloc): string {
  const cle = { arret: 'nom', definition: 'terme', texte: 'ref', etapes: 'titre', comparer: 'titre', retenir: 'titre' }[
    bloc.type as Exclude<Bloc['type'], 'fiabilite'>
  ];
  return (cle && champ(bloc, cle)) || echapperHtml(bloc.nom ?? '');
}

/** « Benjamin (CE, 19 mai 1933) » : de quoi situer un arrêt sans trahir sa portée. */
function arretSitue(bloc: Bloc, avecDate = true): string {
  const meta = [champ(bloc, 'juridiction'), avecDate ? champ(bloc, 'date') : ''].filter(Boolean).join(', ');
  return `<b>${nomHtml(bloc)}</b>${meta ? ` (${meta})` : ''}`;
}

const VRAI_FAUX = [
  { id: 'vrai', html: 'Vrai' },
  { id: 'faux', html: 'Faux' },
];

const listeHtml = (elements: string[], ordonnee = false) =>
  `<${ordonnee ? 'ol' : 'ul'}>${elements.map((e) => `<li>${e}</li>`).join('')}</${ordonnee ? 'ol' : 'ul'}>`;

/** Voisins utilisables comme distracteurs : même type, autre bloc, contenu différent. */
function voisinsDistincts(bloc: Bloc, voisins: Bloc[], cle: string): Bloc[] {
  const vus = new Set([cleTexte(champ(bloc, cle))]);
  const sortie: Bloc[] = [];
  for (const v of voisins) {
    if (v.id === bloc.id || v.type !== bloc.type) continue;
    const k = cleTexte(champ(v, cle));
    if (!k || vus.has(k)) continue;
    vus.add(k);
    sortie.push(v);
  }
  return sortie;
}

/* ══════════════════════════════════════════════════════════════════════════
   Textes à trous
   ══════════════════════════════════════════════════════════════════════════ */

/** Mots trop vides pour faire un trou intéressant. */
const MOTS_VIDES = new Set(
  (
    'avoir autre autres avant après apres ainsi aussi celle celles celui ceux cette comme contre dans depuis ' +
    'doivent doit donc elles entre être etre leurs lorsque lorsqu même meme notamment parce peuvent peut ' +
    'plusieurs pour pourquoi quand quelle quelles quelque selon toute toutes tous était etait sont leur ' +
    'sous sans vers chez dont alors encore'
  ).split(' '),
);

/**
 * Remplace un à trois mots porteurs par un trou. Retourne null si le texte
 * n'a aucun mot qui mérite d'être trouvé (trop court, que des mots vides).
 */
export function trouer(texte: string, alea: Alea): { enonce: string; reponse: string; manquants: string[] } | null {
  const morceaux = texte.split(/([\p{L}\p{N}][\p{L}\p{N}'’-]*)/u);
  // Indices impairs : les mots ; pairs : ce qui les sépare.
  const candidats: number[] = [];
  for (let i = 1; i < morceaux.length; i += 2) {
    const mot = morceaux[i];
    const nu = mot.replace(/^[a-z]['’]/i, '');
    if (nu.length >= 5 && !MOTS_VIDES.has(nu.toLowerCase())) candidats.push(i);
  }
  if (!candidats.length) return null;
  const nbMots = Math.ceil(morceaux.length / 2);
  const nbTrous = Math.min(candidats.length, nbMots >= 25 ? 3 : nbMots >= 10 ? 2 : 1);
  const choisis = new Set(melanger(candidats, alea).slice(0, nbTrous));
  const enonce: string[] = [];
  const reponse: string[] = [];
  const manquants: string[] = [];
  morceaux.forEach((m, i) => {
    if (choisis.has(i)) {
      manquants.push(m);
      enonce.push('<span class="exo-trou">_____<span class="sr-only"> (mot manquant)</span></span>');
      reponse.push(`<mark>${echapperHtml(m)}</mark>`);
    } else {
      enonce.push(echapperHtml(m));
      reponse.push(echapperHtml(m));
    }
  });
  return { enonce: enonce.join(''), reponse: reponse.join(''), manquants };
}

/* ══════════════════════════════════════════════════════════════════════════
   Fabrication des exercices, forme par forme
   ══════════════════════════════════════════════════════════════════════════ */

/** Un exercice sans son identité ; `_source` nomme la question du vivier tirée. */
type Brouillon = Omit<Exercice, 'id' | 'forme' | 'blocIds' | 'ficheId'> & { _source?: string };
type Fabrique = (alea: Alea) => Brouillon;

/** Un QCM à une bonne réponse : choix mélangés, identifiants neutres. */
function qcmSimple(bonne: string, distracteurs: string[], alea: Alea) {
  const tous = melanger([bonne, ...distracteurs], alea).map((html, i) => ({ id: `c${i}`, html }));
  return { choix: tous, bonnes: [tous.find((c) => c.html === bonne)!.id] };
}

/** Association : des « gauches » (noms) à relier à des « droites » (contenus). */
function association(paires: { gauche: string; droite: string }[], alea: Alea) {
  const gauches = paires.map((p, i) => ({ id: `g${i}`, html: p.gauche }));
  const droites = melangerSansDonner(
    paires.map((p, i) => ({ id: `d${i}`, html: p.droite })),
    alea,
  );
  return {
    choix: [...gauches, ...droites],
    attendu: paires.map((_, i) => `g${i}=d${i}`),
  };
}

function fabriquesArret(bloc: Bloc, voisins: Bloc[]): Partial<Record<FormeExercice, Fabrique>> {
  const portee = champ(bloc, 'portee');
  const formule = champ(bloc, 'formule');
  const situe = arretSitue(bloc);
  const reponseComplete = [`<p>${portee}</p>`, formule ? `<p><i>Formule :</i> ${formule}</p>` : ''].join('');
  const autres = voisinsDistincts(bloc, voisins, 'portee');
  const f: Partial<Record<FormeExercice, Fabrique>> = {
    rappel: () => ({
      enonceHtml: `<p>Quelle est la portée de l'arrêt ${situe} ?</p>`,
      reponseHtml: reponseComplete,
      autoCorrige: false,
    }),
    inverse: () => ({
      enonceHtml: `<p>Quel arrêt a posé cette règle ?</p><blockquote>${portee}</blockquote>`,
      reponseHtml: `<p>${situe}</p>`,
      autoCorrige: false,
    }),
  };
  if (autres.length >= 2) {
    f.qcm = (alea) => ({
      enonceHtml: `<p>Quelle est la portée de l'arrêt ${situe} ?</p>`,
      ...qcmSimple(
        portee,
        melanger(autres, alea)
          .slice(0, 3)
          .map((v) => champ(v, 'portee')),
        alea,
      ),
      reponseHtml: reponseComplete,
      autoCorrige: true,
    });
  }
  if (autres.length >= 1) {
    f['vrai-faux'] = (alea) => {
      const vrai = alea() < 0.5;
      const leurre = tirer(autres, alea);
      return {
        enonceHtml:
          `<p>Vrai ou faux : dans l'arrêt ${situe}, le juge a posé la règle suivante.</p>` +
          `<blockquote>${vrai ? portee : champ(leurre, 'portee')}</blockquote>`,
        choix: VRAI_FAUX,
        bonnes: [vrai ? 'vrai' : 'faux'],
        reponseHtml: vrai
          ? `<p>Vrai.</p>${reponseComplete}`
          : `<p>Faux : cette règle est celle de l'arrêt ${arretSitue(leurre)}. L'arrêt ${nomHtml(bloc)} pose :</p>${reponseComplete}`,
        autoCorrige: true,
      };
    };
  }
  if (formule && trouer(texteBrut(formule), () => 0)) {
    f.trous = (alea) => {
      const t = trouer(texteBrut(formule), alea)!;
      return {
        enonceHtml: `<p>Complète la formule de l'arrêt ${situe} :</p><blockquote>${t.enonce}</blockquote>`,
        reponseHtml: `<blockquote>${t.reponse}</blockquote>`,
        autoCorrige: false,
      };
    };
  }
  const date = lireDate(champ(bloc, 'date'));
  if (date) {
    const dates = new Map<string, { cle: number; anneeSeule: boolean }>();
    for (const v of voisins) {
      if (v.id === bloc.id || v.type !== 'arret') continue;
      const d = lireDate(champ(v, 'date'));
      if (d) dates.set(v.id, d);
    }
    const datables = voisins.filter((v) => dates.has(v.id));
    if (datables.length >= 2) {
      f.chronologie = (alea) => {
        // Le bloc évalué, puis des voisins ordonnables avec lui et entre eux.
        const retenus: { bloc: Bloc; date: { cle: number; anneeSeule: boolean } }[] = [{ bloc, date }];
        for (const v of melanger(datables, alea)) {
          if (retenus.length >= 4) break;
          const d = dates.get(v.id)!;
          if (retenus.every((r) => ordonnables(r.date, d))) retenus.push({ bloc: v, date: d });
        }
        const ordre = [...retenus].sort((a, b) => a.date.cle - b.date.cle);
        const choix = melangerSansDonner(ordre, alea).map((r) => ({ id: r.bloc.id, html: arretSitue(r.bloc, false) }));
        return {
          enonceHtml: '<p>Remets ces arrêts dans l\'ordre chronologique, du plus ancien au plus récent.</p>',
          choix,
          attendu: ordre.map((r) => r.bloc.id),
          reponseHtml: listeHtml(
            ordre.map((r) => `${arretSitue(r.bloc)}`),
            true,
          ),
          autoCorrige: true,
        };
      };
      // Possible seulement si au moins deux voisins sont ordonnables avec le bloc et entre eux.
      const essai = f.chronologie(() => 0);
      if ((essai.attendu?.length ?? 0) < 3) delete f.chronologie;
    }
  }
  if (autres.length >= 2) {
    f.association = (alea) => {
      const retenus = [bloc, ...melanger(autres, alea).slice(0, 3)];
      return {
        enonceHtml: '<p>Associe chaque règle à l\'arrêt qui l\'a posée.</p>',
        ...association(
          retenus.map((b) => ({ gauche: arretSitue(b, false), droite: champ(b, 'portee') })),
          alea,
        ),
        reponseHtml: listeHtml(retenus.map((b) => `${arretSitue(b)} : ${champ(b, 'portee')}`)),
        autoCorrige: true,
      };
    };
  }
  return f;
}

function fabriquesDefinition(bloc: Bloc, voisins: Bloc[]): Partial<Record<FormeExercice, Fabrique>> {
  const terme = nomHtml(bloc);
  const definition = champ(bloc, 'texte');
  const autres = voisinsDistincts(bloc, voisins, 'texte');
  const f: Partial<Record<FormeExercice, Fabrique>> = {
    rappel: () => ({
      enonceHtml: `<p>Définis : <b>${terme}</b>.</p>`,
      reponseHtml: `<p>${definition}</p>`,
      autoCorrige: false,
    }),
    inverse: () => ({
      enonceHtml: `<p>Quel terme correspond à cette définition ?</p><blockquote>${definition}</blockquote>`,
      reponseHtml: `<p><b>${terme}</b></p>`,
      autoCorrige: false,
    }),
  };
  if (autres.length >= 2) {
    f.qcm = (alea) => ({
      enonceHtml: `<p>Quelle est la définition de <b>${terme}</b> ?</p>`,
      ...qcmSimple(
        definition,
        melanger(autres, alea)
          .slice(0, 3)
          .map((v) => champ(v, 'texte')),
        alea,
      ),
      reponseHtml: `<p>${definition}</p>`,
      autoCorrige: true,
    });
    f.association = (alea) => {
      const retenus = [bloc, ...melanger(autres, alea).slice(0, 3)];
      return {
        enonceHtml: '<p>Associe chaque définition à son terme.</p>',
        ...association(
          retenus.map((b) => ({ gauche: `<b>${nomHtml(b)}</b>`, droite: champ(b, 'texte') })),
          alea,
        ),
        reponseHtml: listeHtml(retenus.map((b) => `<b>${nomHtml(b)}</b> : ${champ(b, 'texte')}`)),
        autoCorrige: true,
      };
    };
  }
  if (trouer(texteBrut(definition), () => 0)) {
    f.trous = (alea) => {
      const t = trouer(texteBrut(definition), alea)!;
      return {
        enonceHtml: `<p>Complète la définition de <b>${terme}</b> :</p><blockquote>${t.enonce}</blockquote>`,
        reponseHtml: `<blockquote>${t.reponse}</blockquote>`,
        autoCorrige: false,
      };
    };
  }
  return f;
}

function fabriquesTexte(bloc: Bloc): Partial<Record<FormeExercice, Fabrique>> {
  const ref = nomHtml(bloc);
  const citation = champ(bloc, 'citation');
  const f: Partial<Record<FormeExercice, Fabrique>> = {
    rappel: () => ({
      enonceHtml: `<p>Que dit ce texte : <b>${ref}</b> ?</p>`,
      reponseHtml: `<blockquote>${citation}</blockquote>`,
      autoCorrige: false,
    }),
    inverse: () => ({
      enonceHtml: `<p>De quel texte est tirée cette citation ?</p><blockquote>${citation}</blockquote>`,
      reponseHtml: `<p><b>${ref}</b></p>`,
      autoCorrige: false,
    }),
  };
  if (trouer(texteBrut(citation), () => 0)) {
    f.trous = (alea) => {
      const t = trouer(texteBrut(citation), alea)!;
      return {
        enonceHtml: `<p>Complète ce texte : <b>${ref}</b></p><blockquote>${t.enonce}</blockquote>`,
        reponseHtml: `<blockquote>${t.reponse}</blockquote>`,
        autoCorrige: false,
      };
    };
  }
  return f;
}

/** Étapes et « à retenir » : une liste de lignes. */
function fabriquesListe(bloc: Bloc): Partial<Record<FormeExercice, Fabrique>> {
  const titre = nomHtml(bloc);
  const items = lignes(bloc);
  const ordonnee = bloc.type === 'etapes';
  const reponse = listeHtml(items, ordonnee);
  const f: Partial<Record<FormeExercice, Fabrique>> = {
    rappel: () => ({
      enonceHtml: ordonnee
        ? `<p>Déroule les ${items.length} étapes : <b>${titre}</b>.</p>`
        : `<p>Restitue les ${items.length} points à retenir : <b>${titre}</b>.</p>`,
      reponseHtml: reponse,
      autoCorrige: false,
    }),
  };
  if (items.length >= 2) {
    // L'élément manquant : la liste entière sauf une ligne, à retrouver.
    f.trous = (alea) => {
      const manque = Math.floor(alea() * items.length);
      const affiche = items.map((l, i) =>
        i === manque ? '<span class="exo-trou">_____<span class="sr-only"> (élément manquant)</span></span>' : l,
      );
      return {
        enonceHtml: `<p>${ordonnee ? 'Quelle étape manque' : 'Quel élément manque'} : <b>${titre}</b> ?</p>${listeHtml(affiche, ordonnee)}`,
        reponseHtml: `<p>${items[manque]}</p>`,
        autoCorrige: false,
      };
    };
  }
  // Remettre dans l'ordre : à deux étapes, ce serait pile ou face.
  if (ordonnee && items.length >= 3) {
    f.chronologie = (alea) => {
      const ordre = items.map((html, i) => ({ id: `e${i}`, html }));
      return {
        enonceHtml: `<p>Remets dans l'ordre les étapes : <b>${titre}</b>.</p>`,
        choix: melangerSansDonner(ordre, alea),
        attendu: ordre.map((e) => e.id),
        reponseHtml: reponse,
        autoCorrige: true,
      };
    };
  }
  return f;
}

function fabriquesComparer(bloc: Bloc): Partial<Record<FormeExercice, Fabrique>> {
  const titre = nomHtml(bloc);
  const cols = colonnes(bloc);
  const rangees = criteres(bloc);
  const tableau = `<ul>${rangees
    .map((r) => `<li><b>${r.critere}</b> : ${r.valeurs.map((v, i) => `${cols[i] ?? ''} — ${v}`).join(' ; ')}</li>`)
    .join('')}</ul>`;
  const f: Partial<Record<FormeExercice, Fabrique>> = {
    rappel: () => ({
      enonceHtml: `<p>Compare, critère par critère : <b>${titre}</b> (${cols.join(', ')}).</p>`,
      reponseHtml: tableau,
      autoCorrige: false,
    }),
  };
  // Une case n'est interrogeable que si sa valeur est propre à sa colonne.
  const cases: { rangee: number; colonne: number }[] = [];
  rangees.forEach((r, ri) => {
    const cles = r.valeurs.map((v) => cleTexte(v));
    r.valeurs.forEach((_, ci) => {
      if (cols[ci] && cles[ci] && cles.filter((k) => k === cles[ci]).length === 1) cases.push({ rangee: ri, colonne: ci });
    });
  });
  if (cases.length && cols.length >= 2) {
    f.qcm = (alea) => {
      const c = tirer(cases, alea);
      const r = rangees[c.rangee];
      const choix = cols.map((html, i) => ({ id: `k${i}`, html }));
      return {
        enonceHtml:
          `<p><b>${titre}</b> — critère « ${r.critere} » : à quelle colonne correspond cette valeur ?</p>` +
          `<blockquote>${r.valeurs[c.colonne]}</blockquote>`,
        choix,
        bonnes: [`k${c.colonne}`],
        reponseHtml: `<p><b>${cols[c.colonne]}</b>.</p>${tableau}`,
        autoCorrige: true,
      };
    };
    f['vrai-faux'] = (alea) => {
      const c = tirer(cases, alea);
      const r = rangees[c.rangee];
      const vrai = alea() < 0.5;
      const autresColonnes = r.valeurs.map((_, i) => i).filter((i) => i !== c.colonne);
      const affichee = vrai ? c.colonne : tirer(autresColonnes, alea);
      return {
        enonceHtml:
          `<p>Vrai ou faux : <b>${titre}</b> — pour « ${cols[c.colonne]} », critère « ${r.critere} » :</p>` +
          `<blockquote>${r.valeurs[affichee]}</blockquote>`,
        choix: VRAI_FAUX,
        bonnes: [vrai ? 'vrai' : 'faux'],
        reponseHtml: `<p>${vrai ? 'Vrai.' : `Faux : c'est la valeur de « ${cols[affichee]} ».`}</p>${tableau}`,
        autoCorrige: true,
      };
    };
  }
  return f;
}

/** Questions du vivier rattachées au bloc : flashcards (ouvertes) et quiz (QCM). */
function fabriqueVivier(bloc: Bloc, fiche: Fiche): Fabrique | null {
  const ouvertes = (fiche.flashcards ?? []).filter((c) => c.blocs?.includes(bloc.id));
  const qcm = (fiche.quiz ?? []).filter((q) => q.blocs?.includes(bloc.id) && q.options.length >= 2 && q.bonnes.length);
  if (!ouvertes.length && !qcm.length) return null;
  return (alea) => {
    const i = Math.floor(alea() * (ouvertes.length + qcm.length));
    if (i < ouvertes.length) {
      const c = ouvertes[i];
      return {
        enonceHtml: `<p>${echapperHtml(c.question)}</p>`,
        reponseHtml: `<p>${echapperHtml(c.reponse)}</p>`,
        autoCorrige: false,
        _source: c.id,
      };
    }
    const q = qcm[i - ouvertes.length];
    const choix = melanger(
      q.options.map((o, k) => ({ id: `o${k}`, html: echapperHtml(o) })),
      alea,
    );
    const bonnes = q.bonnes.map((k) => `o${k}`);
    const libelles = q.bonnes.map((k) => echapperHtml(q.options[k] ?? '')).join(' ; ');
    return {
      enonceHtml: `<p>${echapperHtml(q.question)}</p>`,
      choix,
      bonnes,
      reponseHtml: `<p><b>${libelles}</b></p>${q.explication ? `<p>${echapperHtml(q.explication)}</p>` : ''}`,
      autoCorrige: true,
      _source: q.id,
    };
  };
}

/** Les formes réalisables pour un bloc, avec leur fabrique. */
function fabriques(bloc: Bloc, fiche: Fiche, voisins: Bloc[]): Partial<Record<FormeExercice, Fabrique>> {
  let f: Partial<Record<FormeExercice, Fabrique>>;
  switch (bloc.type) {
    case 'arret':
      f = fabriquesArret(bloc, voisins);
      break;
    case 'definition':
      f = fabriquesDefinition(bloc, voisins);
      break;
    case 'texte':
      f = fabriquesTexte(bloc);
      break;
    case 'etapes':
    case 'retenir':
      f = fabriquesListe(bloc);
      break;
    case 'comparer':
      f = fabriquesComparer(bloc);
      break;
    default:
      // Un bloc non essentiel n'est jamais interrogé ; on garde un rappel
      // générique pour que la fonction reste totale.
      f = {
        rappel: () => ({
          enonceHtml: `<p>Que retiens-tu de ce passage ?</p>`,
          reponseHtml: champ(bloc, 'texte'),
          autoCorrige: false,
        }),
      };
  }
  const vivier = fabriqueVivier(bloc, fiche);
  if (vivier) f.vivier = vivier;
  return f;
}

/** Formes réalisables pour un bloc (exporté pour les essais et pour l'affichage). */
export function formesPossibles(bloc: Bloc, fiche: Fiche, voisins: Bloc[]): FormeExercice[] {
  return Object.keys(fabriques(bloc, fiche, voisins)) as FormeExercice[];
}

/** Génère un exercice pour un bloc, en évitant si possible la dernière forme utilisée. */
export function exercicePourBloc(
  _bloc: Bloc,
  _fiche: Fiche,
  _voisins: Bloc[],
  _eviter?: FormeExercice,
  _aleatoire?: () => number,
): Exercice {
  const bloc = _bloc;
  const alea = _aleatoire ?? Math.random;
  const possibles = fabriques(bloc, _fiche, _voisins);
  let formes = Object.keys(possibles) as FormeExercice[];
  // Varier d'un passage à l'autre : la dernière forme n'est reprise que si
  // c'est la seule réalisable.
  if (_eviter && formes.length > 1) formes = formes.filter((f) => f !== _eviter);
  const forme: FormeExercice = formes.length ? tirer(formes, alea) : 'rappel';
  const fabrique = possibles[forme] ?? possibles.rappel!;
  const { _source, ...brouillon } = fabrique(alea);
  return {
    id: `${bloc.id}:${forme}${_source ? `:${_source}` : ''}`,
    forme,
    blocIds: [bloc.id],
    ficheId: _fiche.id,
    ...brouillon,
  };
}

/** Blocs essentiels d'une fiche, dans l'ordre du cours. */
export function blocsEssentiels(fiche: Fiche): Bloc[] {
  return fiche.cours.flatMap((s) => (s.type === 'bloc' && s.bloc.essentiel ? [s.bloc] : []));
}

/** Compose une session sur un ensemble de fiches et de blocs. */
export function composerSession(
  _fiches: Fiche[],
  _mode: ModeSession,
  _restreindreA?: string[],
  _aleatoire?: () => number,
): Exercice[] {
  const alea = _aleatoire ?? Math.random;
  // Les voisins (distracteurs, chronologie, association) se prennent dans
  // toutes les fiches de la session, même hors restriction : un rappel du
  // jour sur un seul arrêt doit pouvoir être un QCM.
  const tous = _fiches.flatMap((fiche) => blocsEssentiels(fiche).map((bloc) => ({ bloc, fiche })));
  const voisins = tous.map((x) => x.bloc);
  const filtre = _restreindreA ? new Set(_restreindreA) : null;
  let cibles = filtre ? tous.filter((x) => filtre.has(x.bloc.id)) : tous;

  if (_mode.type === 'hasard') {
    cibles = melanger(cibles, alea).slice(0, Math.max(0, Math.floor(_mode.nombre)));
  } else if (_mode.type === 'tout-hasard') {
    cibles = melanger(cibles, alea);
  }

  // Deux exercices consécutifs de même forme lassent : chacun évite la forme
  // du précédent quand il le peut.
  const session: Exercice[] = [];
  let precedente: FormeExercice | undefined;
  for (const { bloc, fiche } of cibles) {
    // Un distracteur d'une autre matière se repère sans rien savoir : on
    // préfère les voisins de la même matière, s'ils sont assez nombreux pour
    // un QCM (trois autres blocs du même type).
    const memeMatiere = tous.filter((x) => x.fiche.matiere === fiche.matiere).map((x) => x.bloc);
    const assez = memeMatiere.filter((b) => b.type === bloc.type && b.id !== bloc.id).length >= 3;
    const exo = exercicePourBloc(bloc, fiche, assez ? memeMatiere : voisins, precedente, alea);
    precedente = exo.forme;
    session.push(exo);
  }
  return session;
}

/**
 * Correction d'une réponse à un exercice auto-corrigé.
 *  - QCM, vrai-faux, vivier QCM : `reponse` = identifiants choisis ;
 *  - chronologie : `reponse` = identifiants dans l'ordre proposé ;
 *  - association : `reponse` = paires "gauche=droite".
 */
export function corriger(exercice: Exercice, reponse: string[]): boolean {
  if (exercice.forme === 'chronologie') {
    const attendu = exercice.attendu ?? [];
    return reponse.length === attendu.length && reponse.every((id, i) => id === attendu[i]);
  }
  if (exercice.forme === 'association') {
    const attendu = new Set(exercice.attendu ?? []);
    return reponse.length === attendu.size && reponse.every((p) => attendu.has(p));
  }
  const bonnes = new Set(exercice.bonnes ?? []);
  const choisies = new Set(reponse);
  return choisies.size === bonnes.size && [...choisies].every((id) => bonnes.has(id));
}

/** Libellé court de chaque forme, pour l'en-tête d'un exercice. */
export const LIBELLES_FORMES: Record<FormeExercice, string> = {
  rappel: 'Rappel',
  inverse: 'À l’envers',
  qcm: 'Choix multiple',
  'vrai-faux': 'Vrai ou faux',
  trous: 'À compléter',
  chronologie: 'Remettre dans l’ordre',
  association: 'Associer',
  vivier: 'Question de la fiche',
};
