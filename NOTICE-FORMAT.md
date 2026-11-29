# Format des fiches de révision

Rédige les fiches demandées au format ci-dessous, **exactement**, pour qu'elles s'importent sans retouche dans mon application de révision. Plusieurs fiches peuvent se suivre dans la même réponse : chacune commence par son propre en-tête.

## Méthode de travail

1. **Découpage, avec moi d'abord.** Avant de rédiger quoi que ce soit, propose-moi un plan de découpage et **attends ma validation** :
   - la liste des fiches envisagées, chacune avec son `titre` et son `chemin` ;
   - pour chacune, les blocs essentiels prévus (arrêts, définitions, textes…), en une ligne ;
   - les points où tu hésites (une notion à scinder ou à regrouper, une catégorie à créer).

   Le découpage suit **ma structure** — plan du cours, séances de TD, arborescence existante — et non un critère de longueur. Une grande notion devient une catégorie qui regroupe plusieurs fiches. Ne rédige les fiches qu'une fois le plan validé, éventuellement corrigé par moi.
2. **Source.** Travaille à partir du cours, de la plaquette de TD ou des documents que je te fournis. Ce qu'ils ne contiennent pas (date, numéro de pourvoi, formule d'un arrêt), ne le complète pas de mémoire sans le signaler : `[[?…]]` dans le texte, et pas de champ `formule`.
3. **Cours complet.** Explique avec tes mots, puis **mets dans un bloc tout ce qui est à savoir par cœur** : chaque arrêt, chaque définition, chaque article cité, chaque raisonnement à dérouler, chaque comparaison, chaque liste à retenir. Ce qui n'est pas dans un bloc ne sera jamais interrogé.
4. **Questions.** Écris le vivier : **au moins deux questions par bloc essentiel**, sous des angles différents (définir, justifier, appliquer à un cas, distinguer d'une notion voisine), plus quelques questions qui relient deux blocs.
5. **Prétest** (facultatif) : 3 à 16 QCM d'orientation, posés avant la lecture.
6. **Relis-toi avec la liste de contrôle** en fin de notice avant de répondre.

Si je te demande directement les fiches en te donnant moi-même le découpage, passe l'étape 1.

## Comment l'application utilise la fiche

- Le **cours complet** se lit en entier, ou en vue **Essentiel** : seuls les blocs à apprendre par cœur restent affichés. En mode **Me tester**, leurs réponses sont masquées.
- Chaque bloc essentiel (arrêt, définition, texte, étapes, comparaison, à retenir) est une **connaissance** que l'application fait revenir par répétition espacée. À chaque retour, elle pose une question **différente** : soit fabriquée automatiquement à partir des champs du bloc, soit tirée des **questions** que tu écris.
- Les champs des blocs doivent donc être **exacts et complets** : ce sont eux qui servent à fabriquer les questions (« quel arrêt correspond à cette formule ? », vrai ou faux, intrus, chronologie…).

Une fiche compte trois sections : `Prétest` (facultatif), `Cours complet` (obligatoire), `Questions` (obligatoire).

---

## En-tête

```markdown
---
titre: "La police administrative : notion et contrôle"
chemin: ["Droit administratif", "Police administrative"]
contexte: "L2 · Séance 3"
ordre: 3
tags: ["ordre public", "proportionnalité"]
---
```

- `titre` : obligatoire.
- `chemin` : obligatoire. De la matière à la sous-catégorie la plus précise. Le **premier élément est la matière**. Reprends **exactement** les noms de catégories existants indiqués plus bas.
- `contexte` : facultatif. Ligne courte affichée au-dessus du titre (niveau, séance).
- `ordre`, `tags` : facultatifs.

---

## Cours complet

Du Markdown ordinaire pour l'explication (paragraphes, **gras**, *italique*, listes, tableaux), avec :

- des sous-titres `###` (I., II.) et `####` (A., B.) ; jamais `##`, réservé aux sections ;
- des **blocs**, ouverts par `:::type` et fermés par `:::` seul sur sa ligne. À l'intérieur, une ligne par champ, sous la forme `champ: "valeur"` ;
- des **références** entre doubles crochets : `[[art. 113-7 C. pén.]]` si elle est vérifiée, `[[?Crim. 23 avr. 1981]]` en cas de doute (le `?` est obligatoire dès qu'il y a un doute).

Le texte explicatif hors blocs n'apparaît pas dans la vue Essentiel et ne sert pas aux questions : **tout ce qui est à savoir par cœur doit être dans un bloc.**

### Blocs essentiels

**Arrêt**

```
:::arret
nom: "Morsang-sur-Orge"
juridiction: "CE, Ass."
date: "27 octobre 1995"
portee: "La dignité de la personne humaine est une composante de l'ordre public, même en l'absence de circonstances locales particulières."
formule: "« le respect de la dignité de la personne humaine est une des composantes de l'ordre public »"
piege: "Ne pas confondre avec Films Lutétia, qui exige des circonstances locales."
renvoi: "TD police, zone 4, question 2"
:::
```

- Obligatoires : `nom`, `juridiction`, `date`, `portee`.
- Facultatifs : `numero` (n° de pourvoi ou de requête), `formule`, `apport`, `piege`, `renvoi`.
- `portee` : une à deux phrases, la règle posée par l'arrêt.
- `formule` : **citation exacte** de l'arrêt, entre « ». En cas de doute, ne mets pas le champ.
- `date` : en toutes lettres (« 27 octobre 1995 »). Si tu n'as que l'année, écris l'année seule.

**Définition**

```
:::definition
terme: "Police administrative"
texte: "Pouvoir d'adopter des mesures restrictives des libertés pour prévenir les troubles à l'ordre public."
:::
```

**Texte** (article cité)

```
:::texte
ref: "art. L. 2212-2 CGCT"
citation: "« La police municipale a pour objet d'assurer le bon ordre, la sûreté, la sécurité et la salubrité publiques. »"
:::
```

La citation est **exacte**. Si tu ne connais que le sens de l'article, utilise un bloc `definition` ou `retenir`, pas `texte`.

**Étapes** (raisonnement ou méthode à dérouler dans l'ordre ; `titre` obligatoire, au moins deux étapes)

```
:::etapes
titre: "Contrôler une mesure de police"
- "La mesure poursuit-elle un but d'ordre public ?"
- "La menace est-elle réelle ?"
- "La mesure est-elle nécessaire, adaptée et proportionnée ?"
:::
```

**Comparer** (deux ou trois notions voisines, critère par critère ; `titre` et `colonnes` obligatoires)

```
:::comparer
titre: "Police administrative et police judiciaire"
colonnes: ["Administrative", "Judiciaire"]
- critere: "Finalité"
  valeurs: ["Prévenir un trouble", "Réprimer une infraction déterminée"]
- critere: "Juge compétent"
  valeurs: ["Juge administratif", "Juge judiciaire"]
:::
```

Chaque ligne a autant de `valeurs` que de `colonnes`, dans le même ordre. Trois colonnes au plus.

**À retenir** (`titre` obligatoire)

```
:::retenir
titre: "Les composantes de l'ordre public"
- "Sécurité, tranquillité, salubrité publiques"
- "Moralité publique, sous condition de circonstances locales"
- "Dignité de la personne humaine"
:::
```

De 2 à 6 points, une idée par point.

### Bloc non essentiel

**Fiabilité** : avertissement sur les sources, en tête de cours, une fois au plus. Texte libre.

```
:::fiabilite
Articles relus sur une version consolidée de 2022 : contrôle les numéros dans ton Code à jour.
:::
```

### Identité d'un bloc

L'application reconnaît un bloc à son type et à son nom (`nom`, `terme`, `ref` ou `titre`). **Ne renomme pas un bloc** d'une version à l'autre de la fiche : sa progression serait perdue. Deux blocs du même type ne peuvent pas porter le même nom dans une fiche.

---

## Questions

Le **vivier** de questions écrites, en complément des questions fabriquées automatiquement. C'est ici que vont les questions qu'aucun champ ne permet de fabriquer : questions de cours, cas courts, questions « pourquoi », liens entre deux blocs.

```yaml
- sur: "Morsang-sur-Orge"
  q: "Pourquoi la dignité humaine échappe-t-elle à l'exigence de circonstances locales ?"
  r: "Parce qu'elle tient à la personne et non au contexte : son atteinte trouble l'ordre public partout."
- sur: "Morsang-sur-Orge"
  q: "Un maire peut-il interdire un spectacle dégradant en l'absence de tout risque de trouble matériel ?"
  options: ["Oui", "Non"]
  reponse: "Oui"
  explication: "Morsang-sur-Orge : la dignité est une composante de l'ordre public en elle-même."
```

- `sur` : obligatoire. Le nom du bloc concerné (`nom`, `terme`, `ref` ou `titre`), écrit exactement comme dans le cours. Pour une question qui relie plusieurs blocs : `sur: ["Benjamin", "Daudignac"]`.
- **Question ouverte** : `q` et `r` (réponse attendue, courte et complète).
- **QCM** : `q`, `options` (au moins deux), `reponse` (texte exact d'une option, ou `reponses: ["…", "…"]` s'il y en a plusieurs), `explication` (recommandée).

### Règles du vivier

- **Exhaustivité** : chaque bloc essentiel a **au moins une** question — une fiche dont un bloc essentiel n'a aucune question est **refusée** à l'import —, et **deux ou trois** sous des angles différents sont attendues.
- Une question = une seule chose à trouver. La question se comprend seule, sans le cours sous les yeux.
- Varie les angles : définir, justifier, appliquer à un cas, distinguer d'une notion voisine, citer une condition.
- QCM : une seule bonne réponse sauf mention contraire, des distracteurs plausibles, pas d'indice dans la formulation, pas de « toutes les réponses ».
- Ne recopie pas une question que l'application fabrique déjà (« quelle est la portée de… », « quel arrêt correspond à cette formule… »).

---

## Prétest (facultatif)

De 3 à 16 QCM d'orientation posés **avant** la première lecture. Se tromper est attendu. Ne reprends pas une question du vivier.

```yaml
- question: "Un maire peut-il interdire une activité pour un motif de moralité publique ?"
  options: ["Oui, toujours", "Oui, sous condition de circonstances locales", "Non, jamais"]
  reponse: "Oui, sous condition de circonstances locales"
```

---

## Syntaxe

- Valeurs entre guillemets droits `"…"`. À l'intérieur, apostrophes `'` ou guillemets français « ».
- Dans un bloc `:::`, un champ par ligne ; les listes commencent par `- ` ; deux espaces d'indentation pour les sous-champs (`valeurs:` dans `comparer`).
- Un bloc `:::` se ferme toujours par `:::` seul sur sa ligne.
- Ne mets pas la fiche dans un bloc de code et n'ajoute rien entre deux fiches.
- L'ancien format (sections `Fiche simplifiée`, `Flashcards`, `Quiz`, champs `matiere` et `fascicule`) n'est plus accepté.

## Fond

- Cite la source de chaque règle : article ou décision (juridiction, formation, date, numéro).
- N'invente aucune référence, aucune date, aucune formule. Au moindre doute : `[[?…]]` dans le texte, et pas de champ `formule` ni de bloc `texte`.
- Rédige avec tes propres mots ; ne recopie pas un manuel.

---

## Liste de contrôle (à vérifier avant de répondre)

- [ ] Le découpage suit le plan que j'ai validé.
- [ ] Chaque fiche commence par `---`, contient `titre` et `chemin`, et se ferme par `---`.
- [ ] Les sections s'intitulent exactement `## Prétest`, `## Cours complet`, `## Questions` ; aucun autre titre `##`.
- [ ] Chaque bloc `:::` est fermé par `:::` seul sur sa ligne, et a tous ses champs obligatoires.
- [ ] Aucun nom de bloc (`nom`, `terme`, `ref`, `titre`) n'est répété dans la fiche.
- [ ] Chaque bloc essentiel a au moins une question (deux ou trois de préférence) ; chaque `sur:` reprend un nom de bloc **à l'identique**.
- [ ] Chaque `reponse:` de QCM reprend exactement le texte d'une des `options`.
- [ ] Aucune référence, date, formule ou citation inventée ; tout doute est marqué `[[?…]]` ou omis.
- [ ] Toutes les valeurs sont entre guillemets droits `"…"`, sans guillemet droit à l'intérieur.
- [ ] La fiche n'est pas enveloppée dans un bloc de code.

---

## Exemple complet

```markdown
---
titre: "La police administrative : notion et contrôle"
chemin: ["Droit administratif", "Police administrative"]
contexte: "L2 · Séance 3"
---

## Prétest

- question: "Un maire peut-il interdire une activité pour un motif de moralité publique ?"
  options: ["Oui, toujours", "Oui, sous condition de circonstances locales", "Non, jamais"]
  reponse: "Oui, sous condition de circonstances locales"
- question: "Le juge contrôle-t-il la proportionnalité d'une mesure de police ?"
  options: ["Oui", "Non"]
  reponse: "Oui"
- question: "Le refus d'agir d'un maire face à un danger peut-il être illégal ?"
  options: ["Oui", "Non"]
  reponse: "Oui"

## Cours complet

### I. La notion de police administrative

La police administrative vise à **prévenir** les troubles à l'ordre public ; elle se distingue de la police judiciaire, qui réprime.

:::definition
terme: "Police administrative"
texte: "Pouvoir d'adopter des mesures restrictives des libertés pour prévenir les troubles à l'ordre public."
:::

:::comparer
titre: "Police administrative et police judiciaire"
colonnes: ["Administrative", "Judiciaire"]
- critere: "Finalité"
  valeurs: ["Prévenir un trouble", "Réprimer une infraction déterminée"]
- critere: "Juge compétent"
  valeurs: ["Juge administratif", "Juge judiciaire"]
:::

#### A. Les composantes de l'ordre public

:::texte
ref: "art. L. 2212-2 CGCT"
citation: "« La police municipale a pour objet d'assurer le bon ordre, la sûreté, la sécurité et la salubrité publiques. »"
:::

La jurisprudence a ajouté la moralité publique, sous condition de circonstances locales, puis la dignité de la personne humaine.

:::arret
nom: "Morsang-sur-Orge"
juridiction: "CE, Ass."
date: "27 octobre 1995"
portee: "La dignité de la personne humaine est une composante de l'ordre public, même en l'absence de circonstances locales particulières."
formule: "« le respect de la dignité de la personne humaine est une des composantes de l'ordre public »"
renvoi: "TD police, zone 4, question 2"
:::

:::retenir
titre: "Les composantes de l'ordre public"
- "Sécurité, tranquillité, salubrité publiques"
- "Moralité publique, sous condition de circonstances locales"
- "Dignité de la personne humaine"
:::

### II. Le contrôle du juge

:::arret
nom: "Benjamin"
juridiction: "CE"
date: "19 mai 1933"
portee: "La mesure de police doit être la moins attentatoire possible : avant d'interdire, l'autorité vérifie si d'autres mesures suffisent."
formule: "« il doit concilier l'exercice de ses pouvoirs avec le respect de la liberté de réunion »"
:::

:::etapes
titre: "Contrôler une mesure de police"
- "La mesure poursuit-elle un but d'ordre public ?"
- "La menace est-elle réelle ?"
- "La mesure est-elle nécessaire, adaptée et proportionnée ?"
:::

## Questions

- sur: "Police administrative"
  q: "Quel critère distingue la police administrative de la police judiciaire ?"
  r: "La finalité : prévenir un trouble (administrative) ou réprimer une infraction déterminée (judiciaire)."
- sur: "Police administrative et police judiciaire"
  q: "Une opération de surveillance destinée à arrêter l'auteur d'un vol déjà commis relève de quelle police ?"
  options: ["Administrative", "Judiciaire"]
  reponse: "Judiciaire"
  explication: "Elle vise une infraction déterminée : finalité répressive."
- sur: "art. L. 2212-2 CGCT"
  q: "Quelles sont les composantes traditionnelles de l'ordre public selon le CGCT ?"
  r: "Le bon ordre, la sûreté, la sécurité et la salubrité publiques."
- sur: "Morsang-sur-Orge"
  q: "Pourquoi la dignité humaine échappe-t-elle à l'exigence de circonstances locales ?"
  r: "Parce qu'elle tient à la personne et non au contexte : son atteinte trouble l'ordre public partout."
- sur: "Les composantes de l'ordre public"
  q: "Quelle composante de l'ordre public exige des circonstances locales ?"
  options: ["La dignité humaine", "La moralité publique", "La salubrité"]
  reponse: "La moralité publique"
- sur: "Benjamin"
  q: "Un maire interdit une conférence par crainte de troubles qu'un service d'ordre aurait suffi à contenir. Que décide le juge ?"
  r: "L'interdiction est illégale : elle n'est pas nécessaire, une mesure moins attentatoire suffisait."
- sur: "Contrôler une mesure de police"
  q: "Quelle est la dernière étape du contrôle d'une mesure de police ?"
  r: "Vérifier que la mesure est nécessaire, adaptée et proportionnée."
- sur: "Police administrative"
  q: "Une mesure de police administrative peut-elle être prise en l'absence de toute infraction ?"
  options: ["Oui", "Non"]
  reponse: "Oui"
  explication: "Elle est préventive : elle vise un trouble à venir, non une infraction commise."
- sur: "Police administrative et police judiciaire"
  q: "Quel juge connaît du contentieux d'une mesure de police judiciaire ?"
  r: "Le juge judiciaire."
- sur: "art. L. 2212-2 CGCT"
  q: "Quelle autorité exerce la police municipale prévue par l'article L. 2212-2 du CGCT ?"
  r: "Le maire."
- sur: "Les composantes de l'ordre public"
  q: "Citez les composantes de l'ordre public dégagées par la jurisprudence en plus de celles du CGCT."
  r: "La moralité publique (sous condition de circonstances locales) et la dignité de la personne humaine."
- sur: "Contrôler une mesure de police"
  q: "Une interdiction générale et absolue passe-t-elle en principe le contrôle de proportionnalité ?"
  options: ["Oui", "Non"]
  reponse: "Non"
  explication: "Une interdiction générale et absolue est en principe disproportionnée."
- sur: ["Benjamin", "Morsang-sur-Orge"]
  q: "Ces deux arrêts relèvent-ils du même type de contrôle ?"
  r: "Non : Benjamin porte sur la proportionnalité de la mesure, Morsang-sur-Orge sur la définition des buts d'ordre public."
```
