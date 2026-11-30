import * as fs from 'fs';
import * as path from 'path';

jest.mock('fs', () => ({
  existsSync: jest.fn(),
}));

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: {
    findOne: jest.fn(),
  },
}));

jest.mock('../../../modules/auth/services/EnseignantBadgeService', () => ({
  EnseignantBadgeService: {
    ensureIdentity: jest.fn(),
  },
}));

import { Enseignant } from '../../../modules/auth/models/Enseignant';
import { EnseignantBadgeService } from '../../../modules/auth/services/EnseignantBadgeService';
import EnseignantController from '../../../modules/auth/controllers/EnseignantController';

describe('EnseignantController.getQrCode', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('regenerates a missing QR code when its teacher record exists', async () => {
    const enseignant = { id: 3, utilisateurId: 37 };
    const fileName = '37.png';
    const filePath = path.resolve(process.cwd(), 'storage', 'qr-codes', 'enseignants', fileName);
    const req = { params: { fileName } } as any;
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      sendFile: jest.fn(),
    } as any;

    (fs.existsSync as jest.Mock).mockReturnValueOnce(false).mockReturnValueOnce(true);
    (Enseignant.findOne as jest.Mock).mockResolvedValue(enseignant);
    (EnseignantBadgeService.ensureIdentity as jest.Mock).mockResolvedValue({
      matricule: 'ENS-037',
      qrCode: fileName,
    });

    await EnseignantController.getQrCode(req, res);

    expect(Enseignant.findOne).toHaveBeenCalledWith({ where: { qrCode: fileName } });
    expect(EnseignantBadgeService.ensureIdentity).toHaveBeenCalledWith(enseignant);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/png');
    expect(res.sendFile).toHaveBeenCalledWith(filePath);
  });
});
