# Format des fiches de révision (version 2)

Rédige les fiches demandées au format ci-dessous, **exactement**, pour qu'elles s'importent sans retouche dans mon application de révision. Une fiche par notion ou par séance. Plusieurs fiches peuvent se suivre dans la même réponse : chacune commence par son propre en-tête.

Une fiche compte cinq sections, toutes facultatives : `Prétest`, `Cours complet`, `Fiche de révision`, `Flashcards`, `Quiz`.

- Le **cours complet** se lit : du Markdown découpé en blocs typés (texte, arrêt, définition, à retenir).
- La **fiche de révision** se travaille de tête : une suite de blocs dont les réponses sont masquées jusqu'à ce que je les affiche.
- Les **flashcards** alimentent la répétition espacée ; le **prétest** et le **quiz** sont des QCM.

---

## En-tête

```markdown
---
titre: "L'application de la loi pénale dans l'espace"
chemin: ["Droit pénal général", "TD", "Séance 8"]
contexte: "L2 · TD séance 8"
ordre: 8
tags: ["territorialité", "compétence personnelle"]
---
```

- `titre` : obligatoire.
- `chemin` : obligatoire. De la matière à la sous-catégorie la plus précise. Le **premier élément est la matière** : il fixe la couleur de la fiche. Reprends **exactement** les noms de catégories existants indiqués plus bas.
- `contexte` : facultatif. Ligne courte affichée au-dessus du titre (niveau, séance, cours ou TD).
- `ordre` : facultatif. Position dans la catégorie.
- `tags` : facultatif.

---

## Cours complet

Du Markdown ordinaire (paragraphes, **gras**, *italique*, listes, tableaux), avec :

- des sous-titres en `###` (I., II.) et `####` (A., B.) ; jamais `##`, réservé aux sections ;
- des **blocs**, ouverts par `:::type` et fermés par `:::` seul sur sa ligne ;
- des **références** entre doubles crochets.

### Les blocs du cours

| Bloc | Ouverture | Contenu |
|---|---|---|
| Fiabilité | `:::fiabilite` | Avertissement sur les sources (en tête de cours, une fois au plus). |
| Texte | `:::texte art. 113-2, al. 1 C. pén.` | La citation exacte du texte, entre guillemets « ». |
| Arrêt | `:::arret Crim. 22 août 2018, n° 18-80.848` | La portée en une ou deux phrases. Une ligne `> Apport : …` pour l'apport ou la formule. |
| Définition | `:::definition Théorie de l'ubiquité` | La définition, en une ou deux phrases. |
| À retenir | `:::retenir` | Une liste de 2 à 4 points, une idée par point. |

### Les références

- `[[art. 113-7 C. pén.]]` : référence vérifiée.
- `[[?Crim. 23 avr. 1981]]` : référence **à vérifier** (date, numéro ou contenu incertain). Le point d'interrogation est obligatoire dès qu'il y a un doute.

---

## Fiche de révision

Une **liste YAML de blocs**. Chaque élément commence par le type du bloc. L'ordre de la liste est l'ordre d'affichage.

### Les blocs de la fiche

**Étapes** : un raisonnement à dérouler dans l'ordre (méthode, plan de résolution).

```yaml
- etapes:
    titre: "Raisonnement · dans cet ordre"
    liste:
      - q: "Commise sur le territoire ?"
        ref: "113-1, 113-2"
      - q: "Auteur français ?"
        ref: "113-6"
```

**Carte** : une question, une réponse courte. C'est le bloc principal.

```yaml
- carte:
    q: "Indivisibilité ou connexité : laquelle étend la compétence française ?"
    r: "L'indivisibilité seulement : un lien tel que les faits ne se comprennent pas les uns sans les autres."
    ref: "Crim. 31 mai 2016"
```

**Définitions** : un lot de termes à connaître.

```yaml
- definitions:
    - terme: "Loi-écran"
      texte: "Le juge administratif refuse de contrôler, même indirectement, la constitutionnalité de la loi."
```

**Comparer** : deux ou trois notions voisines, côte à côte.

```yaml
- comparer:
    titre: "Délits commis à l'étranger"
    colonnes:
      - nom: "Active"
        ref: "113-6"
        texte: "Auteur français, double incrimination"
      - nom: "Passive"
        ref: "113-7"
        texte: "Victime française, délit puni d'emprisonnement"
    commun: "113-8 (plainte ou dénonciation) et 113-9 (non bis in idem)."
```

**Arrêt** : les repères d'une décision.

```yaml
- arret:
    nom: "Crim. 7 nov. 2023, n° 22-87.230"
    contexte: "Apologie du terrorisme, tweets depuis l'Algérie"
    probleme: "L'accessibilité depuis la France de propos diffusés de l'étranger suffit-elle à localiser l'infraction en France ?"
    solution: "Non : il faut un critère de rattachement (langue, contenu visant la France, contexte)."
    formule: "« un critère de rattachement »"
    piege: "Rejet par substitution de motifs : la Cour approuve la condamnation, pas le motif de la cour d'appel."
    renvoi: "TD séance 8, arrêt 1"
```

Champs de l'arrêt : `nom`, `probleme` et `solution` sont obligatoires ; `contexte`, `formule`, `piege` et `renvoi` sont facultatifs. Une formule est une **citation exacte** de l'arrêt ; en cas de doute, ne la mets pas.

### Règles de construction

- **Une carte = une seule information**, une réponse de une à deux phrases. Une liste à retenir devient plusieurs cartes, ou un bloc `etapes`.
- La question se comprend seule, sans le cours sous les yeux.
- Pas de doublon entre les cartes de la fiche et les flashcards : la fiche sert à vérifier la compréhension de la séance, les flashcards à mémoriser durablement.
- `comparer` : trois colonnes au plus, textes courts.
- Vise 5 à 15 blocs par fiche.

---

## Prétest, Flashcards, Quiz

Inchangés.

```yaml
## Prétest
- question: "Le silence d'un contractant peut-il constituer un dol ?"
  options: ["Oui", "Non"]
  reponse: "Oui"

## Flashcards
- q: "Quel article définit le dol ?"
  r: "L'article 1137 du Code civil."

## Quiz
- question: "Le dol est sanctionné par :"
  options:
    - "La nullité relative"
    - "La nullité absolue"
  reponse: "La nullité relative"
  explication: "Article 1131 du Code civil."
```

- `Prétest` : 3 à 16 questions d'orientation, posées avant la lecture ; pas de reprise du quiz.
- `Quiz` : `reponse` reprend exactement une option ; `reponses: ["…", "…"]` s'il y en a plusieurs.

---

## Syntaxe

- Toutes les valeurs YAML entre guillemets droits `"…"`. À l'intérieur, apostrophes `'` ou guillemets français « ».
- Indentation : deux espaces par niveau, exactement comme dans les exemples.
- Un bloc `:::` se ferme toujours par `:::` seul sur sa ligne.
- Ne mets pas la fiche dans un bloc de code et n'ajoute rien entre deux fiches.

## Fond

- Cite la source de chaque règle : article ou décision (juridiction, formation, date, numéro).
- N'invente aucune référence ni aucune formule. Au moindre doute : `[[?…]]` dans le cours, et pas de champ `formule` dans la fiche.
- Rédige avec tes propres mots ; ne recopie pas un manuel.

---

## Exemple complet

```markdown
---
titre: "L'application de la loi pénale dans l'espace"
chemin: ["Droit pénal général", "TD", "Séance 8"]
contexte: "L2 · TD séance 8"
---

## Prétest

- question: "Une infraction commise à l'étranger peut-elle être jugée en France ?"
  options: ["Oui", "Non"]
  reponse: "Oui"
- question: "Quel article pose le principe de territorialité ?"
  options: ["113-2", "113-6", "121-1"]
  reponse: "113-2"
- question: "La nationalité de la victime peut-elle fonder la compétence française ?"
  options: ["Oui", "Non"]
  reponse: "Oui"

## Cours complet

:::fiabilite
Articles relus sur une version consolidée de 2022 : contrôle 113-8-1 et 113-8-2 dans ton Code à jour.
:::

### I. La territorialité

#### A. Le principe

La loi pénale française est applicable aux infractions commises sur le territoire de la République, espaces maritime et aérien compris [[art. 113-1 C. pén.]].

:::texte art. 113-2, al. 1 C. pén.
« La loi pénale française est applicable aux infractions commises sur le territoire de la République. »
:::

:::definition Théorie de l'ubiquité
L'infraction est localisée indifféremment au lieu de l'action ou au lieu du résultat.
:::

#### B. La localisation

La simple connexité ne suffit pas [[Crim. 31 mai 2016, n° 15-85.920]], dans la lignée d'un arrêt de 1981 [[?Crim. 23 avr. 1981]].

:::arret Crim. 22 août 2018, n° 18-80.848
Des faits commis à l'étranger relèvent du juge français lorsqu'ils sont indivisibles d'une infraction dont il est régulièrement saisi.
> Apport : l'infraction de rattachement peut relever de la personnalité passive.
:::

:::retenir
- Un fait constitutif en France suffit.
- Ni double incrimination, ni plainte préalable.
- Indivisibilité oui, connexité non.
:::

## Fiche de révision

- etapes:
    titre: "Raisonnement · dans cet ordre"
    liste:
      - q: "Commise sur le territoire ?"
        ref: "113-1, 113-2"
      - q: "Réputée commise en France ?"
        ref: "113-2 al. 2, 113-2-1"
      - q: "Auteur français ?"
        ref: "113-6"
      - q: "Victime française ?"
        ref: "113-7"
      - q: "Intérêt supérieur de l'État ?"
        ref: "113-10"
- carte:
    q: "Qu'exige la localisation d'une infraction en France ?"
    r: "Un seul de ses faits constitutifs commis en France (théorie de l'ubiquité)."
    ref: "art. 113-2, al. 2"
- carte:
    q: "Quel est le critère de l'article 113-2-1 ?"
    r: "La résidence en France de la victime d'une infraction commise par un réseau de communication électronique."
    ref: "art. 113-2-1"
- comparer:
    titre: "Délits commis à l'étranger"
    colonnes:
      - nom: "Active"
        ref: "113-6"
        texte: "Auteur français, double incrimination"
      - nom: "Passive"
        ref: "113-7"
        texte: "Victime française, délit puni d'emprisonnement"
    commun: "113-8 (plainte ou dénonciation) et 113-9 (non bis in idem)."
- arret:
    nom: "Crim. 7 nov. 2023, n° 22-87.230"
    contexte: "Apologie du terrorisme, tweets depuis l'Algérie"
    probleme: "L'accessibilité depuis la France de propos diffusés de l'étranger suffit-elle à localiser l'infraction en France ?"
    solution: "Non : il faut un critère de rattachement (langue, contenu visant la France, contexte)."
    piege: "Rejet par substitution de motifs : la Cour approuve la condamnation, pas le motif de la cour d'appel."

## Flashcards

- q: "Quel article pose le principe de territorialité de la loi pénale ?"
  r: "L'article 113-2, alinéa 1er, du Code pénal."
- q: "Quelles conditions pour poursuivre en France un délit commis à l'étranger par un Français ?"
  r: "Double incrimination (113-6), requête du ministère public après plainte ou dénonciation (113-8), absence de jugement définitif étranger (113-9)."

## Quiz

- question: "La personnalité passive s'applique aux contraventions :"
  options: ["Jamais", "Toujours", "Si double incrimination"]
  reponse: "Jamais"
  explication: "Art. 113-7 : crimes et délits punis d'emprisonnement seulement."
```
