import { Op } from 'sequelize'
import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur'
import { Apprenant } from '../../../modules/auth/models/Apprenant'
import { Enseignant } from '../../../modules/auth/models/Enseignant'
import { PersonnelAdministratif } from '../../../modules/auth/models/PersonnelAdministratif'
import { SiteUtilisateur } from '../../../modules/auth/models/SiteUtilisateur'
import { Bordereau } from '../../../modules/inscription/models/Bordereau'
import { Classe } from '../../../modules/inscription/models/Classe'
import { Cours } from '../../../modules/inscription/models/Cours'
import { CursusApprenant } from '../../../modules/inscription/models/CursusApprenant'
import { DemandeInscription } from '../../../modules/inscription/models/DemandeInscription'
import { Echeance } from '../../../modules/inscription/models/Echeance'
import { PaiementInscription } from '../../../modules/inscription/models/PaiementInscription'
import { PreInscription } from '../../../modules/inscription/models/PreInscription'
import { Session } from '../../../modules/inscription/models/Session'
import { Utilisateur } from '../../../modules/auth/models/Utilisateur'
import { Etablissement } from '../../../modules/etablissement/models/Etablissement'
import DashboardController from '../../../modules/inscription/controllers/DashboardController'

describe('DashboardController admin KPI', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('returns site-scoped database counts for enrollment, open requests, audit, and recouvrement', async () => {
    jest.spyOn(SiteUtilisateur, 'findAll').mockResolvedValue([{ utilisateurId: 44 }, { utilisateurId: 45 }] as never)
    jest.spyOn(CursusApprenant, 'count').mockResolvedValue(11 as never)
    jest.spyOn(CursusApprenant, 'findAll').mockResolvedValue([] as never)
    jest.spyOn(Apprenant, 'count').mockResolvedValue(18 as never)
    jest.spyOn(Enseignant, 'count').mockResolvedValue(4 as never)
    jest.spyOn(PersonnelAdministratif, 'count')
      .mockResolvedValueOnce(6 as never)
      .mockResolvedValueOnce(2 as never)
    jest.spyOn(Session, 'count')
      .mockResolvedValueOnce(8 as never)
      .mockResolvedValueOnce(3 as never)
    jest.spyOn(PreInscription, 'count')
      .mockResolvedValueOnce(5 as never)
      .mockResolvedValueOnce(6 as never)
      .mockResolvedValueOnce(2 as never)
    jest.spyOn(DemandeInscription, 'count')
      .mockResolvedValueOnce(25 as never)
      .mockResolvedValueOnce(50 as never)
      .mockResolvedValueOnce(10 as never)
    jest.spyOn(DemandeInscription, 'findAll')
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([] as never)
    jest.spyOn(Classe, 'count').mockResolvedValue(7 as never)
    jest.spyOn(Cours, 'count').mockResolvedValue(9 as never)
    jest.spyOn(PaiementInscription, 'count').mockResolvedValue(10 as never)
    jest.spyOn(Echeance, 'count').mockResolvedValue(1 as never)
    jest.spyOn(Bordereau, 'count')
      .mockResolvedValueOnce(40 as never)
      .mockResolvedValueOnce(20 as never)
      .mockResolvedValueOnce(8 as never)
      .mockResolvedValueOnce(100 as never)
      .mockResolvedValueOnce(100 as never)
    jest.spyOn(Bordereau, 'sum').mockResolvedValue(250000 as never)
    jest.spyOn(Bordereau, 'findAll')
      .mockResolvedValueOnce([
        { auditAssigneAId: 101, etablissementId: 3, total: '50' },
        { auditAssigneAId: 102, etablissementId: 3, total: '50' },
      ] as never)
      .mockResolvedValueOnce([
        { recouvrementAssigneAId: 201, etablissementId: 3, total: '50' },
        { recouvrementAssigneAId: 202, etablissementId: 3, total: '50' },
      ] as never)
    jest.spyOn(Utilisateur, 'findAll').mockResolvedValue([
      { id: 101, nom: 'Audit', prenoms: 'Un', role: RolesUtilisateur.CABINET_COMPTABLE },
      { id: 102, nom: 'Audit', prenoms: 'Deux', role: RolesUtilisateur.CABINET_COMPTABLE },
      { id: 201, nom: 'Recouvrement', prenoms: 'Un', role: RolesUtilisateur.ESA_COMPTA },
      { id: 202, nom: 'Recouvrement', prenoms: 'Deux', role: RolesUtilisateur.ESA_COMPTA },
    ] as never)
    jest.spyOn(Etablissement, 'findAll').mockResolvedValue([{ id: 3, nom: 'Site A' }] as never)

    const req = mockRequest({
      utilisateurId: 7,
      utilisateurRole: RolesUtilisateur.ADMIN,
      etablissementId: 3,
    } as any)
    const res = mockResponse()

    await DashboardController.getDashboard(req, res)

    const response = (res.json as jest.Mock).mock.calls[0][0]
    expect(response.data).toMatchObject({
      totalComptesApprenants: 18,
      totalApprenants: 11,
      totalEnseignants: 4,
      totalPersonnelAdministratif: 6,
      totalSurveillants: 2,
      demandesOuvertes: 25,
      demandesAuditees: 10,
      totalDemandes: 50,
      bordereauxAudites: 20,
      totalBordereaux: 40,
      bordereauxParEtape: {
        audit: {
          total: 100,
          nonAffectes: 0,
          parAgent: [
            expect.objectContaining({ utilisateurId: 102, total: 50, etablissement: 'Site A' }),
            expect.objectContaining({ utilisateurId: 101, total: 50, etablissement: 'Site A' }),
          ],
        },
        recouvrement: {
          total: 100,
          nonAffectes: 0,
          parAgent: [
            expect.objectContaining({ utilisateurId: 202, total: 50, etablissement: 'Site A' }),
            expect.objectContaining({ utilisateurId: 201, total: 50, etablissement: 'Site A' }),
          ],
        },
      },
      etudiantsRecouvres: 8,
      montantRecouvre: 250000,
    })

    expect(DemandeInscription.count).toHaveBeenNthCalledWith(1, {
      where: expect.objectContaining({
        etablissementId: 3,
        [Op.or]: [
          { statutPipeline: null },
          { statutPipeline: { [Op.notIn]: ['valide', 'rejete'] } },
        ],
      }),
    })
    expect(DemandeInscription.count).toHaveBeenNthCalledWith(3, {
      where: expect.objectContaining({
        etablissementId: 3,
        statutPipeline: {
          [Op.in]: ['authentifie', 'saisie_validee', 'transmis_comite', 'valide', 'correction_demandee', 'rejete'],
        },
      }),
    })
    expect(Bordereau.count).toHaveBeenNthCalledWith(3, {
      where: expect.objectContaining({
        etablissementId: 3,
        statutPaiement: { [Op.in]: ['saisi', 'finalise'] },
        saisiParId: { [Op.ne]: null },
        dateSaisieComptable: { [Op.ne]: null },
        montant: { [Op.gt]: 0 },
      }),
      distinct: true,
      col: 'utilisateurId',
    })
  })
})
