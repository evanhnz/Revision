<script lang="ts">
  /**
   * Éditeur d'une fiche : l'en-tête et les trois sections, en onglets, plus la
   * source complète. Ce qui est enregistré est exactement le format standard,
   * celui qu'on peut aussi importer ou déposer à la main.
   */
  import {
    analyser,
    ecrire,
    libelleChemin,
    nomTelechargement,
    telecharger,
    type FicheSource,
    type Question,
    type Terme,
  } from '../../lib/editeur/modele';
  import { questionsEnYaml } from '../../../scripts/lib/fiche.mjs';
  import { rendreHtml, rendreHtmlEnLigne } from '../../../scripts/lib/markdown.mjs';
  import { construireIndexGlossaire } from '../../../scripts/lib/glossaire.mjs';
  import { rendreCours } from '../../lib/cours';
  import type { SegmentCours } from '../../lib/contenu';
  import ListeQuestions from './ListeQuestions.svelte';
  import { BOUTON, BOUTON_DANGER, BOUTON_SECONDAIRE, CHAMP, CHAMP_CODE } from './styles';

  interface Props {
    fiche: FicheSource | null;
    cheminInitial: string[];
    chemins: string[][];
    glossaire: Terme[];
    enregistrement: boolean;
    onenregistrer: (texte: string, message: string) => void;
    onsupprimer: () => void;
    onsale: (sale: boolean) => void;
  }
  let { fiche, cheminInitial, chemins, glossaire, enregistrement, onenregistrer, onsupprimer, onsale }: Props =
    $props();

  type Onglet = 'cours' | 'questions' | 'pretest' | 'source';

  // --- État initial, tiré de la source -------------------------------------
  const depart = fiche?.analyse;
  const lisible = !fiche || Boolean(depart?.meta && !depart.erreurs.length);
  const copieQuestions = (l: Question[]) =>
    l.map((q) => ({ ...q, options: [...q.options], bonnes: [...q.bonnes], explication: q.explication ?? '' }));

  let titre = $state(depart?.meta?.titre ?? '');
  let chemin = $state<string[]>(depart?.meta?.chemin ?? cheminInitial);
  let ordre = $state<string>(depart?.meta && depart.meta.ordre !== 999 ? String(depart.meta.ordre) : '');
  let tags = $state((depart?.meta?.tags ?? []).join(', '));
  let contexte = $state(depart?.meta?.contexte ?? '');
  let cours = $state(depart?.brut.cours ?? '');
  let questions = $state(depart?.brut.questions ?? '');
  let pretest = $state<Question[]>(copieQuestions(depart?.pretest ?? []));

  // Une fiche illisible (importée à la main avec une erreur) s'ouvre sur sa
  // source : les formulaires ne peuvent pas représenter ce qu'ils ne lisent pas.
  let onglet = $state<Onglet>(lisible ? 'cours' : 'source');
  let source = $state(lisible ? '' : (fiche?.texte ?? ''));
  let erreurSource = $state('');
  let apercu = $state(false);

  // --- Sérialisation --------------------------------------------------------
  /** Retire les propositions vides en recalant les indices des bonnes réponses. */
  function nettoyerQuestions(liste: Question[]): Question[] {
    return liste
      .filter((q) => q.question.trim() || q.options.some((o) => o.trim()))
      .map((q) => {
        const garder = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
        return {
          question: q.question.trim(),
          options: garder.map((x) => x.o),
          bonnes: garder.map((x, k) => (q.bonnes.includes(x.i) ? k : -1)).filter((k) => k >= 0),
          explication: q.explication?.trim() || undefined,
        };
      });
  }

  function texteFormulaire(): string {
    const ordreNum = Number.parseInt(ordre, 10);
    return ecrire(
      {
        titre: titre.trim(),
        chemin,
        contexte: contexte.trim() || undefined,
        ordre: Number.isFinite(ordreNum) ? ordreNum : 999,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      },
      {
        cours,
        questions,
        pretest: questionsEnYaml(nettoyerQuestions(pretest)),
      },
    );
  }

  const texte = $derived(onglet === 'source' ? source : texteFormulaire());
  const analyse = $derived(analyser(texte));
  const erreursFormulaire = $derived.by(() => {
    if (onglet === 'source') return [];
    const e: string[] = [];
    if (!titre.trim()) e.push('Le titre est obligatoire.');
    if (!chemin.length) e.push('Choisissez une catégorie.');
    nettoyerQuestions(pretest).forEach((q, i) => {
      if (q.options.length < 2) e.push(`Prétest, question ${i + 1} : au moins deux propositions.`);
      else if (!q.bonnes.length) e.push(`Prétest, question ${i + 1} : cochez la bonne réponse.`);
    });
    return e;
  });
  // Les erreurs du formulaire sont plus parlantes ; celles de l'analyse
  // couvrent la source et ce que le formulaire ne vérifie pas.
  const erreurs = $derived(erreursFormulaire.length ? erreursFormulaire : analyse.erreurs);

  // Référence de comparaison : la fiche telle qu'ouverte (ou le formulaire vide).
  const texteInitial = fiche && !lisible ? fiche.texte : texteFormulaire();
  const sale = $derived(texte !== texteInitial);
  $effect(() => onsale(sale));

  // --- Bascule formulaire ↔ source -------------------------------------------
  function choisir(nouvel: Onglet) {
    if (nouvel === onglet) return;
    if (nouvel === 'source') {
      source = texteFormulaire();
      erreurSource = '';
      onglet = 'source';
      return;
    }
    if (onglet === 'source') {
      const a = analyser(source);
      if (!a.meta || a.erreurs.length) {
        erreurSource = 'Corrigez la source avant de revenir aux formulaires : ' + (a.erreurs[0] ?? 'en-tête illisible.');
        return;
      }
      titre = a.meta.titre;
      chemin = a.meta.chemin;
      ordre = a.meta.ordre !== 999 ? String(a.meta.ordre) : '';
      tags = a.meta.tags.join(', ');
      contexte = a.meta.contexte ?? '';
      cours = a.brut.cours;
      questions = a.brut.questions;
      pretest = copieQuestions(a.pretest);
      erreurSource = '';
    }
    onglet = nouvel;
  }

  // --- Aperçu Markdown, avec le glossaire souligné ---------------------------
  const indexGlossaire = $derived(construireIndexGlossaire(glossaire, { longueurMinimale: 3 }));
  function rendu(markdown: string): string {
    try {
      return rendreHtml(markdown, indexGlossaire, {}) || '<p class="text-slate-400">Rien à afficher.</p>';
    } catch (e) {
      return `<p class="text-red-600">Aperçu impossible : ${e instanceof Error ? e.message : e}</p>`;
    }
  }

  /**
   * Aperçu du cours tel que la fiche l'affichera : les blocs de l'analyse sont
   * rendus ici comme le build les rend, puis confiés au même affichage.
   */
  function segmentsApercu(): SegmentCours[] {
    const enLigne = (t: string) => rendreHtmlEnLigne(t, indexGlossaire, {});
    return analyse.cours.segments.map((s: any, i: number) =>
      s.type === 'md'
        ? { type: 'md', html: rendreHtml(s.md, indexGlossaire, {}) }
        : {
            type: 'bloc',
            bloc: {
              id: `apercu-${i}`,
              type: s.bloc.type,
              nom: s.bloc.nom,
              essentiel: s.bloc.essentiel,
              champs: Object.fromEntries(
                Object.entries(s.bloc.champs as Record<string, string | string[]>).map(([k, v]) => [
                  k,
                  Array.isArray(v) ? v.map(enLigne) : k === 'texte' && s.bloc.type === 'fiabilite' ? rendreHtml(v, indexGlossaire, {}) : enLigne(v),
                ]),
              ),
              liste: s.bloc.liste.map((el: any) =>
                typeof el === 'string' ? enLigne(el) : { critere: enLigne(el.critere), valeurs: el.valeurs.map(enLigne) },
              ),
            },
          },
    );
  }
  function apercuCours(noeud: HTMLElement) {
    $effect(() => {
      try {
        rendreCours(noeud, segmentsApercu(), { vue: 'complet', tester: false });
      } catch (e) {
        noeud.textContent = `Aperçu impossible : ${e instanceof Error ? e.message : e}`;
      }
    });
  }

  // --- Catégorie ---------------------------------------------------------
  const cleChemin = (c: string[]) => JSON.stringify(c);
  const options = $derived.by(() => {
    const liste = chemins.map(cleChemin);
    if (chemin.length && !liste.includes(cleChemin(chemin))) liste.unshift(cleChemin(chemin));
    return liste;
  });

  function enregistrer() {
    if (erreurs.length) return;
    onenregistrer(texte, fiche ? `Modifie une fiche` : `Ajoute une fiche`);
  }

  function exporter() {
    telecharger(nomTelechargement(analyse.meta?.titre ?? titre), texte);
  }

  function raccourcis(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      enregistrer();
    }
  }

  const onglets: { id: Onglet; libelle: string; compte?: () => number }[] = [
    { id: 'pretest', libelle: 'Prétest', compte: () => nettoyerQuestions(pretest).length },
    { id: 'cours', libelle: 'Cours complet', compte: () => analyse.cours.blocs.filter((b: any) => b.essentiel).length },
    { id: 'questions', libelle: 'Questions', compte: () => analyse.questions.length },
    { id: 'source', libelle: 'Source .md' },
  ];
</script>

<svelte:window onkeydown={raccourcis} />

<div class="space-y-5">
  <!-- En-tête de la fiche -->
  {#if onglet !== 'source'}
    <div class="grid gap-3 sm:grid-cols-[1fr_120px]">
      <label class="block">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Titre</span>
        <input type="text" class="{CHAMP} text-base font-semibold" bind:value={titre} placeholder="Ex. : Les vices du consentement" />
      </label>
      <label class="block">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Ordre</span>
        <input type="number" class={CHAMP} bind:value={ordre} placeholder="auto" />
      </label>
      <label class="block">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Catégorie</span>
        <select
          class={CHAMP}
          value={cleChemin(chemin)}
          onchange={(e) => (chemin = JSON.parse((e.currentTarget as HTMLSelectElement).value))}
        >
          {#if !chemin.length}<option value="[]" disabled>Choisir une catégorie…</option>{/if}
          {#each options as o (o)}
            <option value={o}>{libelleChemin(JSON.parse(o))}</option>
          {/each}
        </select>
      </label>
      <label class="block">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Mots-clés</span>
        <input type="text" class={CHAMP} bind:value={tags} placeholder="dol, nullité" />
      </label>
      <label class="block sm:col-span-2">
        <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Contexte (facultatif)</span>
        <input type="text" class={CHAMP} bind:value={contexte} placeholder="L2 · Séance 3" />
      </label>
    </div>
  {/if}

  <!-- Onglets -->
  <div class="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800" role="tablist">
    {#each onglets as o (o.id)}
      <button
        type="button"
        role="tab"
        aria-selected={onglet === o.id}
        class="-mb-px rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium transition {onglet === o.id
          ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
          : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}"
        onclick={() => choisir(o.id)}
      >
        {o.libelle}{#if o.compte && onglet !== 'source'}<span class="ml-1 text-xs text-slate-400">({o.compte()})</span>{/if}
      </button>
    {/each}
  </div>

  {#if erreurSource}
    <p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{erreurSource}</p>
  {/if}

  <!-- Contenu de l'onglet -->
  {#if onglet === 'cours'}
    <div>
      <div class="mb-2 flex items-center gap-2">
        <p class="flex-1 text-xs text-slate-500 dark:text-slate-400">
          Markdown pour l'explication (<code>### Partie</code>, <code>#### Sous-partie</code>, <code>**gras**</code>),
          blocs <code>:::arret</code>, <code>:::definition</code>, <code>:::texte</code>, <code>:::etapes</code>,
          <code>:::comparer</code>, <code>:::retenir</code> pour l'essentiel, références <code>[[art. 1137 C. civ.]]</code>
          ou <code>[[?à vérifier]]</code>. Voir la notice (Importer → Copier la notice).
        </p>
        <button type="button" class={BOUTON_SECONDAIRE} onclick={() => (apercu = !apercu)}>
          {apercu ? 'Écrire' : 'Aperçu'}
        </button>
      </div>
      {#if apercu}
        <div class="cours-v2 min-h-64 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div use:apercuCours></div>
        </div>
      {:else}
        <textarea class={CHAMP_CODE} rows="26" bind:value={cours} placeholder={':::arret\nnom: "Morsang-sur-Orge"\njuridiction: "CE, Ass."\ndate: "27 octobre 1995"\nportee: "…"\n:::'}></textarea>
      {/if}
    </div>
  {:else if onglet === 'questions'}
    <div>
      <p class="mb-2 text-xs text-slate-500 dark:text-slate-400">
        Le vivier de questions. Chacune vise un bloc du cours par son nom (<code>sur:</code>) ; chaque bloc essentiel
        doit en avoir au moins une. Question ouverte : <code>q</code> et <code>r</code>. QCM : <code>q</code>,
        <code>options</code>, <code>reponse</code>, <code>explication</code>.
      </p>
      <textarea class={CHAMP_CODE} rows="26" bind:value={questions} spellcheck="false" placeholder={'- sur: "Morsang-sur-Orge"\n  q: "…"\n  r: "…"'}></textarea>
    </div>
  {:else if onglet === 'pretest'}
    <ListeQuestions bind:questions={pretest} nature="pretest" />
  {:else}
    <div>
      <p class="mb-2 text-xs text-slate-500 dark:text-slate-400">
        La fiche entière, au format standard : c'est ce qui est enregistré, exporté et importé.
        Vous pouvez la modifier ou la remplacer directement.
      </p>
      <textarea class={CHAMP_CODE} rows="28" bind:value={source} spellcheck="false"></textarea>
    </div>
  {/if}

  <!-- Contrôle et enregistrement -->
  {#if erreurs.length}
    <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" role="alert">
      <p class="font-semibold">À corriger avant d'enregistrer :</p>
      <ul class="mt-1 list-disc pl-5">{#each erreurs as e (e)}<li>{e}</li>{/each}</ul>
    </div>
  {:else if analyse.avertissements.length}
    <div class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <ul class="list-disc pl-5">{#each analyse.avertissements as a (a)}<li>{a}</li>{/each}</ul>
    </div>
  {/if}

  <div class="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white/90 px-1 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
    <button type="button" class={BOUTON} disabled={Boolean(erreurs.length) || enregistrement || (!sale && Boolean(fiche))} onclick={enregistrer}>
      {enregistrement ? 'Enregistrement…' : fiche ? 'Enregistrer' : 'Créer la fiche'}
    </button>
    <span class="text-xs text-slate-400">{sale ? 'Modifications non enregistrées' : fiche ? 'À jour' : ''} · Ctrl+S</span>
    <span class="flex-1"></span>
    <button type="button" class={BOUTON_SECONDAIRE} onclick={exporter} title="Télécharger la fiche au format .md">Exporter .md</button>
    {#if fiche}
      <button type="button" class={BOUTON_DANGER} disabled={enregistrement} onclick={onsupprimer}>Supprimer</button>
    {/if}
  </div>
</div>
