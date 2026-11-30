import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import ExcelJS from 'exceljs'
import { Cours } from '../../../modules/inscription/models/Cours'
import { Parcours } from '../../../modules/inscription/models/Parcours'
import { Enseignant } from '../../../modules/auth/models/Enseignant'
import { Etablissement } from '../../../modules/etablissement/models/Etablissement'
import { ExcelImportService } from '../../../modules/inscription/services/ExcelImportService'

describe('ExcelImportService.importUe', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('creates an imported UE for every active establishment', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'easyecole-ue-async-import-'))
    const filePath = path.join(directory, 'ue.xlsx')
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('UE')
    worksheet.addRow(['Code', 'Intitulé', 'Crédit', 'ECTS', 'Semestre', 'Coefficient', 'Volume', 'Obligatoire', 'Objectifs', 'Parcours', 'Enseignant'])
    worksheet.addRow(['UE101', 'Introduction', 3, 3, 'semestre1', 3, 30, 'O', 'Objectifs', 'Informatique', ''])
    await workbook.xlsx.writeFile(filePath)

    jest.spyOn(Parcours, 'findAll').mockResolvedValue([{ id: 42, titre: 'Informatique' }] as any)
    jest.spyOn(Enseignant, 'findAll').mockResolvedValue([] as any)
    jest.spyOn(Etablissement, 'findAll').mockResolvedValue([{ id: 1 }, { id: 2 }] as any)
    const bulkCreate = jest.spyOn(Cours, 'bulkCreate').mockResolvedValue([] as any)

    try {
      const result = await ExcelImportService.importUe(filePath)

      expect(bulkCreate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ code: 'UE101', parcoursId: 42, etablissementId: 1 }),
          expect.objectContaining({ code: 'UE101', parcoursId: 42, etablissementId: 2 }),
        ]),
        expect.any(Object),
      )
      expect(result.importedCount).toBe(2)
    } finally {
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })
})
