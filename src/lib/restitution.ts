/**
 * Restitution libre — écrire de mémoire tout ce qu'on sait d'une fiche.
 *
 * Trois temps, dans le même panneau :
 *
 *  1. **Écriture.** Le cours est masqué par l'appelant : restituer en le
 *     voyant ne serait plus restituer.
 *  2. **Correction.** Par défaut, c'est la personne qui se corrige : la liste
 *     des blocs essentiels s'affiche, réponse comprise, et elle coche ceux
 *     qu'elle avait restitués. Si une clé d'API est enregistrée, l'IA peut
 *     proposer une correction — elle ne fait que pré-cocher : la personne
 *     garde la main et valide elle-même.
 *  3. **Bilan.** Tout restitué : la séance de la fiche est terminée. Sinon, on
 *     nomme les blocs manquants, sans reproche, et on propose de recommencer.
 *
 * Le résultat nourrit le calendrier des blocs comme un test « Me tester »
 * (source « restitution » ou « ia »).
 */
import type { Bloc, Fiche } from './contenu';
import { nomBloc, rendreBloc } from './cours';
import { ajouterRestitution } from './db';
import { gagnerXp } from './gamification';
import { cleIaPresente, corrigerRestitution, type CorrectionIa } from './ia';
import { enregistrerTestFiche } from './planificateur';
import { notifier, pluriel } from './ui';

/** XP d'une séance terminée par une restitution complète. */
export const XP_RESTITUTION_COMPLETE = 25;

/** Les blocs essentiels du cours, dans l'ordre (ceux qu'on restitue). */
export function blocsEssentiels(cours: Fiche['cours']): Bloc[] {
  return cours.flatMap((s) => (s.type === 'bloc' && s.bloc.essentiel ? [s.bloc] : []));
}

const sansBalises = (html: string) =>
  (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Texte brut d'un bloc pour l'IA : ses champs et sa liste, balises retirées. */
export function texteBrut(bloc: Bloc): string {
  const lignes: string[] = [];
  for (const [cle, valeur] of Object.entries(bloc.champs)) {
    const v = sansBalises(Array.isArray(valeur) ? valeur.join(', ') : valeur);
    if (v) lignes.push(`${cle} : ${v}`);
  }
  for (const ligne of bloc.liste) {
    if (typeof ligne === 'string') lignes.push(`- ${sansBalises(ligne)}`);
    else lignes.push(`- ${sansBalises(ligne.critere)} : ${ligne.valeurs.map(sansBalises).join(' | ')}`);
  }
  return lignes.join('\n');
}

export interface OptionsRestitution {
  fiche: Pick<Fiche, 'id' | 'titre' | 'matiere' | 'cours'>;
  hote: HTMLElement;
  /** Appelé juste avant d'enregistrer le test (la découverte s'y inscrit). */
  avantEnregistrement?: () => Promise<void>;
  /** Appelé quand on referme le panneau pour revenir au cours. */
  onfermer: () => void;
}

const CLASSE_PRINCIPAL =
  'min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-700 ' +
  'disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200';
const CLASSE_SECONDAIRE =
  'min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium transition hover:bg-slate-100 ' +
  'disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800';

function el<K extends keyof HTMLElementTagNameMap>(balise: K, classe = '', texte?: string) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}
function bouton(libelle: string, classe: string) {
  const b = el('button', classe, libelle);
  b.type = 'button';
  return b;
}

const LIBELLE_STATUT: Record<CorrectionIa['remarques'][number]['statut'], string> = {
  manquant: 'Manquant',
  faux: 'Inexact',
  incomplet: 'Incomplet',
};

/** Ouvre le panneau de restitution dans `hote`. */
export function ouvrirRestitution(options: OptionsRestitution) {
  const { fiche, hote } = options;
  const blocs = blocsEssentiels(fiche.cours);
  let brouillon = '';

  const panneau = el(
    'section',
    'rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 sm:p-6 dark:border-indigo-900 dark:bg-indigo-950/30',
  );
  panneau.setAttribute('aria-labelledby', 'restitution-titre');
  hote.replaceChildren(panneau);
  hote.classList.remove('hidden');

  const entete = (titre: string, intro: string) => {
    const h = el('h2', 'text-lg font-bold text-slate-900 dark:text-white', titre);
    h.id = 'restitution-titre';
    h.tabIndex = -1;
    panneau.replaceChildren(h, el('p', 'mt-1 text-sm text-slate-600 dark:text-slate-300', intro));
    hote.scrollIntoView({ block: 'start' });
    h.focus({ preventScroll: true });
  };

  /* --- 1. Écriture ------------------------------------------------------ */
  function ecrire() {
    entete(
      'Tout restituer',
      blocs.length
        ? `Écris de mémoire tout ce que tu sais de « ${fiche.titre} » : arrêts, définitions, textes, étapes… ` +
            `Le cours est masqué le temps de l’écriture. Tu te corrigeras ensuite sur ${pluriel(blocs.length, 'bloc essentiel', 'blocs essentiels')}.`
        : 'Cette fiche ne contient aucun bloc essentiel : il n’y a rien à restituer.',
    );
    if (!blocs.length) {
      const fermer = bouton('Revenir au cours', `${CLASSE_SECONDAIRE} mt-4`);
      fermer.addEventListener('click', options.onfermer);
      panneau.appendChild(fermer);
      return;
    }
    const etiquette = el('label', 'mt-4 block text-sm font-medium text-slate-800 dark:text-slate-200', 'Ce dont tu te souviens');
    etiquette.htmlFor = 'restitution-texte';
    const zone = el(
      'textarea',
      'mt-1.5 block min-h-64 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base leading-relaxed ' +
        'text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none ' +
        'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-indigo-900',
    );
    zone.id = 'restitution-texte';
    zone.value = brouillon;
    zone.spellcheck = true;
    const actions = el('div', 'mt-4 flex flex-wrap items-center gap-2');
    const corriger = bouton('Me corriger', CLASSE_PRINCIPAL);
    const annuler = bouton('Annuler', CLASSE_SECONDAIRE);
    const majCorriger = () => (corriger.disabled = !zone.value.trim());
    majCorriger();
    zone.addEventListener('input', () => {
      brouillon = zone.value;
      majCorriger();
    });
    corriger.addEventListener('click', () => corrigerManuellement(zone.value.trim()));
    annuler.addEventListener('click', options.onfermer);
    actions.append(corriger, annuler);
    panneau.append(etiquette, zone, actions);
    zone.focus({ preventScroll: true });
  }

  /* --- 2. Correction ---------------------------------------------------- */
  function corrigerManuellement(texte: string) {
    entete(
      'Correction',
      'Voici les blocs essentiels de la fiche, réponse comprise. Coche ceux que tu avais restitués — ' +
        'l’idée suffit, pas besoin du mot à mot.',
    );

    const relire = el('details', 'mt-4 rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900');
    relire.open = true;
    const resume = el(
      'summary',
      'flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-slate-800 dark:text-slate-200',
      `Ce que tu as écrit (${pluriel(texte.split(/\s+/).filter(Boolean).length, 'mot')})`,
    );
    const ecrit = el('p', 'max-h-64 overflow-y-auto border-t border-slate-200 px-3 py-2 text-sm whitespace-pre-wrap dark:border-slate-800', texte);
    relire.append(resume, ecrit);
    panneau.appendChild(relire);

    // Correction par l'IA : bouton ajouté seulement si une clé est présente.
    const zoneIa = el('div', 'mt-4 hidden');
    const synthese = el('p', 'mt-3 hidden rounded-lg bg-white px-3 py-2 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-200');
    synthese.setAttribute('aria-live', 'polite');
    panneau.append(zoneIa, synthese);

    const cases = new Map<string, HTMLInputElement>();
    const remarques = new Map<string, HTMLElement>();
    const liste = el('div', 'cours-v2 mt-2');
    for (const bloc of blocs) {
      const carte = rendreBloc(bloc);
      const remarque = el('p', 'mt-3 hidden rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/50 dark:text-amber-100');
      const etiquette = el(
        'label',
        'mt-3 flex min-h-11 cursor-pointer items-center gap-3 border-t border-slate-200 pt-3 text-sm font-medium dark:border-slate-700',
      );
      const caseACocher = el('input', 'h-5 w-5 flex-none accent-indigo-700');
      caseACocher.type = 'checkbox';
      etiquette.append(caseACocher, document.createTextNode('Je l’avais restitué'));
      carte.append(remarque, etiquette);
      liste.appendChild(carte);
      cases.set(bloc.id, caseACocher);
      remarques.set(bloc.id, remarque);
    }
    panneau.appendChild(liste);

    let source: 'auto' | 'ia' = 'auto';
    let correctionIa: CorrectionIa | null = null;

    const actions = el('div', 'mt-4 flex flex-wrap items-center gap-2');
    const valider = bouton('', CLASSE_PRINCIPAL);
    const majValider = () => {
      const cochees = [...cases.values()].filter((c) => c.checked).length;
      valider.textContent = `Valider la correction (${cochees} / ${blocs.length})`;
    };
    for (const c of cases.values()) c.addEventListener('change', majValider);
    majValider();
    const reprendre = bouton('Reprendre l’écriture', CLASSE_SECONDAIRE);
    reprendre.addEventListener('click', ecrire);
    actions.append(valider, reprendre);
    panneau.appendChild(actions);

    void (async () => {
      let presente = false;
      try {
        presente = await cleIaPresente();
      } catch {
        presente = false; // module IA indisponible : la correction manuelle suffit
      }
      if (!presente) return;
      const demander = bouton('Faire corriger par l’IA', CLASSE_SECONDAIRE);
      const avertissement = el(
        'p',
        'mt-1.5 text-xs text-slate-600 dark:text-slate-400',
        'Ton texte et le contenu de la fiche sont envoyés à Anthropic pour la correction. Tu pourras modifier les cases avant de valider.',
      );
      zoneIa.append(demander, avertissement);
      zoneIa.classList.remove('hidden');
      demander.addEventListener('click', async () => {
        demander.disabled = true;
        demander.textContent = 'Correction en cours…';
        try {
          correctionIa = await corrigerRestitution(
            {
              titre: fiche.titre,
              blocs: blocs.map((b) => ({ id: b.id, type: b.type, nom: b.nom, texte: texteBrut(b) })),
            },
            texte,
          );
          source = 'ia';
          const sus = new Set(correctionIa.blocsSus);
          for (const [id, c] of cases) c.checked = sus.has(id);
          for (const r of remarques.values()) r.classList.add('hidden');
          for (const r of correctionIa.remarques) {
            const zone = remarques.get(r.blocId);
            if (!zone) continue;
            zone.textContent = `IA · ${LIBELLE_STATUT[r.statut] ?? r.statut} : ${r.explication}`;
            zone.classList.remove('hidden');
          }
          synthese.textContent = `Correction de l’IA : ${correctionIa.synthese} Vérifie les cases, puis valide.`;
          synthese.classList.remove('hidden');
          majValider();
          demander.textContent = 'Corrigé par l’IA';
        } catch (erreur) {
          notifier(`La correction par l’IA n’a pas abouti : ${(erreur as Error).message}`);
          demander.disabled = false;
          demander.textContent = 'Faire corriger par l’IA';
        }
      });
    })();

    valider.addEventListener('click', async () => {
      valider.disabled = true;
      reprendre.disabled = true;
      const resultats = blocs.map((b) => ({ blocId: b.id, su: cases.get(b.id)!.checked }));
      const blocsSus = resultats.filter((r) => r.su).map((r) => r.blocId);
      const complete = blocsSus.length === blocs.length;
      try {
        await ajouterRestitution({
          ficheId: fiche.id,
          matiere: fiche.matiere,
          le: new Date().toISOString(),
          texte,
          blocsSus,
          blocsTotal: blocs.map((b) => b.id),
          complete,
          correction: source,
          ...(correctionIa
            ? {
                retourIa: [
                  correctionIa.synthese,
                  ...correctionIa.remarques.map((r) => `${r.blocId} (${r.statut}) : ${r.explication}`),
                ].join('\n'),
              }
            : {}),
        });
      } catch (erreur) {
        notifier(`Restitution non enregistrée : ${(erreur as Error).message}`);
      }
      // Le calendrier des blocs vient d'un autre module : un échec ne doit pas
      // priver la personne de son bilan.
      let prochain: string | null = null;
      try {
        await options.avantEnregistrement?.();
        const retour = await enregistrerTestFiche(
          { ficheId: fiche.id, matiere: fiche.matiere },
          resultats,
          source === 'ia' ? 'ia' : 'restitution',
        );
        prochain = retour.prochainRappel;
      } catch (erreur) {
        notifier(`Calendrier des rappels non mis à jour : ${(erreur as Error).message}`);
      }
      if (complete) {
        try {
          const gain = await gagnerXp(XP_RESTITUTION_COMPLETE);
          notifier(`+${gain.xpGagne} XP — séance terminée`, 'succes');
          for (const badge of gain.nouveauxBadges) notifier(`${badge.icone} Succès : ${badge.nom}`, 'badge');
          if (gain.monteeDeNiveau) notifier(`🎉 Niveau ${gain.niveau.niveau} !`, 'succes');
        } catch {
          /* l'XP est un bonus : son échec ne change rien au bilan */
        }
      }
      bilan(resultats, prochain);
    });
  }

  /* --- 3. Bilan --------------------------------------------------------- */
  function bilan(resultats: { blocId: string; su: boolean }[], prochain: string | null) {
    const sus = resultats.filter((r) => r.su).length;
    const manquants = blocs.filter((b) => !resultats.find((r) => r.blocId === b.id)?.su);
    const rappel = prochain ? ` Prochain rappel : ${formaterJour(prochain)}.` : '';
    if (!manquants.length) {
      entete('Séance terminée', `Tu as restitué les ${blocs.length} blocs essentiels de la fiche.${rappel}`);
    } else {
      entete(
        `${sus} / ${blocs.length} blocs restitués`,
        `Il te manquait ${pluriel(manquants.length, 'bloc', 'blocs')}. Relis-les, puis recommence quand tu veux : ` +
          `la séance de cette fiche se termine quand tout y est.${rappel}`,
      );
      const liste = el('ul', 'mt-3 list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-200');
      for (const b of manquants) liste.appendChild(el('li', '', nomBloc(b)));
      panneau.appendChild(liste);
    }
    const actions = el('div', 'mt-4 flex flex-wrap items-center gap-2');
    const revenir = bouton(manquants.length ? 'Relire le cours' : 'Revenir au cours', CLASSE_PRINCIPAL);
    revenir.addEventListener('click', options.onfermer);
    actions.appendChild(revenir);
    if (manquants.length) {
      const encore = bouton('Recommencer la restitution', CLASSE_SECONDAIRE);
      encore.addEventListener('click', () => {
        brouillon = '';
        ecrire();
      });
      actions.appendChild(encore);
    }
    panneau.appendChild(actions);
  }

  ecrire();
}

/** « jeudi 3 décembre » à partir de AAAA-MM-JJ (midi : à l'abri des fuseaux). */
export function formaterJour(jour: string): string {
  return new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
