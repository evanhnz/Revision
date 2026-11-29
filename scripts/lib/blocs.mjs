/**
 * Blocs du cours et vivier de questions (format de fiche, version 2).
 *
 * Le cours complet est du Markdown entrecoupé de blocs :
 *
 *   :::arret
 *   nom: "Morsang-sur-Orge"
 *   juridiction: "CE, Ass."
 *   date: "27 octobre 1995"
 *   portee: "…"
 *   :::
 *
 * Les blocs « essentiels » sont ce qui est à savoir par cœur : la vue
 * Essentiel n'affiche qu'eux, le mode Me tester masque leurs réponses, et
 * chacun est une connaissance que la répétition espacée fait revenir. Leurs
 * champs servent à fabriquer des questions : ils sont donc validés strictement.
 *
 * Partagé par le build (Node) et l'éditeur (navigateur) : aucune dépendance
 * Node. Voir NOTICE-FORMAT.md pour le format tel qu'il est présenté à
 * l'utilisateur.
 */
import YAML from 'yaml';
import { quizSchema } from './schema.mjs';

/** Normalisation des noms de blocs : casse, accents, espaces. */
export function cleNom(texte) {
  return String(texte)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Définition des types de blocs.
 *  - nom : champ qui identifie le bloc (et que vise « sur: » dans les questions) ;
 *  - requis / facultatifs : champs de l'en-tête du bloc ;
 *  - liste : forme attendue des lignes « - … » (null : aucune liste admise).
 */
export const TYPES_BLOCS = {
  arret: {
    libelle: 'Arrêt',
    essentiel: true,
    nom: 'nom',
    requis: ['nom', 'juridiction', 'date', 'portee'],
    facultatifs: ['numero', 'formule', 'apport', 'piege', 'renvoi'],
    liste: null,
  },
  definition: {
    libelle: 'Définition',
    essentiel: true,
    nom: 'terme',
    requis: ['terme', 'texte'],
    facultatifs: [],
    liste: null,
  },
  texte: {
    libelle: 'Texte',
    essentiel: true,
    nom: 'ref',
    requis: ['ref', 'citation'],
    facultatifs: [],
    liste: null,
  },
  etapes: {
    libelle: 'Étapes',
    essentiel: true,
    nom: 'titre',
    requis: ['titre'],
    facultatifs: [],
    liste: 'textes',
  },
  comparer: {
    libelle: 'Comparaison',
    essentiel: true,
    nom: 'titre',
    requis: ['titre', 'colonnes'],
    facultatifs: [],
    liste: 'criteres',
  },
  retenir: {
    libelle: 'À retenir',
    essentiel: true,
    nom: 'titre',
    requis: ['titre'],
    facultatifs: [],
    liste: 'textes',
  },
  fiabilite: {
    libelle: 'Fiabilité',
    essentiel: false,
    nom: null,
    requis: [],
    facultatifs: [],
    liste: null,
    libre: true,
  },
};

const OUVERTURE = /^:::\s*([A-Za-zÀ-ÿ_-]+)\s*$/;
const FERMETURE = /^:::\s*$/;
const CLOTURE_CODE = /^\s*(```|~~~)/;

const enTexte = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** Sépare l'en-tête « champ: valeur » de la liste « - … » d'un bloc. */
function decouperCorps(lignes) {
  const debutListe = lignes.findIndex((l) => /^-(\s|$)/.test(l));
  if (debutListe === -1) return { tete: lignes.join('\n'), liste: '' };
  return { tete: lignes.slice(0, debutListe).join('\n'), liste: lignes.slice(debutListe).join('\n') };
}

function lireYaml(texte, contexte, erreurs) {
  if (!texte.trim()) return null;
  try {
    return YAML.parse(texte);
  } catch (e) {
    erreurs.push(`${contexte} : syntaxe illisible — ${String(e.message).split('\n')[0]}`);
    return undefined;
  }
}

/** Valide un bloc et retourne ses champs normalisés, ou null. */
function validerBloc(type, lignes, ligneDebut, erreurs, avertissements) {
  const def = TYPES_BLOCS[type];
  const ou = `Cours, bloc « ${type} » (ligne ${ligneDebut})`;

  if (def.libre) return { champs: { texte: lignes.join('\n').trim() }, liste: [] };

  const { tete, liste } = decouperCorps(lignes);
  const entete = lireYaml(tete, ou, erreurs);
  if (entete === undefined) return null;
  if (entete !== null && (typeof entete !== 'object' || Array.isArray(entete))) {
    erreurs.push(`${ou} : chaque ligne doit avoir la forme « champ: "valeur" ».`);
    return null;
  }
  const brut = entete ?? {};

  const champs = {};
  for (const cle of def.requis) {
    const valeur = cle === 'colonnes' ? brut[cle] : enTexte(brut[cle]);
    if (valeur === undefined || valeur === '' || (Array.isArray(valeur) && !valeur.length)) {
      erreurs.push(`${ou} : champ « ${cle} » obligatoire.`);
      return null;
    }
    champs[cle] = valeur;
  }
  for (const cle of def.facultatifs) {
    const valeur = enTexte(brut[cle]);
    if (valeur) champs[cle] = valeur;
  }
  const inconnus = Object.keys(brut).filter((c) => !def.requis.includes(c) && !def.facultatifs.includes(c));
  if (inconnus.length) avertissements.push(`${ou} : champ(s) ignoré(s) : ${inconnus.join(', ')}.`);

  let elements = [];
  if (def.liste === null) {
    if (liste.trim()) {
      erreurs.push(`${ou} : ce type de bloc n'accepte pas de liste « - ».`);
      return null;
    }
  } else {
    const parse = lireYaml(liste, ou, erreurs);
    if (parse === undefined) return null;
    elements = Array.isArray(parse) ? parse : [];
  }

  if (def.liste === 'textes') {
    elements = elements.map(enTexte).filter(Boolean);
    const min = type === 'etapes' ? 2 : 1;
    if (elements.length < min) {
      erreurs.push(`${ou} : au moins ${min} ligne(s) « - "…" » attendue(s).`);
      return null;
    }
    if (type === 'retenir' && elements.length > 6) {
      avertissements.push(`${ou} : ${elements.length} points ; visez 6 au plus.`);
    }
  }

  if (def.liste === 'criteres') {
    if (!Array.isArray(champs.colonnes)) {
      erreurs.push(`${ou} : « colonnes » doit être une liste, par exemple ["Active", "Passive"].`);
      return null;
    }
    champs.colonnes = champs.colonnes.map(enTexte);
    const n = champs.colonnes.length;
    if (n < 2 || n > 3) {
      erreurs.push(`${ou} : 2 ou 3 colonnes attendues (${n} trouvée(s)).`);
      return null;
    }
    const criteres = [];
    for (const [i, el] of elements.entries()) {
      const critere = enTexte(el?.critere);
      const valeurs = Array.isArray(el?.valeurs) ? el.valeurs.map(enTexte) : null;
      if (!critere || !valeurs) {
        erreurs.push(`${ou}, ligne de comparaison ${i + 1} : « critere » et « valeurs » sont obligatoires.`);
        return null;
      }
      if (valeurs.length !== n) {
        erreurs.push(`${ou}, critère « ${critere} » : ${valeurs.length} valeur(s) pour ${n} colonne(s).`);
        return null;
      }
      criteres.push({ critere, valeurs });
    }
    if (!criteres.length) {
      erreurs.push(`${ou} : au moins un critère « - critere: … » attendu.`);
      return null;
    }
    elements = criteres;
  }

  return { champs, liste: elements };
}

/**
 * Découpe le cours en segments : Markdown libre et blocs.
 *
 * Retour : { segments, blocs, erreurs, avertissements }
 *   segments : [{ type: 'md', md } | { type: 'bloc', bloc }]
 *   bloc     : { type, nom, champs, liste, essentiel, ligne }
 */
export function analyserCours(markdown) {
  const erreurs = [];
  const avertissements = [];
  const segments = [];
  const blocs = [];
  const lignes = (markdown ?? '').split('\n');

  let tampon = [];
  let bloc = null; // { type, debut, lignes }
  let dansCode = false;

  const viderTampon = () => {
    const md = tampon.join('\n').trim();
    if (md) segments.push({ type: 'md', md });
    tampon = [];
  };

  for (const [i, ligne] of lignes.entries()) {
    const numero = i + 1;
    if (bloc) {
      if (FERMETURE.test(ligne)) {
        const resultat = validerBloc(bloc.type, bloc.lignes, bloc.debut, erreurs, avertissements);
        if (resultat) {
          const def = TYPES_BLOCS[bloc.type];
          const b = {
            type: bloc.type,
            nom: def.nom ? resultat.champs[def.nom] : null,
            champs: resultat.champs,
            liste: resultat.liste,
            essentiel: def.essentiel,
            ligne: bloc.debut,
          };
          blocs.push(b);
          segments.push({ type: 'bloc', bloc: b });
        }
        bloc = null;
      } else {
        bloc.lignes.push(ligne);
      }
      continue;
    }
    if (CLOTURE_CODE.test(ligne)) dansCode = !dansCode;
    const ouverture = !dansCode && OUVERTURE.exec(ligne);
    if (ouverture) {
      const type = cleNom(ouverture[1]).replace(/[^a-z]/g, '');
      if (!TYPES_BLOCS[type]) {
        erreurs.push(
          `Cours, ligne ${numero} : type de bloc « ${ouverture[1]} » inconnu ` +
            `(attendu : ${Object.keys(TYPES_BLOCS).join(', ')}).`,
        );
      }
      viderTampon();
      bloc = { type: TYPES_BLOCS[type] ? type : 'fiabilite', debut: numero, lignes: [] };
      continue;
    }
    if (!dansCode && /^##\s/.test(ligne)) {
      erreurs.push(`Cours, ligne ${numero} : « ## » est réservé aux sections ; utilisez « ### » ou « #### ».`);
    }
    tampon.push(ligne);
  }
  if (bloc) erreurs.push(`Cours, bloc « ${bloc.type} » ouvert ligne ${bloc.debut} et jamais fermé par « ::: ».`);
  viderTampon();

  // Unicité des noms : c'est par eux que les questions visent un bloc, et que
  // la progression d'un bloc survit à une modification de la fiche.
  const vus = new Map();
  for (const b of blocs) {
    if (!b.nom) continue;
    const cle = `${b.type}|${cleNom(b.nom)}`;
    if (vus.has(cle)) erreurs.push(`Cours : deux blocs « ${b.type} » portent le nom « ${b.nom} ».`);
    vus.set(cle, b);
  }

  return { segments, blocs, erreurs, avertissements };
}

/**
 * Valide le vivier de questions et le rattache aux blocs.
 *
 * Retour : { questions, erreurs, avertissements }
 *   question : { sur: string[] (noms canoniques), q, r? , options?, bonnes?, explication? }
 */
export function analyserQuestions(liste, blocs) {
  const erreurs = [];
  const avertissements = [];
  const questions = [];

  const parNom = new Map();
  for (const b of blocs) {
    if (!b.essentiel || !b.nom) continue;
    const cle = cleNom(b.nom);
    parNom.set(cle, [...(parNom.get(cle) ?? []), b]);
  }

  for (const [i, item] of liste.entries()) {
    const ou = `Questions, n° ${i + 1}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      erreurs.push(`${ou} : chaque question est un groupe de champs (sur, q, r…).`);
      continue;
    }
    const q = enTexte(item.q ?? item.question);
    if (!q) {
      erreurs.push(`${ou} : champ « q » (la question) obligatoire.`);
      continue;
    }
    const cibles = Array.isArray(item.sur) ? item.sur.map(enTexte) : [enTexte(item.sur)];
    if (!cibles.filter(Boolean).length) {
      erreurs.push(`${ou} « ${q.slice(0, 60)} » : champ « sur » obligatoire (nom du bloc visé).`);
      continue;
    }
    const sur = [];
    let valide = true;
    for (const cible of cibles) {
      const trouves = parNom.get(cleNom(cible));
      if (!trouves) {
        erreurs.push(`${ou} « ${q.slice(0, 60)} » : aucun bloc essentiel nommé « ${cible} » dans le cours.`);
        valide = false;
      } else if (trouves.length > 1) {
        erreurs.push(`${ou} : le nom « ${cible} » désigne plusieurs blocs ; renommez-en un.`);
        valide = false;
      } else sur.push(trouves[0].nom);
    }
    if (!valide) continue;

    if (item.options !== undefined) {
      const r = quizSchema.safeParse({
        question: q,
        options: item.options,
        reponse: item.reponse,
        reponses: item.reponses,
        explication: item.explication,
      });
      if (!r.success) {
        erreurs.push(`${ou} : ${r.error.issues.map((x) => x.message).join(' ; ')}`);
        continue;
      }
      questions.push({ sur, q, options: r.data.options, bonnes: r.data.bonnes, explication: r.data.explication });
    } else {
      const reponse = enTexte(item.r ?? item.reponse);
      if (!reponse) {
        erreurs.push(`${ou} « ${q.slice(0, 60)} » : réponse « r » obligatoire (ou « options » pour un QCM).`);
        continue;
      }
      questions.push({ sur, q, r: reponse });
    }
  }

  // Doublons : deux questions identiques auraient le même identifiant.
  const vues = new Set();
  for (const x of questions) {
    const cle = cleNom(x.q);
    if (vues.has(cle)) erreurs.push(`Questions : question en double « ${x.q.slice(0, 70)} ».`);
    vues.add(cle);
  }

  // Exhaustivité : chaque bloc essentiel doit être interrogé au moins une fois.
  const couverts = new Set(questions.flatMap((x) => x.sur.map(cleNom)));
  const orphelins = blocs.filter((b) => b.essentiel && b.nom && !couverts.has(cleNom(b.nom)));
  if (orphelins.length) {
    erreurs.push(
      `Questions : aucune question pour ${orphelins.length > 1 ? 'les blocs' : 'le bloc'} ` +
        orphelins.map((b) => `« ${b.nom} »`).join(', ') +
        '. Chaque bloc essentiel doit avoir au moins une question.',
    );
  }
  const parBloc = new Map();
  for (const x of questions) for (const n of x.sur) parBloc.set(cleNom(n), (parBloc.get(cleNom(n)) ?? 0) + 1);
  const minces = blocs.filter((b) => b.essentiel && b.nom && parBloc.get(cleNom(b.nom)) === 1);
  if (minces.length && !orphelins.length) {
    avertissements.push(
      `Questions : une seule question pour ${minces.length} bloc(s) ; deux ou trois angles sont recommandés.`,
    );
  }

  return { questions, erreurs, avertissements };
}

/**
 * Le cours en Markdown suivi, blocs compris, rédigés en phrases : sert à la
 * fiche audio, qui ne doit pas lire « nom deux-points » à voix haute.
 */
export function coursEnProse(segments) {
  const sansRef = (t) => String(t).replace(/\[\[\??([^\]]+)\]\]/g, '$1');
  const morceaux = [];
  for (const s of segments) {
    if (s.type === 'md') {
      morceaux.push(s.md);
      continue;
    }
    const { type, champs: c, liste } = s.bloc;
    const phrases = [];
    if (type === 'arret') {
      phrases.push(`Arrêt ${c.nom}, ${c.juridiction}, ${c.date}. ${c.portee}`);
      if (c.formule) phrases.push(`Formule : ${c.formule}`);
      if (c.apport) phrases.push(`Apport : ${c.apport}`);
    } else if (type === 'definition') {
      phrases.push(`${c.terme} : ${c.texte}`);
    } else if (type === 'texte') {
      phrases.push(`${c.ref} : ${c.citation}`);
    } else if (type === 'etapes' || type === 'retenir') {
      phrases.push(`${c.titre}.`, ...liste.map((el, i) => (type === 'etapes' ? `${i + 1}. ${el}` : `- ${el}`)));
    } else if (type === 'comparer') {
      phrases.push(`${c.titre}.`);
      for (const ligne of liste) {
        phrases.push(`${ligne.critere} : ${ligne.valeurs.map((v, i) => `${c.colonnes[i]}, ${v}`).join(' ; ')}.`);
      }
    }
    if (phrases.length) morceaux.push(phrases.map(sansRef).join('\n\n'));
  }
  return morceaux.join('\n\n');
}
