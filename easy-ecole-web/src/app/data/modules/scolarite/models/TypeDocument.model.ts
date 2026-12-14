export interface TypeDocument {
  id?: string;
  libelle: string;
  docGenTypeCode?: string;
  frais: number;
  format?: string;
  categorie?: string;
  delaiTraitement?: number;
  paiementObligatoire?: boolean;
  generationAuto?: boolean;
  actif?: boolean;
  piecesRequises?: Array<{ cle: string; libelle: string; obligatoire: boolean }>;
}

export interface TarifTypeDocument {
  id: string | number;
  libelle: string;
  frais: number;
}
