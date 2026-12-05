import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import ExcelJS from 'exceljs'
import { Document, Packer, Paragraph, Table, TableCell, TableRow } from 'docx'
import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import ExcelController from '../../../modules/inscription/controllers/ExcelController'
import { Cours } from '../../../modules/inscription/models/Cours'
import { Ecue } from '../../../modules/inscription/models/Ecue'
import { Parcours } from '../../../modules/inscription/models/Parcours'
import { RedisClient } from '../../../core/cache/RedisClient'
import { Etablissement } from '../../../modules/etablissement/models/Etablissement'

async function createWorkbook(rows: string[][]): Promise<{ directory: string; filePath: string }> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'easyecole-ue-import-'))
  const filePath = path.join(directory, 'maquette.xlsx')
  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet('UE')
  worksheet.addRows(rows)
  await workbook.xlsx.writeFile(filePath)
  return { directory, filePath }
}

function createWordCell(text: string, options: { rowSpan?: number; columnSpan?: number } = {}): TableCell {
  return new TableCell({ children: [new Paragraph(text)], ...options })
}

describe('ExcelController.importUe — rattachement au parcours', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(Parcours, 'findByPk').mockResolvedValue({ id: 42, type: 'LICENCE' } as Parcours)
    jest.spyOn(Etablissement, 'findAll').mockResolvedValue([{ id: 1 }, { id: 2 }] as any)
    jest.spyOn(Cours, 'findOrCreate').mockResolvedValue([
      { id: 71, update: jest.fn().mockResolvedValue(undefined) } as unknown as Cours,
      true,
    ])
    jest.spyOn(Ecue, 'findOrCreate').mockResolvedValue([
      { id: 81, enseignantId: null } as unknown as Ecue,
      true,
    ])
    jest.spyOn(Cours.sequelize!, 'transaction').mockResolvedValue({
      commit: jest.fn().mockResolvedValue(undefined),
      rollback: jest.fn().mockResolvedValue(undefined),
    } as any)
    jest.spyOn(RedisClient, 'getInstance').mockReturnValue({
      delByPattern: jest.fn().mockResolvedValue(undefined),
    } as unknown as RedisClient)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it.each([
    {
      format: 'A',
      rows: [
        ["CODE DE L'UE", "INTITULE DE L'UE", 'CONTENUS DES ENSEIGNEMENTS', 'TYPE', 'CM', 'TD/TP', 'TPE', 'CREDIT'],
        ['UE101', 'Introduction', 'ECUE101: Bases', 'F', '20', '10', '0', '3'],
      ],
    },
    {
      format: 'B',
      rows: [
        ["CODE DE L'UE", 'INTITULE DES ENSEIGNEMENTS', '', 'CONTENUS DES ENSEIGNEMENTS', 'TYPE', 'CM', 'TD/TP', 'TPE', 'TOTAL', 'TOTAL PRESENTIEL', 'CREDIT'],
        ["CODE DE L'UE", 'UE', '', 'ECUE', 'TYPE', 'CM', 'TD/TP', 'TPE', 'TOTAL', 'TOTAL PRESENTIEL', 'CREDIT'],
        ['UE201', 'Gestion', '', '1. ECUE201 : Principes', 'F', '20', '10', '0', '30', '30', '3'],
      ],
    },
  ])('assigne parcoursId au cours et à ses ECUE lors de l’import Format $format', async ({ format, rows }) => {
    const { directory, filePath } = await createWorkbook(rows)
    const courseCode = rows[format === 'A' ? 1 : 2][0]
    const req = mockRequest({
      body: { parcoursId: '42' },
      file: { path: filePath, originalname: 'maquette.xlsx' },
    } as any)
    const res = mockResponse()

    try {
      await ExcelController.importUe(req, res)

      expect(Parcours.findByPk).toHaveBeenCalledWith(42)
      expect(Cours.findOrCreate).toHaveBeenCalledTimes(2)
      expect(Cours.findOrCreate).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: { code: courseCode, parcoursId: 42, etablissementId: 1 },
        defaults: expect.objectContaining({ parcoursId: 42, etablissementId: 1 }),
      }))
      expect(Cours.findOrCreate).toHaveBeenNthCalledWith(2, expect.objectContaining({
        where: { code: courseCode, parcoursId: 42, etablissementId: 2 },
        defaults: expect.objectContaining({ parcoursId: 42, etablissementId: 2 }),
      }))
      expect(Ecue.findOrCreate).toHaveBeenCalledTimes(2)
      expect(Ecue.findOrCreate).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: expect.objectContaining({ coursId: 71 }),
      }))
      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        importedCount: 2,
        errorCount: 0,
      }))
    } finally {
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })

  it('extrait les UE/ECUE d’une maquette Word dont l’en-tête nomme ECUE « Matière »', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'easyecole-word-ue-import-'))
    const filePath = path.join(directory, 'maquette.docx')
    const table = new Table({
      rows: [
        new TableRow({
          children: [
            createWordCell("CODE DE L'UE"),
            createWordCell('CONTENUS DES ENSEIGNEMENTS', { columnSpan: 2 }),
            createWordCell('TYPE', { rowSpan: 2 }),
            createWordCell('VH', { rowSpan: 2 }),
            createWordCell('CREDIT', { rowSpan: 2 }),
          ],
        }),
        new TableRow({
          children: [
            createWordCell('UE', { columnSpan: 2 }),
            createWordCell('MATIERE'),
          ],
        }),
        new TableRow({
          children: [
            createWordCell('UE101'),
            createWordCell('Communication française'),
            createWordCell('CEF101 : Grammaire'),
            createWordCell('F'),
            createWordCell('36'),
            createWordCell('3'),
          ],
        }),
      ],
    })
    const document = new Document({ sections: [{ children: [table] }] })
    fs.writeFileSync(filePath, await Packer.toBuffer(document))
    const req = mockRequest({
      body: { parcoursId: '42' },
      file: { path: filePath, originalname: 'maquette.docx' },
    } as any)
    const res = mockResponse()

    try {
      await ExcelController.importUe(req, res)

      expect(Cours.findOrCreate).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: { code: 'UE101', parcoursId: 42, etablissementId: 1 },
        defaults: expect.objectContaining({
          intitule: 'Communication française',
          credit: 3,
          volumeHoraire: 36,
        }),
      }))
      expect(Ecue.findOrCreate).toHaveBeenNthCalledWith(1, expect.objectContaining({
        where: { code: 'CEF101', coursId: 71 },
        defaults: expect.objectContaining({
          code: 'CEF101',
          libelle: 'Grammaire',
          creditEcts: 3,
          vhHoraire: 36,
          type: 'F',
        }),
      }))
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        importedCount: 2,
        errorCount: 0,
      }))
    } finally {
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })
})
