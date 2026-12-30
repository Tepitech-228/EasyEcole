function arrondirMontant(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculerRetenuePrestataire(
  totalBrut: number,
  nifOtr: string | null | undefined
): { taux: number; montant: number } {
  const taux = nifOtr && nifOtr.trim() ? 0.05 : 0.20;
  return { taux, montant: arrondirMontant(totalBrut * taux) };
}
