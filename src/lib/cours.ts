/**
 * Affichage du cours (format v2) : Markdown libre et blocs, en deux vues.
 *
 *  • « complet »   — tout le cours, blocs compris ;
 *  • « essentiel » — les seuls blocs à savoir par cœur, sous leurs titres.
 *
 * Le mode « Me tester » masque la partie à retrouver de chaque bloc
 * essentiel (la portée d'un arrêt, le texte d'une définition…) derrière un
 * vrai bouton : la question d'abord, la réponse sur action (référentiel UX,
 * T16-05 et T16-07). Pas de flou CSS : un lecteur d'écran lirait le texte
 * « caché », et un bloc flou n'est pas une commande (T11).
 *
 * Après la réponse, la personne dit elle-même si elle l'avait sue (« Su » /
 * « Pas su ») : c'est ce jugement, bloc par bloc, que le planificateur
 * enregistre. Le choix reste modifiable jusqu'à l'enregistrement du test.
 *
 * Tout le HTML inséré vient des champs rendus par le build (même confiance
 * que le reste du contenu déchiffré) ; les libellés ajoutés ici sont du texte.
 */
import type { Bloc, SegmentCours } from './contenu';

export type VueCours = 'complet' | 'essentiel';

export interface OptionsCours {
  vue: VueCours;
  tester: boolean;
  /** Appelé à chaque réponse affichée : nombre affiché, nombre total. */
  onrevele?: (affiches: number, total: number) => void;
  /** Appelé à chaque jugement « Su » / « Pas su » : jugements, nombre de blocs à juger. */
  onjuge?: (jugements: ReadonlyMap<string, boolean>, total: number) => void;
  /** Ne montrer que ces blocs (rappel du jour) ; absent : tous. */
  filtre?: ReadonlySet<string>;
}

const LIBELLES: Record<Bloc['type'], string> = {
  arret: 'Arrêt',
  definition: 'Définition',
  texte: 'Texte',
  etapes: 'Étapes',
  comparer: 'Comparaison',
  retenir: 'À retenir',
  fiabilite: 'Fiabilité',
};

function el<K extends keyof HTMLElementTagNameMap>(
  balise: K,
  classe?: string,
  html?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/** Nom lisible d'un bloc (« Arrêt Blanco », « Définition : service public »…), en texte brut. */
export function nomBloc(bloc: Bloc): string {
  const c = bloc.champs;
  const brut = (v: string | string[] | undefined) => {
    const html = Array.isArray(v) ? v.join(', ') : (v ?? '');
    return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
  };
  const nom = bloc.nom ?? (brut(c.nom) || brut(c.terme) || brut(c.titre) || brut(c.ref));
  return nom ? `${LIBELLES[bloc.type]} · ${nom}` : LIBELLES[bloc.type];
}

const texte = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(', ') : (v ?? ''));

function etiquette(bloc: Bloc, forte = false): HTMLElement {
  return el('span', `bloc-etiquette${forte ? ' bloc-etiquette-forte' : ''}`, LIBELLES[bloc.type]);
}

/** Partie visible (la « question ») et partie à retrouver (la « réponse »). */
function construireBloc(bloc: Bloc): { racine: HTMLElement; reponse: HTMLElement | null } {
  const c = bloc.champs;
  const racine = el(bloc.type === 'texte' || bloc.type === 'arret' ? 'figure' : 'section', 'bloc');
  racine.dataset.bloc = bloc.id;
  racine.dataset.type = bloc.type;
  const entete = el('div', 'bloc-entete');
  racine.appendChild(entete);
  let reponse: HTMLElement | null = el('div');

  switch (bloc.type) {
    case 'arret': {
      entete.append(etiquette(bloc, true), el('span', 'bloc-titre', texte(c.nom)));
      const meta = [c.juridiction, c.date, c.numero].filter(Boolean).map(texte).join(', ');
      entete.appendChild(el('span', 'bloc-meta', meta));
      reponse.appendChild(el('p', 'm-0', texte(c.portee)));
      if (c.formule) {
        const f = el('p', 'bloc-encart bloc-formule m-0');
        f.innerHTML = `<span class="not-italic font-sans text-sm font-semibold text-indigo-800 dark:text-indigo-300">Formule · </span>${texte(c.formule)}`;
        reponse.appendChild(f);
      }
      if (c.apport) reponse.appendChild(el('p', 'mt-3 mb-0', `<b>Apport.</b> ${texte(c.apport)}`));
      if (c.piege) {
        reponse.appendChild(
          el('p', 'bloc-encart mb-0 text-amber-950 dark:text-amber-100 bg-amber-50 dark:bg-amber-950/50', `<b>Piège.</b> ${texte(c.piege)}`),
        );
      }
      break;
    }
    case 'definition':
      entete.append(etiquette(bloc), el('span', 'bloc-titre', texte(c.terme)));
      reponse.appendChild(el('p', 'm-0', texte(c.texte)));
      break;
    case 'texte':
      entete.append(etiquette(bloc), el('span', 'ref', texte(c.ref)));
      reponse.appendChild(el('blockquote', 'm-0 font-serif text-[1.05rem] leading-relaxed', texte(c.citation)));
      break;
    case 'etapes': {
      entete.append(etiquette(bloc), el('span', 'bloc-titre', texte(c.titre)));
      const ol = el('ol', 'm-0 list-none space-y-2 p-0');
      bloc.liste.forEach((ligne, i) => {
        const li = el('li', 'flex gap-3');
        li.append(
          el('span', 'flex h-7 w-7 flex-none items-center justify-center rounded-full bg-indigo-700 font-mono text-xs text-white dark:bg-indigo-500', String(i + 1)),
          el('span', 'pt-0.5', typeof ligne === 'string' ? ligne : ''),
        );
        ol.appendChild(li);
      });
      reponse.appendChild(ol);
      break;
    }
    case 'retenir': {
      racine.classList.add('bloc-retenir');
      entete.append(etiquette(bloc), el('span', 'font-semibold', texte(c.titre)));
      const ul = el('ul', 'm-0 list-disc space-y-1 pl-5');
      for (const ligne of bloc.liste) ul.appendChild(el('li', '', typeof ligne === 'string' ? ligne : ''));
      reponse.appendChild(ul);
      break;
    }
    case 'comparer': {
      entete.append(etiquette(bloc), el('span', 'bloc-titre', texte(c.titre)));
      const colonnes = Array.isArray(c.colonnes) ? c.colonnes : [];
      // Sur un écran étroit, chaque critère devient une carte plutôt qu'un
      // tableau à défiler (T07-09, T11-17) : la grille se replie d'elle-même.
      const grille = el('div', 'space-y-3');
      for (const ligne of bloc.liste) {
        if (typeof ligne === 'string') continue;
        const rangee = el('div');
        rangee.appendChild(el('p', 'm-0 mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300', ligne.critere));
        const cases = el('div', 'grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(0,1fr))]');
        ligne.valeurs.forEach((v, i) => {
          const cellule = el('div', 'rounded-lg bg-slate-50 px-3 py-2 text-[0.95rem] dark:bg-slate-800/60');
          cellule.appendChild(el('p', 'm-0 font-mono text-xs font-semibold text-indigo-800 dark:text-indigo-300', colonnes[i] ?? ''));
          cellule.appendChild(el('p', 'm-0 mt-0.5', v));
          cases.appendChild(cellule);
        });
        rangee.appendChild(cases);
        grille.appendChild(rangee);
      }
      reponse.appendChild(grille);
      break;
    }
    case 'fiabilite':
      racine.classList.add('bloc-fiabilite');
      racine.setAttribute('role', 'note');
      entete.append(el('span', 'bloc-etiquette bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-100', 'Fiabilité des sources'));
      racine.appendChild(el('div', 'contenu text-[0.95rem]', texte(c.texte)));
      reponse = null;
      break;
  }

  if (reponse) racine.appendChild(reponse);
  if (bloc.type === 'arret' && bloc.champs.renvoi) {
    racine.appendChild(el('span', 'bloc-renvoi', texte(bloc.champs.renvoi)));
  }
  return { racine, reponse };
}

/** Un bloc rendu en entier, réponse comprise (correction d'une restitution). */
export function rendreBloc(bloc: Bloc): HTMLElement {
  return construireBloc(bloc).racine;
}

const CLASSE_JUGER =
  'min-h-11 flex-1 rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-default';
const CLASSE_JUGER_NEUTRE =
  'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
const CLASSE_JUGER_SU =
  'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600';
const CLASSE_JUGER_PAS_SU =
  'border-slate-700 bg-slate-700 text-white dark:border-slate-300 dark:bg-slate-200 dark:text-slate-900';

/**
 * Vue Essentiel : on garde les titres (h3, h4) pour situer les blocs, mais
 * seulement ceux qui ont au moins un bloc essentiel dans leur portée.
 */
function titresDe(html: string): HTMLElement[] {
  const tampon = el('div', '', html);
  return [...tampon.querySelectorAll<HTMLElement>('h3, h4')];
}

export function rendreCours(conteneur: HTMLElement, segments: SegmentCours[], options: OptionsCours) {
  conteneur.replaceChildren();
  const reponses: HTMLElement[] = [];
  const testes: string[] = [];
  const jugements = new Map<string, boolean>();
  let affiches = 0;
  let verrouille = false;

  type Element = { noeud: HTMLElement; niveau: number | null; essentiel: boolean };
  const elements: Element[] = [];

  for (const segment of segments) {
    if (segment.type === 'md') {
      if (options.vue === 'complet') {
        elements.push({ noeud: el('div', 'contenu', segment.html), niveau: null, essentiel: false });
      } else {
        for (const titre of titresDe(segment.html)) {
          const niveau = Number(titre.tagName.slice(1));
          const enveloppe = el('div', 'contenu');
          enveloppe.appendChild(titre);
          elements.push({ noeud: enveloppe, niveau, essentiel: false });
        }
      }
      continue;
    }
    const { bloc } = segment;
    if (options.vue === 'essentiel' && !bloc.essentiel) continue;
    if (options.filtre && !options.filtre.has(bloc.id)) continue;
    const { racine, reponse } = construireBloc(bloc);

    if (options.tester && bloc.essentiel && reponse) {
      reponse.hidden = true;
      reponse.id = `reponse-${bloc.id}`;
      const bouton = el('button', 'bloc-reveler', 'Afficher la réponse');
      bouton.type = 'button';
      bouton.setAttribute('aria-expanded', 'false');
      bouton.setAttribute('aria-controls', reponse.id);
      bouton.addEventListener('click', () => {
        reponse.hidden = false;
        reponse.classList.add('bloc-revele');
        bouton.remove();
        affiches += 1;
        options.onrevele?.(affiches, reponses.length);
        reponse.setAttribute('tabindex', '-1');
        reponse.focus({ preventScroll: true });
        racine.appendChild(juger);
      });
      racine.insertBefore(bouton, reponse);
      reponses.push(reponse);
      testes.push(bloc.id);

      // « Pas su » d'abord, « Su » ensuite, comme sur la maquette validée ; le
      // choix est dit en toutes lettres (aria-pressed et libellé), pas par la
      // seule couleur.
      const juger = el('div', 'bloc-juger mt-3 flex gap-2');
      juger.setAttribute('role', 'group');
      juger.setAttribute('aria-label', 'L’avais-tu su ?');
      const boutons = ([false, true] as const).map((su) => {
        const b = el('button', `${CLASSE_JUGER} ${CLASSE_JUGER_NEUTRE}`, su ? 'Su' : 'Pas su');
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          if (verrouille) return;
          jugements.set(bloc.id, su);
          for (const [k, autre] of boutons.entries()) {
            const choisi = (k === 1) === su;
            autre.setAttribute('aria-pressed', String(choisi));
            autre.className = `${CLASSE_JUGER} ${choisi ? (su ? CLASSE_JUGER_SU : CLASSE_JUGER_PAS_SU) : CLASSE_JUGER_NEUTRE}`;
            autre.textContent = `${choisi ? '✓ ' : ''}${k === 1 ? 'Su' : 'Pas su'}`;
          }
          options.onjuge?.(jugements, testes.length);
        });
        return b;
      });
      juger.append(...boutons);
    }
    elements.push({ noeud: racine, niveau: null, essentiel: bloc.essentiel });
  }

  // Vue Essentiel : retirer les titres qui ne couvrent aucun bloc.
  const garder = elements.map((e, i) => {
    if (e.niveau === null) return true;
    for (let j = i + 1; j < elements.length; j++) {
      const suivant = elements[j];
      if (suivant.niveau !== null && suivant.niveau <= e.niveau) return false;
      if (suivant.essentiel) return true;
    }
    return false;
  });
  elements.forEach((e, i) => garder[i] && conteneur.appendChild(e.noeud));

  options.onrevele?.(0, reponses.length);
  options.onjuge?.(jugements, testes.length);
  return {
    /** Les jugements donnés, dans l'ordre du cours. */
    resultats(): { blocId: string; su: boolean }[] {
      return testes.filter((id) => jugements.has(id)).map((id) => ({ blocId: id, su: jugements.get(id)! }));
    },
    /** Fige les jugements (le test est enregistré). */
    verrouiller() {
      verrouille = true;
      for (const b of conteneur.querySelectorAll<HTMLButtonElement>('.bloc-juger button')) b.disabled = true;
    },
    /** Identifiants des blocs à juger. */
    testes,
    /** Affiche toutes les réponses d'un coup. */
    toutAfficher() {
      for (const bouton of conteneur.querySelectorAll<HTMLButtonElement>('.bloc-reveler')) bouton.click();
    },
    total: reponses.length,
  };
}
