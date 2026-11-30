import { estFinancierementSolde } from '../../../modules/inscription/services/QuitusEligibiliteService'

describe('estFinancierementSolde', () => {
  const soldes = {
    sommeGlobale: 490000,
    resteAPayer: 0,
    resteInscriptionSession: 0,
    resteScolariteSession: 0,
  }

  it('exige que les frais d’inscription et de scolarité soient soldés', () => {
    expect(estFinancierementSolde(soldes)).toBe(true)
    expect(estFinancierementSolde({ ...soldes, resteInscriptionSession: 1 })).toBe(false)
    expect(estFinancierementSolde({ ...soldes, resteScolariteSession: 1 })).toBe(false)
  })

  it('n’ajoute pas un dossier sans frais à la file des quitus', () => {
    expect(estFinancierementSolde({ ...soldes, sommeGlobale: 0 })).toBe(false)
  })
})
