/**
 * Utilitaires partagés par les pages du planificateur (Aujourd'hui, Mes
 * objectifs, détail, création) : passage du manifeste au format attendu par
 * le planificateur, dates en français, liens vers les séances, et rendu des
 * cartes d'objectif.
 *
 * Les calculs (charge, rappels, faisabilité) restent tous dans
 * planificateur.ts : ce module ne fait que mettre en forme ce qu'il renvoie.
 */
import { aplatirFiches, chargerManifeste, type FicheAplatie, type Manifeste } from './contenu';
import { ecartJours, ecrireObjectif, jourISO, type Intensite, type Objectif } from './db';
import type { BlocsDeFiche, Journee, Proposition, StatutObjectif } from './planificateur';
import { echapper, lien, pluriel } from './ui';

/* --- Données ------------------------------------------------------------- */

/**
 * Les blocs essentiels de chaque fiche, tels que le planificateur les attend.
 * La matière est le premier élément du chemin dans l'arborescence : c'est elle
 * que l'utilisateur voit, alors que « matiere » du manifeste plat peut être un
 * regroupement technique.
 */
export function blocsDesFiches(manifeste: Manifeste): BlocsDeFiche[] {
  return aplatirFiches(manifeste).map((f) => ({
    ficheId: f.id,
    titre: f.titre,
    matiere: f.chemin[0] ?? f.matiere,
    blocIds: f.blocs ?? [],
  }));
}

export interface DonneesPlanif {
  manifeste: Manifeste;
  fiches: BlocsDeFiche[];
  parId: Map<string, BlocsDeFiche>;
  aplaties: Map<string, FicheAplatie>;
}

export async function chargerDonneesPlanif(): Promise<DonneesPlanif> {
  const manifeste = await chargerManifeste();
  const fiches = blocsDesFiches(manifeste);
  return {
    manifeste,
    fiches,
    parId: new Map(fiches.map((f) => [f.ficheId, f])),
    aplaties: new Map(aplatirFiches(manifeste).map((f) => [f.id, f])),
  };
}

/** Objectifs actifs (non archivés), du plus proche au plus lointain. */
export function trierParEcheance(objectifs: Objectif[]): Objectif[] {
  return [...objectifs].sort((a, b) => a.echeance.localeCompare(b.echeance) || a.nom.localeCompare(b.nom, 'fr'));
}

/* --- Dates et nombres ---------------------------------------------------- */

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function decomposer(jour: string) {
  // Midi local : aucun changement d'heure ne fait basculer la date.
  const d = new Date(`${jour}T12:00:00`);
  return { semaine: d.getDay(), quantieme: d.getDate(), mois: d.getMonth(), annee: d.getFullYear() };
}

const quantieme = (n: number) => (n === 1 ? '1er' : String(n));

/** « samedi 4 janvier » (l'année n'est ajoutée que si elle diffère de l'année en cours). */
export function dateLongue(jour: string, aujourdhui = jourISO()): string {
  const d = decomposer(jour);
  const annee = d.annee !== decomposer(aujourdhui).annee ? ` ${d.annee}` : '';
  return `${JOURS[d.semaine]} ${quantieme(d.quantieme)} ${MOIS[d.mois]}${annee}`;
}

/** « 4 janv. » */
export function dateCourte(jour: string): string {
  const d = decomposer(jour);
  return `${quantieme(d.quantieme)} ${MOIS_COURTS[d.mois]}`;
}

/** « sam. 4 janv. » */
export function dateAbregee(jour: string): string {
  const d = decomposer(jour);
  return `${JOURS[d.semaine].slice(0, 3)}. ${dateCourte(jour)}`;
}

/** « aujourd'hui », « demain », « hier », sinon « 6 janv. ». */
export function dateRelative(jour: string, aujourdhui = jourISO()): string {
  const ecart = ecartJours(aujourdhui, jour);
  if (ecart === 0) return "aujourd'hui";
  if (ecart === 1) return 'demain';
  if (ecart === -1) return 'hier';
  return dateCourte(jour);
}

/**
 * Jours écrits en toutes lettres, regroupés par mois : « lundi 13, mardi 14
 * et mercredi 15 janvier ».
 */
export function enumererJours(jours: string[], aujourdhui = jourISO()): string {
  if (!jours.length) return '';
  const groupes: { cle: string; jours: string[] }[] = [];
  for (const jour of jours) {
    const cle = jour.slice(0, 7);
    const dernier = groupes.at(-1);
    if (dernier?.cle === cle) dernier.jours.push(jour);
    else groupes.push({ cle, jours: [jour] });
  }
  const morceaux = groupes.map((g) => {
    const noms = g.jours.map((j) => {
      const d = decomposer(j);
      return `${JOURS[d.semaine]} ${quantieme(d.quantieme)}`;
    });
    const d = decomposer(g.jours[0]);
    const annee = d.annee !== decomposer(aujourdhui).annee ? ` ${d.annee}` : '';
    return `${listeFr(noms)} ${MOIS[d.mois]}${annee}`;
  });
  return listeFr(morceaux);
}

/** « a, b et c » */
export function listeFr(elements: string[]): string {
  if (elements.length <= 1) return elements.join('');
  return `${elements.slice(0, -1).join(', ')} et ${elements.at(-1)}`;
}

/** « J−11 », « Jour J », ou « échéance passée ». */
export function compteARebours(echeance: string, aujourdhui = jourISO()): string {
  const n = ecartJours(aujourdhui, echeance);
  if (n > 0) return `J−${n}`;
  if (n === 0) return 'Jour J';
  return 'Échéance passée';
}

/** Nombre à la française, une décimale au plus : 3,5. */
export function nombre(x: number): string {
  return (Math.round(x * 10) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

/** « 3,5 fiches », « 1 fiche », « ½ fiche ». */
export function fiches(x: number): string {
  if (x === 0.5) return '½ fiche';
  return `${nombre(x)} ${x >= 2 ? 'fiches' : 'fiche'}`;
}

export const INTENSITES: { id: Intensite; nom: string; phrase: string }[] = [
  { id: 'soutenue', nom: 'Soutenue', phrase: 'Rappels deux fois plus rapprochés : plus de tests, mémoire plus sûre.' },
  { id: 'normale', nom: 'Normale', phrase: 'Rappels espacés selon tes résultats au dernier test.' },
  { id: 'legere', nom: 'Légère', phrase: "Rappels 1,5 fois plus espacés : moins de charge chaque jour, plus de risque d'oubli." },
];

export const nomIntensite = (i: Intensite) => INTENSITES.find((x) => x.id === i)?.nom ?? i;

/* --- Liens --------------------------------------------------------------- */

export const urlFiche = (ficheId: string) => `${lien('/fiche/')}?id=${encodeURIComponent(ficheId)}`;

export const urlTester = (ficheId: string, blocs: string[]) =>
  `${urlFiche(ficheId)}&mode=tester${blocs.length ? `&blocs=${blocs.map(encodeURIComponent).join(',')}` : ''}`;

export const urlDecouvrir = (ficheId: string) => `${urlFiche(ficheId)}&mode=decouvrir`;

export const urlEntrainement = (ficheIds: string[], blocs: string[]) =>
  `${lien('/entrainement/')}?fiches=${ficheIds.map(encodeURIComponent).join(',')}` +
  `&blocs=${blocs.map(encodeURIComponent).join(',')}&mode=tout-hasard`;

export const urlObjectif = (id: string) => `${lien('/objectifs/detail/')}?id=${encodeURIComponent(id)}`;
export const urlModifier = (id: string) => `${lien('/objectifs/nouveau/')}?id=${encodeURIComponent(id)}`;

/* --- Classes communes ---------------------------------------------------- */

export const CLASSES = {
  carte: 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900',
  boutonPrimaire:
    'inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:text-slate-950',
  boutonSecondaire:
    'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-indigo-300',
  lien: 'font-medium text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300',
  etiquette: 'etiquette text-slate-500 dark:text-slate-400',
};

/**
 * Couleur d'état : toujours doublée du mot (« acquise », « à revoir »). Pas de
 * rouge : une fiche à revoir n'est pas une faute, juste du travail à faire.
 */
export const ETATS = {
  acquise: { mot: 'acquise', pluriel: 'acquises', groupe: 'Acquises', pastille: 'bg-emerald-600 dark:bg-emerald-400', badge: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  'a-revoir': { mot: 'à revoir', pluriel: 'à revoir', groupe: 'À revoir', pastille: 'bg-amber-500 dark:bg-amber-400', badge: 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-300' },
  'pas-vue': { mot: 'pas vue', pluriel: 'pas vues', groupe: 'Pas vues', pastille: 'bg-slate-300 dark:bg-slate-600', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
} as const;

/* --- Rendu --------------------------------------------------------------- */

/** Barre empilée acquises / à revoir / pas vues, avec le texte chiffré dessous. */
export function barreEtatsHtml(compte: StatutObjectif['compte']): string {
  const total = Math.max(1, compte.total);
  const pct = (n: number) => `${(n / total) * 100}%`;
  const texte = `${pluriel(compte.acquises, 'acquise')}, ${compte.aRevoir} à revoir, ${pluriel(compte.pasVues, 'pas vue', 'pas vues')}, sur ${compte.total}`;
  const legende = (cle: keyof typeof ETATS, n: number) =>
    `<li class="inline-flex items-center gap-1.5"><span aria-hidden="true" class="inline-block size-2.5 rounded-full ${ETATS[cle].pastille}"></span>${n} ${n > 1 ? ETATS[cle].pluriel : ETATS[cle].mot}</li>`;
  return `
    <div role="progressbar" aria-label="Fiches acquises" aria-valuemin="0" aria-valuemax="${compte.total}" aria-valuenow="${compte.acquises}" aria-valuetext="${echapper(texte)}"
      class="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div class="${ETATS.acquise.pastille}" style="width:${pct(compte.acquises)}"></div>
      <div class="${ETATS['a-revoir'].pastille}" style="width:${pct(compte.aRevoir)}"></div>
    </div>
    <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-slate-700 dark:text-slate-300">
      ${legende('acquise', compte.acquises)}${legende('a-revoir', compte.aRevoir)}${legende('pas-vue', compte.pasVues)}
      <li class="text-slate-500 dark:text-slate-400">sur ${compte.total}</li>
    </ul>`;
}

/** Phrase de statut : un mot (« Dans les temps » / « À ajuster ») en plus de la couleur. */
export function statutHtml(statut: StatutObjectif): string {
  const classes = statut.dansLesTemps
    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
    : 'bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-200';
  return `<p class="rounded-lg px-3 py-2 text-sm ${classes}">${echapper(statut.phrase)}</p>`;
}

/** « 2 à découvrir · 2 à me tester (3 fiches) » pour un objectif, d'après la journée. */
export function resumeDuJour(objectifId: string, journee: Journee): string {
  const concerne = (e: { objectifIds: string[] }) => e.objectifIds.includes(objectifId);
  const decouvrir = journee.aDecouvrir.filter(concerne);
  const tester = journee.aTester.filter(concerne);
  if (!decouvrir.length && !tester.length) return 'rien de prévu';
  const charge = [...decouvrir, ...tester].reduce((s, e) => s + e.charge, 0);
  const morceaux: string[] = [];
  if (decouvrir.length) morceaux.push(`${decouvrir.length} à découvrir`);
  if (tester.length) morceaux.push(`${tester.length} à me tester`);
  return `${morceaux.join(' · ')} (${fiches(charge)})`;
}

/** Carte d'un objectif actif, pour la liste « Mes objectifs ». */
export function carteObjectifHtml(statut: StatutObjectif, journee: Journee, aujourdhui = jourISO()): string {
  const o = statut.objectif;
  const solutions = !statut.dansLesTemps && statut.propositions.length;
  return `
    <article class="${CLASSES.carte}" data-objectif="${echapper(o.id)}">
      <div class="flex items-start justify-between gap-3">
        <h3 class="min-w-0 text-lg font-bold text-slate-900 dark:text-white">
          <a href="${urlObjectif(o.id)}" class="texte-secable hover:underline">${echapper(o.nom)}</a>
        </h3>
        <span class="shrink-0 rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-sm font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">${compteARebours(o.echeance, aujourdhui)}</span>
      </div>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
        ${echapper(capitaliser(dateLongue(o.echeance, aujourdhui)))} · ${nombre(o.rythme)} ${o.rythme >= 2 ? 'fiches' : 'fiche'}/jour · ${nomIntensite(o.intensite).toLowerCase()}
      </p>
      <div class="mt-3">${barreEtatsHtml(statut.compte)}</div>
      <p class="mt-3 text-sm text-slate-700 dark:text-slate-300"><b>Aujourd'hui :</b> ${echapper(resumeDuJour(o.id, journee))}</p>
      <div class="mt-3">${statutHtml(statut)}</div>
      ${
        solutions
          ? `<div class="mt-3">
              <button type="button" data-action="solutions" aria-expanded="false" aria-controls="solutions-${echapper(o.id)}" class="${CLASSES.boutonSecondaire}">Voir les solutions</button>
              <div id="solutions-${echapper(o.id)}" data-zone="solutions" class="hidden"></div>
              <div data-zone="confirmation" role="status" aria-live="polite"></div>
            </div>`
          : `<div data-zone="confirmation" role="status" aria-live="polite"></div>`
      }
    </article>`;
}

export function capitaliser(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/* --- Propositions -------------------------------------------------------- */

/**
 * Applique une proposition à un objectif (sans l'enregistrer). Renvoie null
 * pour « ajouter aujourd'hui », qui ne modifie pas l'objectif : on y répond en
 * envoyant directement vers la découverte de la fiche.
 */
export function appliquerProposition(objectif: Objectif, proposition: Proposition): Objectif | null {
  const v = proposition.valeur;
  switch (proposition.type) {
    case 'rythme':
      return typeof v === 'number' ? { ...objectif, rythme: v } : null;
    case 'echeance':
      return typeof v === 'string' ? { ...objectif, echeance: v } : null;
    case 'retirer': {
      const retirees = fichesARetirer(objectif.ficheIds, v);
      return {
        ...objectif,
        ficheIds: objectif.ficheIds.filter((id) => !retirees.includes(id)),
        prioritaires: objectif.prioritaires?.filter((id) => !retirees.includes(id)),
      };
    }
    default:
      return null;
  }
}

/**
 * Fiches visées par une proposition « retirer » : la liste fournie, ou, si
 * l'on ne reçoit qu'un nombre (estimation de faisabilité, qui ne connaît pas
 * les fiches), les dernières de la sélection.
 */
export function fichesARetirer(ficheIds: string[], valeur: Proposition['valeur']): string[] {
  if (Array.isArray(valeur)) return valeur.filter((id) => ficheIds.includes(id));
  if (typeof valeur === 'number') return ficheIds.slice(Math.max(0, ficheIds.length - valeur));
  return [];
}

/** Fiches que vise une proposition « ajouter aujourd'hui ». */
export function fichesAAjouter(p: Proposition): string[] {
  return Array.isArray(p.valeur) ? p.valeur : typeof p.valeur === 'string' ? [p.valeur] : [];
}

/** Phrase de confirmation après application, pour le bandeau « C'est fait ». */
export function confirmationProposition(p: Proposition, avant: Objectif, titres: Map<string, BlocsDeFiche>): string {
  switch (p.type) {
    case 'rythme':
      return `Rythme passé de ${nombre(avant.rythme)} à ${nombre(Number(p.valeur))} ${Number(p.valeur) >= 2 ? 'fiches' : 'fiche'} par jour.`;
    case 'echeance':
      return `Échéance décalée au ${dateLongue(String(p.valeur))}.`;
    case 'retirer': {
      const ids = fichesARetirer(avant.ficheIds, p.valeur);
      const noms = ids.map((id) => `« ${titres.get(id)?.titre ?? id} »`);
      return `${ids.length > 1 ? 'Retirées' : 'Retirée'} de l'objectif : ${listeFr(noms)}. ${ids.length > 1 ? 'Elles restent' : 'Elle reste'} dans tes fiches.`;
    }
    default:
      return p.libelle;
  }
}

/** Liste des propositions, chacune applicable d'un clic (boutons data-index). */
export function propositionsHtml(propositions: Proposition[], titreListe: string): string {
  return `
    <div class="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
      <p class="text-sm font-semibold text-slate-900 dark:text-white">${echapper(titreListe)}</p>
      <ul class="mt-2 space-y-2">
        ${propositions
          .map(
            (p, i) => `
          <li class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 dark:bg-slate-900">
            <p class="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-200">${echapper(p.libelle)}</p>
            <button type="button" data-proposition="${i}" class="${CLASSES.boutonSecondaire}" aria-label="Choisir : ${echapper(p.libelle)}">Choisir</button>
          </li>`,
          )
          .join('')}
      </ul>
    </div>`;
}

/** Bandeau « C'est fait », avec un bouton pour revenir en arrière. */
export function confirmationHtml(message: string): string {
  return `
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
      <p class="min-w-0 flex-1"><b>C'est fait.</b> ${echapper(message)}</p>
      <button type="button" data-action="annuler" class="${CLASSES.boutonSecondaire}">Annuler</button>
    </div>`;
}

/* --- Solutions d'un objectif qui ne tient pas ----------------------------- */

/**
 * Dernière proposition appliquée, par objectif : de quoi afficher « C'est
 * fait » et revenir en arrière, même après que la carte a été redessinée.
 */
const annulations = new Map<string, { avant: Objectif; message: string }>();

/**
 * Branche, par délégation sur un conteneur, le bouton « Voir les solutions »,
 * l'application d'une proposition (enregistrée tout de suite, avec un bouton
 * « Annuler ») et l'annulation. `statuts` donne l'état courant de chaque
 * objectif affiché ; `repeindre` redessine la page après une écriture.
 */
export function brancherSolutions(
  conteneur: HTMLElement,
  statuts: () => Map<string, StatutObjectif>,
  titres: Map<string, BlocsDeFiche>,
  repeindre: () => Promise<void>,
) {
  conteneur.addEventListener('click', async (evenement) => {
    const cible = (evenement.target as HTMLElement).closest<HTMLElement>('button[data-action], button[data-proposition]');
    const carte = cible?.closest<HTMLElement>('[data-objectif]');
    if (!cible || !carte) return;
    const id = carte.dataset.objectif!;
    const statut = statuts().get(id);

    if (cible.dataset.action === 'solutions' && statut) {
      const zone = carte.querySelector<HTMLElement>('[data-zone="solutions"]')!;
      const ouvrir = zone.classList.contains('hidden');
      zone.innerHTML = ouvrir ? propositionsHtml(statut.propositions, 'À toi de choisir :') : '';
      zone.classList.toggle('hidden', !ouvrir);
      cible.setAttribute('aria-expanded', String(ouvrir));
      cible.textContent = ouvrir ? 'Masquer les solutions' : 'Voir les solutions';
      return;
    }

    if (cible.dataset.proposition !== undefined && statut) {
      const proposition = statut.propositions[Number(cible.dataset.proposition)];
      if (!proposition) return;
      if (proposition.type === 'ajouter-aujourdhui') {
        // Rien à enregistrer : il suffit de découvrir la fiche dès maintenant.
        const [premiere] = fichesAAjouter(proposition);
        if (premiere) location.href = urlDecouvrir(premiere);
        return;
      }
      const nouvel = appliquerProposition(statut.objectif, proposition);
      if (!nouvel) return;
      cible.setAttribute('disabled', '');
      await ecrireObjectif(nouvel);
      annulations.set(id, { avant: statut.objectif, message: confirmationProposition(proposition, statut.objectif, titres) });
      await repeindre();
      return;
    }

    if (cible.dataset.action === 'annuler') {
      const entree = annulations.get(id);
      if (!entree) return;
      cible.setAttribute('disabled', '');
      await ecrireObjectif(entree.avant);
      annulations.delete(id);
      await repeindre();
    }
  });
}

/** À appeler après chaque rendu : remet le bandeau « C'est fait » des objectifs modifiés. */
export function afficherConfirmations(conteneur: HTMLElement) {
  for (const [id, entree] of annulations) {
    const zone = conteneur.querySelector<HTMLElement>(`[data-objectif="${CSS.escape(id)}"] [data-zone="confirmation"]`);
    if (zone) zone.innerHTML = confirmationHtml(entree.message);
  }
}
