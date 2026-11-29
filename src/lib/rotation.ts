/**
 * Jours de repos.
 *
 * Seul reste de l'ancien planning par rotation hebdomadaire (remplacé par le
 * planificateur par objectifs, src/lib/planificateur.ts) : la série de jours
 * de révision ne doit pas se rompre un jour de repos. Ce module ne fait plus
 * que répondre à cette question, à partir des réglages déjà enregistrés :
 *  - une séance de l'ancien planning mise au repos ce jour-là fait foi ;
 *  - sinon, la rotation enregistrée (« repos » à l'index du jour) ;
 *  - sinon, le dimanche, comme le voulait la rotation par défaut.
 *
 * Module séparé de la gamification pour la même raison qu'avant : il lit la
 * base, et la gamification ne doit pas dépendre des pages.
 */
import { jourISO, lireReglagesPlanification, toutesLesSeances } from './db';

const REPOS = 'repos';

/** Index du jour de la semaine, 0 = dimanche, comme « Date.getDay() ». */
function jourDeLaSemaine(jour: string): number {
  return new Date(`${jour}T12:00:00`).getDay();
}

/** Le jour est-il un jour de repos ? */
export async function jourDeRepos(jour = jourISO()): Promise<boolean> {
  const [reglages, seances] = await Promise.all([lireReglagesPlanification(), toutesLesSeances()]);
  const existante = seances.find((s) => s.jour === jour);
  if (existante) return existante.theme === REPOS;
  const rotation = reglages?.rotation;
  if (Array.isArray(rotation) && rotation.length === 7) return rotation[jourDeLaSemaine(jour)] === REPOS;
  return jourDeLaSemaine(jour) === 0;
}
