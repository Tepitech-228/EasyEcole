import type { SituationFinanciere } from "./SituationFinanciereService";

export function estFinancierementSolde(
    situation: Pick<SituationFinanciere, "sommeGlobale" | "resteAPayer" | "resteInscriptionSession" | "resteScolariteSession">,
): boolean {
    return situation.sommeGlobale > 0
        && situation.resteAPayer <= 0
        && situation.resteInscriptionSession <= 0
        && situation.resteScolariteSession <= 0;
}
