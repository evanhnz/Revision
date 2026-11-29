/**
 * Mesure du temps de révision effectif.
 *
 * Le compteur se met en pause quand l'onglet passe en arrière-plan ou après
 * deux minutes sans interaction, pour ne pas gonfler artificiellement les
 * statistiques.
 *
 * Subtilité : une écriture IndexedDB est asynchrone et n'a pas le temps
 * d'aboutir quand on quitte la page. Le reliquat est donc déposé de façon
 * synchrone dans localStorage, puis versé en base au chargement suivant.
 *
 * Par-dessus le compteur du jour, une page peut déclarer une fiche et une
 * activité courantes (`definirActivite`) : le même temps actif — mêmes
 * pauses — est alors aussi ventilé par fiche et par activité (magasin
 * « mesures »). Un seul chronomètre pour les deux comptes : ils ne peuvent
 * pas diverger, et le total des mesures d'un jour ne dépasse jamais le
 * temps du jour.
 */
import { ajouterMesure, jourISO, majJour, type ActiviteMesuree } from './db';

const INACTIVITE_MS = 2 * 60 * 1000;
const CLE_TAMPON = 'revinsp.temps-en-attente';
const CLE_TAMPON_MESURES = 'revinsp.mesures-en-attente';

let debut: number | null = null;
let derniereActivite = Date.now();
let cumulNonEnregistre = 0;

/** Fiche et activité en cours, et temps actif qui leur revient, pas encore déposé. */
interface Courante {
  ficheId: string;
  matiere: string;
  activite: ActiviteMesuree;
}
let courante: Courante | null = null;
let cumulActivite = 0;

/** Ligne du tampon des mesures : clé « fiche|activité|jour ». */
interface MesureEnAttente {
  ficheId: string;
  matiere: string;
  activite: ActiviteMesuree;
  jour: string;
  secondes: number;
}

function arreter() {
  if (debut === null) return;
  const ecoule = Math.min(Date.now() - debut, INACTIVITE_MS);
  cumulNonEnregistre += ecoule / 1000;
  if (courante) cumulActivite += ecoule / 1000;
  debut = null;
}

function lireTamponMesures(): Record<string, MesureEnAttente> {
  return JSON.parse(localStorage.getItem(CLE_TAMPON_MESURES) ?? '{}') as Record<string, MesureEnAttente>;
}

/** Dépose dans localStorage le temps de l'activité courante (synchrone). */
function deposerMesure() {
  const secondes = Math.round(cumulActivite);
  if (!courante || secondes <= 0) return;
  cumulActivite -= secondes;
  try {
    const jour = jourISO();
    const tampon = lireTamponMesures();
    const cle = `${courante.ficheId}|${courante.activite}|${jour}`;
    tampon[cle] = { ...courante, jour, secondes: (tampon[cle]?.secondes ?? 0) + secondes };
    localStorage.setItem(CLE_TAMPON_MESURES, JSON.stringify(tampon));
  } catch {
    /* navigation privée : la mesure est perdue, le compteur du jour reste juste */
  }
}

/**
 * Verse les mesures en attente. Les versements sont mis en file : un
 * changement d'activité peut en déclencher un pendant qu'un autre écrit, et
 * deux versements simultanés liraient le même tampon et compteraient deux fois.
 */
let fileMesures: Promise<void> = Promise.resolve();
function viderTamponMesures(): Promise<void> {
  // Un échec laisse le tampon intact : il sera repris au versement suivant.
  fileMesures = fileMesures.then(verserMesures).catch(() => undefined);
  return fileMesures;
}

/** Un versement, avec la même prudence que pour le jour. */
async function verserMesures() {
  let entrees: [string, MesureEnAttente][];
  try {
    entrees = Object.entries(lireTamponMesures()).filter(([, m]) => m.secondes > 0);
  } catch {
    return;
  }
  if (!entrees.length) return;
  for (const [, m] of entrees) await ajouterMesure(m.ficheId, m.matiere, m.activite, m.secondes, m.jour);
  try {
    const actuel = lireTamponMesures();
    for (const [cle, m] of entrees) {
      const reste = (actuel[cle]?.secondes ?? 0) - m.secondes;
      if (reste > 0) actuel[cle].secondes = reste;
      else delete actuel[cle];
    }
    if (Object.keys(actuel).length) localStorage.setItem(CLE_TAMPON_MESURES, JSON.stringify(actuel));
    else localStorage.removeItem(CLE_TAMPON_MESURES);
  } catch {
    /* navigation privée */
  }
}

/**
 * Déclare la fiche et l'activité en cours (null : plus aucune). Le temps
 * écoulé jusque-là est d'abord attribué à l'activité précédente, puis versé.
 */
export function definirActivite(fiche: { ficheId: string; matiere: string } | null, activite?: ActiviteMesuree) {
  const suivante = fiche && activite ? { ...fiche, activite } : null;
  if (
    courante?.ficheId === suivante?.ficheId &&
    courante?.activite === suivante?.activite
  ) {
    return;
  }
  const enMarche = debut !== null;
  arreter();
  deposerMesure();
  cumulActivite = 0;
  courante = suivante;
  if (enMarche) demarrer();
  void viderTamponMesures();
}

function demarrer() {
  if (debut === null) debut = Date.now();
}

/** Dépose le reliquat dans localStorage (opération synchrone). */
function deposerTampon(reprendre = false) {
  const enMarche = debut !== null;
  arreter();
  deposerMesure();
  // Un dépôt périodique ne met pas le chronomètre en pause : sans cela, le
  // temps passé à lire sans toucher l'écran jusqu'au geste suivant serait
  // perdu. L'inactivité reste détectée par le minuteur dédié.
  if (reprendre && enMarche && document.visibilityState === 'visible') demarrer();
  const secondes = Math.round(cumulNonEnregistre);
  if (secondes <= 0) return;
  cumulNonEnregistre -= secondes;
  try {
    const jour = jourISO();
    const tampon = JSON.parse(localStorage.getItem(CLE_TAMPON) ?? '{}') as Record<string, number>;
    tampon[jour] = (tampon[jour] ?? 0) + secondes;
    localStorage.setItem(CLE_TAMPON, JSON.stringify(tampon));
  } catch {
    /* navigation privée : le reliquat est simplement perdu */
  }
}

/**
 * Verse en base tout ce qui attend dans le tampon.
 * Le tampon n'est allégé qu'APRÈS une écriture réussie : si la page est
 * détruite au milieu de l'opération, le temps est réécrit au chargement suivant.
 */
async function viderTampon() {
  let tampon: Record<string, number> = {};
  try {
    tampon = JSON.parse(localStorage.getItem(CLE_TAMPON) ?? '{}');
  } catch {
    return;
  }

  const entrees = Object.entries(tampon).filter(([, secondes]) => secondes > 0);
  if (!entrees.length) return;

  for (const [jour, secondes] of entrees) await majJour(jour, { secondes });

  // On ne retire que ce qui vient d'être écrit : un dépôt a pu s'ajouter
  // entre-temps (l'utilisateur continue de lire pendant l'écriture).
  try {
    const actuel: Record<string, number> = JSON.parse(localStorage.getItem(CLE_TAMPON) ?? '{}');
    for (const [jour, secondes] of entrees) {
      const reste = (actuel[jour] ?? 0) - secondes;
      if (reste > 0) actuel[jour] = reste;
      else delete actuel[jour];
    }
    if (Object.keys(actuel).length) localStorage.setItem(CLE_TAMPON, JSON.stringify(actuel));
    else localStorage.removeItem(CLE_TAMPON);
  } catch {
    /* navigation privée */
  }
}

/** Enregistre le temps écoulé : tampon synchrone puis écriture en base. */
async function enregistrer() {
  deposerTampon(true);
  await viderTampon();
  await viderTamponMesures();
}

/** Démarre le suivi du temps pour la page courante. Retourne l'arrêt. */
export function suivreTemps() {
  // Le reliquat de la page précédente est versé dès l'ouverture.
  void viderTampon();
  void viderTamponMesures();
  demarrer();

  const surActivite = () => {
    derniereActivite = Date.now();
    if (document.visibilityState === 'visible') demarrer();
  };

  const verifierInactivite = () => {
    if (Date.now() - derniereActivite > INACTIVITE_MS) arreter();
  };

  const surVisibilite = () => {
    if (document.visibilityState === 'visible') {
      derniereActivite = Date.now();
      demarrer();
    } else {
      // Dépôt synchrone uniquement : l'onglet peut être suspendu à tout moment,
      // et une écriture IndexedDB interrompue perdrait le temps mesuré.
      deposerTampon();
    }
  };

  for (const evenement of ['pointerdown', 'keydown', 'scroll', 'focus'] as const) {
    window.addEventListener(evenement, surActivite, { passive: true });
  }
  document.addEventListener('visibilitychange', surVisibilite);
  const minuteurInactivite = window.setInterval(verifierInactivite, 15000);
  const minuteurEcriture = window.setInterval(() => void enregistrer(), 30000);
  // pagehide est le dernier moment fiable pour écrire, y compris sur iOS.
  window.addEventListener('pagehide', () => deposerTampon());
  window.addEventListener('beforeunload', () => deposerTampon());

  return () => {
    window.clearInterval(minuteurInactivite);
    window.clearInterval(minuteurEcriture);
    void enregistrer();
  };
}
