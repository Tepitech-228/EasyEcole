import { Transaction, Op } from "sequelize";
import { Echeance } from "../../../modules/inscription/models/Echeance";
import { DossierEtudiant } from "../../../modules/inscription/models/DossierEtudiant";
import { BordereauEcheance } from "../../../modules/comptabilite/models/BordereauEcheance";
import { PortefeuilleCredit } from "../../../modules/comptabilite/models/PortefeuilleCredit";
import { ImputationService } from "../../../modules/inscription/services/ImputationService";

describe("ImputationService — priorisation inscription avant scolarite", () => {
  let mockTransaction: Partial<Transaction>;
  let mockEcheances: Echeance[];
  let mockDossier: DossierEtudiant;

  beforeEach(() => {
    mockEcheances = []
    mockDossier = { id: 1, statut: 'actif' } as any

    mockTransaction = {
      LOCK: { UPDATE: 'UPDATE' } as any,
    } as any

    jest.spyOn(Echeance, 'findAll').mockImplementation(async (options: any) => {
      const where = options?.where || {}
      const type = where.type
      const statuts = where.statut || []
      const dossierId = where.dossierEtudiantId
      
      const echeances = mockEcheances.filter(e => {
        if (type && e.type !== type) return false
        if (statuts.length > 0 && !statuts.includes(e.statut)) return false
        if (dossierId) {
          if (dossierId[Op.in]) {
            if (!dossierId[Op.in].includes(e.dossierEtudiantId)) return false
          } else if (e.dossierEtudiantId !== dossierId) {
            return false
          }
        }
        return true
      })
      const order = options?.order || []
      return echeances.sort((a, b) => {
        for (const [field, direction] of order) {
          const valeurA = (a as any)[field]
          const valeurB = (b as any)[field]
          if (valeurA === valeurB) continue
          const comparaison = valeurA < valeurB ? -1 : 1
          return direction === 'DESC' ? -comparaison : comparaison
        }
        return 0
      }) as Echeance[]
    })

    jest.spyOn(Echeance, 'findByPk').mockResolvedValue(null as any)
    jest.spyOn(DossierEtudiant, 'findAll').mockResolvedValue([mockDossier] as any)
    jest.spyOn(BordereauEcheance, 'findOrCreate').mockResolvedValue([{ get: () => ({}) }] as any)
    jest.spyOn(BordereauEcheance, 'findAll').mockResolvedValue([] as any)
    jest.spyOn(PortefeuilleCredit, 'create').mockResolvedValue({ id: 1 } as any)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  function creerEcheance(overrides: Partial<Echeance> = {}): Echeance {
    const base: any = {
      id: overrides.id || Math.random(),
      dossierEtudiantId: overrides.dossierEtudiantId ?? 1,
      type: overrides.type || 'scolarite',
      numeroEcheance: overrides.numeroEcheance || 1,
      montant: overrides.montant || 10000,
      montantPaye: overrides.montantPaye || 0,
      dateLimite: overrides.dateLimite || new Date('2024-01-01'),
      statut: overrides.statut || 'impaye',
      moisConcerne: overrides.moisConcerne,
      devise: 'XAF',
      datePaiement: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: jest.fn().mockResolvedValue(true),
    }
    return base as unknown as Echeance
  }

  it("doit imputer d'abord sur les échéances d'inscription, puis sur scolarité", async () => {
    const echeanceInscription = creerEcheance({
      id: 10,
      type: 'inscription',
      numeroEcheance: 1,
      montant: 50000,
      montantPaye: 0,
      statut: 'impaye',
    })

    const echeanceScolarite1 = creerEcheance({
      id: 20,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 60000,
      montantPaye: 0,
      statut: 'impaye',
    })

    const echeanceScolarite2 = creerEcheance({
      id: 30,
      type: 'scolarite',
      numeroEcheance: 2,
      montant: 60000,
      montantPaye: 0,
      statut: 'impaye',
    })

    mockEcheances = [echeanceScolarite1, echeanceInscription, echeanceScolarite2]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      170000,
      mockTransaction as Transaction
    )

    expect(resultat.lignes[0].echeanceId).toBe(10)
    expect(resultat.lignes[0].statutApres).toBe('paye')
    expect(resultat.lignes[1].echeanceId).toBe(20)
    expect(resultat.lignes[1].statutApres).toBe('paye')
    expect(resultat.lignes[2].echeanceId).toBe(30)
    expect(resultat.lignes[2].statutApres).toBe('paye')
    expect(resultat.surplus).toBeCloseTo(0, 2)
  })

  it("does not allow a tuition payment type to skip unpaid inscription", async () => {
    const inscription = creerEcheance({
      id: 11,
      type: 'inscription',
      montant: 40000,
    })
    const octobre = creerEcheance({
      id: 12,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 45000,
    })
    mockEcheances = [octobre, inscription]

    const resultat = await ImputationService.imputerPourUtilisateur(
      4,
      1,
      45000,
      mockTransaction as Transaction,
      'scolarite',
    )

    expect(resultat.lignes.map(ligne => [ligne.echeanceId, ligne.montantImpute])).toEqual([
      [11, 40000],
      [12, 5000],
    ])
    expect(resultat.surplus).toBe(0)
  })

  it("applies a mixed payment in FIFO order instead of honoring its requested composition", async () => {
    const inscription = creerEcheance({
      id: 13,
      type: 'inscription',
      montant: 40000,
    })
    const octobre = creerEcheance({
      id: 14,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 45000,
    })
    mockEcheances = [octobre, inscription]

    const resultat = await ImputationService.imputerPourUtilisateurParComposition(
      5,
      1,
      [{ type: 'scolarite', montant: 45000 }],
      mockTransaction as Transaction,
    )

    expect(resultat.lignes.map(ligne => [ligne.echeanceId, ligne.montantImpute])).toEqual([
      [13, 40000],
      [14, 5000],
    ])
    expect(resultat.surplus).toBe(0)
  })

  it("limits a session allocation to the selected dossier", async () => {
    const targetDossier = { id: 2, statut: 'actif' } as any
    (DossierEtudiant.findAll as jest.Mock).mockResolvedValue([targetDossier])
    mockEcheances = [
      creerEcheance({ id: 10, dossierEtudiantId: 1, type: 'scolarite', montant: 50000 }),
      creerEcheance({ id: 20, dossierEtudiantId: 2, type: 'scolarite', montant: 50000 }),
    ]

    const resultat = await ImputationService.imputerPourUtilisateurParComposition(
      7,
      1,
      [{ type: 'scolarite', montant: 50000 }],
      mockTransaction as Transaction,
      4,
      2
    )

    expect(DossierEtudiant.findAll).toHaveBeenCalledWith({
      where: { utilisateurId: 1, etablissementId: 4, id: 2 },
      transaction: mockTransaction
    })
    expect(resultat.lignes.map(ligne => ligne.echeanceId)).toEqual([20])
  })

  it("limite l'imputation aux dossiers du site actif", async () => {
    const dossierSite = { id: 17, utilisateurId: 1, etablissementId: 4, statut: 'actif' } as DossierEtudiant
    const dossierFindAll = jest.spyOn(DossierEtudiant, 'findAll').mockResolvedValue([dossierSite])
    mockEcheances = [creerEcheance({ id: 41, dossierEtudiantId: 17, type: 'inscription', montant: 1000 })]

    const resultat = await ImputationService.imputerPourUtilisateur(
      23,
      1,
      1000,
      mockTransaction as Transaction,
      undefined,
      4
    )

    expect(dossierFindAll).toHaveBeenCalledWith({
      where: { utilisateurId: 1, etablissementId: 4 },
      transaction: mockTransaction,
    })
    expect(resultat.lignes.map(ligne => ligne.echeanceId)).toEqual([41])
  })

  it("doit gérer un paiement inférieur aux frais d'inscription", async () => {
    const echeanceInscription = creerEcheance({
      id: 10,
      type: 'inscription',
      montant: 50000,
    })

    mockEcheances = [echeanceInscription]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      30000,
      mockTransaction as Transaction
    )

    expect(resultat.lignes[0].echeanceId).toBe(10)
    expect(resultat.lignes[0].statutApres).toBe('partiel')
    expect(resultat.lignes[0].montantImpute).toBeCloseTo(30000, 2)
    expect(resultat.surplus).toBeCloseTo(0, 2)
  })

  it("doit gérer un paiement supérieur à toutes les échéances", async () => {
    const echeanceInscription = creerEcheance({
      id: 10,
      type: 'inscription',
      montant: 50000,
    })

    const echeanceScolarite = creerEcheance({
      id: 20,
      type: 'scolarite',
      montant: 30000,
    })

    mockEcheances = [echeanceInscription, echeanceScolarite]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      100000,
      mockTransaction as Transaction
    )

    expect(resultat.lignes.length).toBe(2)
    expect(resultat.lignes.every(l => l.statutApres === 'paye')).toBe(true)
    expect(resultat.surplus).toBeCloseTo(20000, 2)
  })

  it("doit gérer un paiement partiel sur la scolarité après inscription soldée", async () => {
    const echeanceInscription = creerEcheance({
      id: 10,
      type: 'inscription',
      montant: 50000,
    })

    const echeanceScolarite1 = creerEcheance({
      id: 20,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 60000,
    })

    const echeanceScolarite2 = creerEcheance({
      id: 30,
      type: 'scolarite',
      numeroEcheance: 2,
      montant: 60000,
    })

    mockEcheances = [echeanceInscription, echeanceScolarite1, echeanceScolarite2]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      80000,
      mockTransaction as Transaction
    )

    expect(resultat.lignes.length).toBe(2)
    expect(resultat.lignes[0].echeanceId).toBe(10)
    expect(resultat.lignes[0].statutApres).toBe('paye')
    expect(resultat.lignes[1].echeanceId).toBe(20)
    expect(resultat.lignes[1].statutApres).toBe('partiel')
    expect(resultat.lignes[1].montantImpute).toBeCloseTo(30000, 2)
    expect(resultat.surplus).toBeCloseTo(0, 2)
  })

  it("impute 200 000 FCFA aux frais d'inscription puis aux échéances croissantes", async () => {
    const inscription = creerEcheance({
      id: 10,
      type: 'inscription',
      numeroEcheance: 1,
      montant: 50000,
    })
    const echeance1 = creerEcheance({
      id: 20,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 54999.9,
      dateLimite: new Date('2025-01-01'),
    })
    const echeance2 = creerEcheance({
      id: 30,
      type: 'scolarite',
      numeroEcheance: 2,
      montant: 54999.9,
      dateLimite: new Date('2025-02-01'),
    })
    const echeance3 = creerEcheance({
      id: 40,
      type: 'scolarite',
      numeroEcheance: 3,
      montant: 40000.2,
      dateLimite: new Date('2025-03-01'),
    })
    mockEcheances = [echeance3, echeance2, echeance1, inscription]

    const resultat = await ImputationService.simulerPourUtilisateur(1, 200000)

    expect(resultat.lignes.map(ligne => ligne.echeanceId)).toEqual([10, 20, 30, 40])
    expect(resultat.lignes.map(ligne => ligne.montantImpute)).toEqual([50000, 55000, 55000, 40000])
    expect(resultat.lignes.map(ligne => ligne.montantEcheance)).toEqual([50000, 55000, 55000, 40000])
    expect(resultat.lignes.reduce((total, ligne) => total + ligne.montantImpute, 0)).toBe(200000)
    expect(resultat.surplus).toBe(0)
  })

  it("reprend la première échéance non soldée même si son statut est obsolète et s'arrête sur la première partielle", async () => {
    const echeance1 = creerEcheance({
      id: 21,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 100,
      montantPaye: 20,
      statut: 'paye',
      dateLimite: new Date('2025-01-01'),
    })
    const echeance2 = creerEcheance({
      id: 22,
      type: 'scolarite',
      numeroEcheance: 2,
      montant: 60,
      dateLimite: new Date('2025-02-01'),
    })
    const echeance3 = creerEcheance({
      id: 23,
      type: 'scolarite',
      numeroEcheance: 3,
      montant: 60,
      dateLimite: new Date('2025-03-01'),
    })
    mockEcheances = [echeance3, echeance2, echeance1]

    const resultat = await ImputationService.simulerPourUtilisateur(1, 100, undefined, 'scolarite')

    expect(resultat.lignes.map(ligne => ligne.echeanceId)).toEqual([21, 22])
    expect(resultat.lignes.map(ligne => ligne.montantImpute)).toEqual([80, 20])
    expect(resultat.lignes[0].statutApres).toBe('paye')
    expect(resultat.lignes[1].statutApres).toBe('partiel')
    expect(resultat.surplus).toBe(0)
  })

  it("affiche l'historique depuis l'échéance 1 et impute selon le numéro, pas la date", async () => {
    const echeance1 = creerEcheance({
      id: 31,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 63000,
      montantPaye: 63000,
      statut: 'paye',
      dateLimite: new Date('2025-03-01'),
    })
    const echeance2 = creerEcheance({
      id: 32,
      type: 'scolarite',
      numeroEcheance: 2,
      montant: 63000,
      dateLimite: new Date('2025-01-01'),
    })
    const echeance3 = creerEcheance({
      id: 33,
      type: 'scolarite',
      numeroEcheance: 3,
      montant: 63000,
      dateLimite: new Date('2025-02-01'),
    })
    mockEcheances = [echeance2, echeance3, echeance1]

    const resultat = await ImputationService.simulerPourUtilisateur(1, 11000, undefined, 'scolarite')

    expect(resultat.lignes.map(ligne => ligne.numeroEcheance)).toEqual([1, 2])
    expect(resultat.lignes[0]).toMatchObject({
      montantImpute: 0,
      montantPayeApres: 63000,
      resteApres: 0,
      statutApres: 'paye',
    })
    expect(resultat.lignes[1]).toMatchObject({
      montantImpute: 11000,
      montantPayeApres: 11000,
      resteApres: 52000,
      statutApres: 'partiel',
    })
    expect(resultat.surplus).toBe(0)
  })

  it("répartit un premier paiement avec inscription sans dépasser l'échéance partielle", async () => {
    const inscription = creerEcheance({
      id: 40,
      type: 'inscription',
      numeroEcheance: 1,
      montant: 40000,
    })
    const scolarite = Array.from({ length: 10 }, (_value, index) => creerEcheance({
      id: 50 + index,
      type: 'scolarite',
      numeroEcheance: index + 1,
      montant: 63000,
      dateLimite: new Date(`2025-${String(10 - index).padStart(2, '0')}-01`),
    }))
    mockEcheances = [inscription, ...[...scolarite].reverse()]

    const resultat = await ImputationService.simulerPourUtilisateur(1, 452000)

    expect(resultat.lignes.map(ligne => `${ligne.type}-${ligne.numeroEcheance}`)).toEqual([
      'inscription-1',
      'scolarite-1',
      'scolarite-2',
      'scolarite-3',
      'scolarite-4',
      'scolarite-5',
      'scolarite-6',
      'scolarite-7',
    ])
    expect(resultat.lignes.map(ligne => ligne.montantImpute)).toEqual([
      40000, 63000, 63000, 63000, 63000, 63000, 63000, 34000,
    ])
    expect(resultat.lignes[7]).toMatchObject({
      montantEcheance: 63000,
      montantPayeApres: 34000,
      resteApres: 29000,
      statutApres: 'partiel',
    })
    expect(resultat.surplus).toBe(0)
  })

  it("reprend au solde partiel précédent tout en affichant les échéances soldées depuis la première", async () => {
    const echeances = Array.from({ length: 10 }, (_value, index) => creerEcheance({
      id: 70 + index,
      type: 'scolarite',
      numeroEcheance: index + 1,
      montant: 63000,
      montantPaye: index < 6 ? 63000 : index === 6 ? 34000 : 0,
      statut: index < 6 ? 'paye' : index === 6 ? 'partiel' : 'impaye',
      dateLimite: new Date(`2025-${String(10 - index).padStart(2, '0')}-01`),
    }))
    mockEcheances = [...echeances].reverse()

    const resultat = await ImputationService.simulerPourUtilisateur(1, 50000, undefined, 'scolarite')

    expect(resultat.lignes.map(ligne => ligne.numeroEcheance)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(resultat.lignes.slice(0, 6).every(ligne => ligne.statutApres === 'paye')).toBe(true)
    expect(resultat.lignes[6]).toMatchObject({
      montantPayeApres: 63000,
      resteApres: 0,
      statutApres: 'paye',
    })
    expect(resultat.lignes[7]).toMatchObject({
      montantImpute: 21000,
      montantPayeApres: 21000,
      resteApres: 42000,
      statutApres: 'partiel',
    })
    expect(resultat.surplus).toBe(0)
  })

  it("affiche les imputations enregistrées sans réimputer le bordereau traité", async () => {
    mockEcheances = [
      creerEcheance({ id: 81, type: 'inscription', numeroEcheance: 1, montant: 19000, montantPaye: 19000, statut: 'paye' }),
      creerEcheance({ id: 82, type: 'scolarite', numeroEcheance: 1, montant: 63000, montantPaye: 63000, statut: 'paye' }),
      creerEcheance({ id: 83, type: 'scolarite', numeroEcheance: 2, montant: 63000, montantPaye: 63000, statut: 'paye' }),
      creerEcheance({ id: 84, type: 'scolarite', numeroEcheance: 3, montant: 63000, montantPaye: 25000, statut: 'partiel' }),
      creerEcheance({ id: 85, type: 'scolarite', numeroEcheance: 4, montant: 63000 }),
    ]
    ;(BordereauEcheance.findAll as jest.Mock).mockResolvedValue([
      { echeanceId: 81, montantImpute: 19000 },
      { echeanceId: 82, montantImpute: 63000 },
      { echeanceId: 83, montantImpute: 63000 },
      { echeanceId: 84, montantImpute: 25000 },
    ] as any)

    const resultat = await ImputationService.lireImputationBordereauTraite(91, 1, 170000)

    expect(resultat.montantPayeCumul).toBe(170000)
    expect(resultat.lignes.map(ligne => `${ligne.type}-${ligne.numeroEcheance}`)).toEqual([
      'inscription-1',
      'scolarite-1',
      'scolarite-2',
      'scolarite-3',
    ])
    expect(resultat.lignes.map(ligne => ligne.montantImpute)).toEqual([19000, 63000, 63000, 25000])
    expect(resultat.lignes[3]).toMatchObject({
      montantEcheance: 63000,
      montantPayeApres: 25000,
      resteApres: 38000,
      statutApres: 'partiel',
    })
    expect(resultat.lignes.reduce((total, ligne) => total + ligne.montantImpute, 0)).toBe(170000)
  })

  it('arrondit les montants d’échéance au FCFA entier', async () => {
    const echeance = creerEcheance({
      id: 50,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 54999.9,
    })
    mockEcheances = [echeance]

    const resultat = await ImputationService.imputer(
      7,
      1,
      55000,
      mockTransaction as Transaction
    )

    expect(echeance.montantPaye).toBe(55000)
    expect(resultat.lignes[0].montantEcheance).toBe(55000)
    expect(resultat.lignes[0].montantImpute).toBe(55000)
    expect(resultat.lignes[0].resteApres).toBe(0)
    expect(resultat.surplus).toBe(0)
  })

  it("type 'inscription' : n'impute QUE sur les échéances d'inscription (la scolarité reste intacte)", async () => {
    const echeanceInscription1 = creerEcheance({
      id: 10,
      type: 'inscription',
      numeroEcheance: 1,
      montant: 50000,
    })

    const echeanceInscription2 = creerEcheance({
      id: 11,
      type: 'inscription',
      numeroEcheance: 2,
      montant: 60000,
    })

    const echeanceScolarite1 = creerEcheance({
      id: 20,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 60000,
    })

    mockEcheances = [echeanceInscription1, echeanceScolarite1, echeanceInscription2]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      70000,
      mockTransaction as Transaction,
      'inscription'
    )

    // Seules les échéances d'inscription sont concernées
    expect(resultat.lignes.map(l => l.echeanceId)).toEqual([10, 11])
    expect(resultat.lignes.every(l => l.type === 'inscription')).toBe(true)
    expect(resultat.lignes[0].montantImpute).toBeCloseTo(50000, 2)
    expect(resultat.lignes[1].montantImpute).toBeCloseTo(20000, 2)
    // La scolarité reste à zéro
    expect(echeanceScolarite1.montantPaye).toBe(0)
    expect(echeanceScolarite1.statut).toBe('impaye')
    expect(resultat.surplus).toBeCloseTo(0, 2)
  })

  it("keeps FIFO order even when inscription is selected after that fee is already paid", async () => {
    const echeanceInscription = creerEcheance({
      id: 10,
      type: 'inscription',
      numeroEcheance: 1,
      montant: 50000,
      montantPaye: 50000,
      statut: 'paye',
    })

    const echeanceScolarite1 = creerEcheance({
      id: 20,
      type: 'scolarite',
      numeroEcheance: 1,
      montant: 60000,
    })

    mockEcheances = [echeanceScolarite1, echeanceInscription]

    const resultat = await ImputationService.imputerPourUtilisateur(
      1,
      1,
      70000,
      mockTransaction as Transaction,
      'inscription'
    )

    expect(resultat.lignes.map(ligne => [ligne.echeanceId, ligne.montantImpute])).toEqual([[20, 60000]])
    expect(resultat.surplus).toBeCloseTo(10000, 2)
    expect(echeanceScolarite1.montantPaye).toBe(60000)
  })
})
