/**
 * Correction par l'IA — CONTRAT D'INTERFACE.
 *
 * Appel direct de l'API Claude depuis le navigateur (site statique, sans
 * serveur), avec la clé de l'utilisateur stockée chiffrée sur l'appareil
 * comme le jeton GitHub. Modèle : claude-opus-5-5. Le contenu de la fiche et
 * le texte restitué sont envoyés à Anthropic : l'interface le dit avant la
 * première utilisation.
 */

export interface CorrectionIa {
  /** Identifiants des blocs essentiels jugés restitués. */
  blocsSus: string[];
  /** Blocs manquants ou faux, avec une phrase d'explication chacun. */
  remarques: { blocId: string; statut: 'manquant' | 'faux' | 'incomplet'; explication: string }[];
  /** Synthèse courte, en français. */
  synthese: string;
}

/** Vrai si une clé est enregistrée sur cet appareil. */
export async function cleIaPresente(): Promise<boolean> {
  throw new Error('à implémenter');
}

/** Enregistre (chiffrée) ou efface (null) la clé d'API sur cet appareil. */
export async function enregistrerCleIa(_cle: string | null): Promise<void> {
  throw new Error('à implémenter');
}

/**
 * Corrige une restitution libre : compare le texte aux blocs essentiels de la
 * fiche. « blocs » : id, type, nom et texte brut de chaque bloc.
 */
export async function corrigerRestitution(
  _fiche: { titre: string; blocs: { id: string; type: string; nom: string | null; texte: string }[] },
  _texte: string,
): Promise<CorrectionIa> {
  throw new Error('à implémenter');
}
