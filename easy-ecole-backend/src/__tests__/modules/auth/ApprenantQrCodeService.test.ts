import fs from 'fs';
import path from 'path';

jest.mock('qrcode', () => ({
  __esModule: true,
  default: { toBuffer: jest.fn() },
}))
jest.mock('../../../core/services/QrTokenService', () => ({
  QrTokenService: { signer: jest.fn() },
}))
jest.mock('../../../core/helpers/EmailSender', () => ({
  EmailSender: { getInstance: jest.fn() },
}))
jest.mock('../../../modules/auth/models/Apprenant', () => ({
  Apprenant: { findOne: jest.fn() },
}))
jest.mock('../../../modules/auth/models/Utilisateur', () => ({
  Utilisateur: { findByPk: jest.fn() },
}))

import QRCode from 'qrcode';
import { EmailSender } from '../../../core/helpers/EmailSender';
import { QrTokenService } from '../../../core/services/QrTokenService';
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur';
import { Apprenant } from '../../../modules/auth/models/Apprenant';
import { Utilisateur } from '../../../modules/auth/models/Utilisateur';
import { ApprenantQrCodeService } from '../../../modules/auth/services/ApprenantQrCodeService';

describe('ApprenantQrCodeService', () => {
  let generatedFilePath: string | undefined;

  afterEach(async () => {
    if (generatedFilePath) {
      try {
        await fs.promises.unlink(generatedFilePath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      generatedFilePath = undefined;
    }
  });

  it('génère et persiste le QR puis l’envoie en pièce jointe au premier recouvrement', async () => {
    const utilisateurId = Date.now();
    const qrCode = Buffer.from('png-qr');
    const apprenant = { update: jest.fn().mockResolvedValue(undefined) };
    const sendQrCodeEtudiant = jest.fn().mockResolvedValue(undefined);

    (QrTokenService.signer as jest.Mock).mockReturnValue('signed-student-token');
    (QRCode.toBuffer as jest.Mock).mockResolvedValue(qrCode);
    (Utilisateur.findByPk as jest.Mock).mockResolvedValue({
      id: utilisateurId,
      email: 'etudiant@example.com',
      nom: 'Doe',
      prenoms: 'Jane',
      role: RolesUtilisateur.APPRENANT,
    });
    (Apprenant.findOne as jest.Mock).mockResolvedValue(apprenant);
    (EmailSender.getInstance as jest.Mock).mockReturnValue({ sendQrCodeEtudiant });

    const fileName = `${utilisateurId}.png`;
    generatedFilePath = path.resolve(process.cwd(), 'storage', 'qr-codes', 'apprenants', fileName);

    await ApprenantQrCodeService.genererEtEnvoyer(utilisateurId);

    expect(QrTokenService.signer).toHaveBeenCalledWith(utilisateurId);
    expect(apprenant.update).toHaveBeenCalledWith({ qrCode: fileName });
    await expect(fs.promises.readFile(generatedFilePath)).resolves.toEqual(qrCode);
    expect(sendQrCodeEtudiant).toHaveBeenCalledWith('etudiant@example.com', 'Jane Doe', qrCode);
  });
});
