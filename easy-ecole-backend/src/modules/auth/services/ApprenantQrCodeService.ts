import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { EmailSender } from '../../../core/helpers/EmailSender';
import { QrTokenService } from '../../../core/services/QrTokenService';
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur';
import { Apprenant } from '../models/Apprenant';
import { Utilisateur } from '../models/Utilisateur';

const QR_DIRECTORY = path.resolve(process.cwd(), 'storage', 'qr-codes', 'apprenants');

export class ApprenantQrCodeService {
  static async genererPourApprenant(
    apprenant: Apprenant,
    utilisateurId: number,
  ): Promise<{ fileName: string; buffer: Buffer }> {
    if (!Number.isSafeInteger(utilisateurId) || utilisateurId <= 0) {
      throw new Error("Identifiant d'étudiant invalide pour la génération du QR code.");
    }

    const qrData = QrTokenService.signer(utilisateurId);
    const buffer = await QRCode.toBuffer(qrData, {
      type: 'png',
      width: 600,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
    const fileName = `${utilisateurId}.png`;
    const filePath = path.join(QR_DIRECTORY, fileName);

    await fs.promises.mkdir(QR_DIRECTORY, { recursive: true });
    await fs.promises.writeFile(filePath, buffer);
    await apprenant.update({ qrCode: fileName });

    return { fileName, buffer };
  }

  static async genererEtEnvoyer(utilisateurId: number): Promise<void> {
    const utilisateur = await Utilisateur.findByPk(utilisateurId, {
      attributes: ['id', 'email', 'nom', 'prenoms', 'role'],
    });
    if (!utilisateur || utilisateur.role !== RolesUtilisateur.APPRENANT) {
      throw new Error(`Compte étudiant ${utilisateurId} introuvable pour l'envoi du QR code.`);
    }
    if (!utilisateur.email?.trim()) {
      throw new Error(`Aucune adresse email n'est renseignée pour l'étudiant ${utilisateurId}.`);
    }

    const apprenant = await Apprenant.findOne({ where: { utilisateurId } });
    if (!apprenant) {
      throw new Error(`Profil étudiant introuvable pour le compte ${utilisateurId}.`);
    }

    const { buffer } = await this.genererPourApprenant(apprenant, utilisateurId);
    const nomComplet = `${utilisateur.prenoms || ''} ${utilisateur.nom || ''}`.trim();
    await EmailSender.getInstance().sendQrCodeEtudiant(utilisateur.email, nomComplet, buffer);
  }
}
