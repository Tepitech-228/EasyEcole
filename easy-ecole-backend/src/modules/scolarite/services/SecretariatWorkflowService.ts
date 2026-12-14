import * as fs from "fs";
import * as path from "path";
import { Transaction } from "sequelize";
import { DemandeDocument } from "../models/DemandeDocument";
import { JournalSecretariat } from "../models/JournalSecretariat";
import { DocumentPDFGenerator, CoordonneesEtudiant } from "../../../core/helpers/DocumentPDFGenerator";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { EmailSender } from "../../../core/helpers/EmailSender";
import { savePdf } from "../../../core/services/PdfStorageService";
import { DocGenGeneratorService } from "../../docgen/services/DocGenGeneratorService";
import { Request } from "express";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { Parcours } from "../../inscription/models/Parcours";
import { NiveauEtude } from "../../inscription/models/NiveauEtude";
import { Classe } from "../../inscription/models/Classe";
import { AnneeAcademique } from "../../inscription/models/AnneeAcademique";
import { DemandeInscription } from "../../inscription/models/DemandeInscription";
import crypto from "crypto";
import QRCode from "qrcode";
import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import { getPdfPath, readPdf } from "../../../core/services/PdfStorageService";

/**
 * Erreur métier du workflow secrétariat.
 * - code        : identifiant stable exploitable par le frontend
 * - httpStatus  : statut HTTP à renvoyer (400 par défaut)
 */
export class ErreurWorkflow extends Error {
    constructor(public code: string, message: string, public httpStatus: number = 400) {
        super(message);
        this.name = 'ErreurWorkflow';
    }
}

export class SecretariatWorkflowService {
    private static async ajouterSecuritePdf(relativePath: string, numeroSerie: string, token: string, duplicata: boolean): Promise<void> {
        const content = readPdf(relativePath);
        if (!content) throw new ErreurWorkflow('FICHIER_ABSENT', 'Le PDF approuvé est introuvable', 409);

        const pdf = await PDFDocument.load(content);
        const qrUrl = `${process.env.PUBLIC_APP_URL || ''}/verification/document/${encodeURIComponent(token)}`;
        const qrPng = await QRCode.toBuffer(qrUrl, { width: 96, margin: 1 });
        const qrImage = await pdf.embedPng(qrPng);
        const font = await pdf.embedFont(StandardFonts.Helvetica);

        for (const page of pdf.getPages()) {
            const { width, height } = page.getSize();
            page.drawImage(qrImage, { x: width - 78, y: 22, width: 56, height: 56 });
            page.drawText(`Serie ${numeroSerie}`, {
                x: width - 78,
                y: 14,
                size: 7,
                font,
                color: rgb(0.25, 0.25, 0.25)
            });
            if (duplicata) {
                page.drawText('DUPLICATA', {
                    x: width / 2 - 130,
                    y: height / 2,
                    size: 48,
                    font,
                    rotate: degrees(-35),
                    color: rgb(0.75, 0.75, 0.75),
                    opacity: 0.35
                });
            }
        }

        const absolutePath = getPdfPath(relativePath);
        fs.writeFileSync(absolutePath, await pdf.save());
    }

    /**
     * Journal de traçabilité — fait partie intégrante de la transaction métier :
     * si l'écriture du journal échoue, l'action entière est annulée (et inversement).
     */
    private static async journaliser(action: string, utilisateurId: number | null, demandeDocumentId: number | null, details: string | null, transaction?: Transaction, options?: { ipAddress?: string | null; motif?: string | null; nombreImpressions?: number }): Promise<void> {
        await JournalSecretariat.create({
            action,
            utilisateurId,
            demandeDocumentId,
            details,
            ipAddress: options?.ipAddress || null,
            motif: options?.motif || null,
            nombreImpressions: options?.nombreImpressions || 0
        }, { transaction });
    }

    /**
     * Construit les coordonnées étudiant imprimées sur le document officiel.
     * Le matricule officiel provient du cursus (demande d'inscription) : on le
     * privilégie, avec repli sur l'identifiant de connexion si absent.
     */
    static async construireCoordonneesEtudiant(demande: DemandeDocument): Promise<CoordonneesEtudiant> {
        const etudiant = demande.etudiant;
        const nomComplet = etudiant ? `${etudiant.nom || ''} ${etudiant.prenoms || ''}`.trim() : '';

        const coordonnees: CoordonneesEtudiant = {
            nomComplet: nomComplet || null,
            matricule: etudiant?.identifiant || null
        };

        if (!etudiant) return coordonnees;

        const cursus = await CursusApprenant.findOne({
            where: { utilisateurId: etudiant.id },
            include: [
                { model: Parcours, as: 'parcours', required: false },
                { model: NiveauEtude, as: 'niveauEtude', required: false },
                { model: Classe, as: 'classe', required: false },
                { model: AnneeAcademique, as: 'anneeAcademique', required: false },
                { model: DemandeInscription, as: 'demandeInscription', required: false }
            ],
            order: [['createdAt', 'DESC']]
        });

        if (cursus) {
            const demandeInscription = (cursus as any).demandeInscription;
            if (demandeInscription?.matricule) coordonnees.matricule = demandeInscription.matricule;
            coordonnees.parcours = (cursus as any).parcours?.titre || cursus.intituleParcours || null;
            coordonnees.niveauEtude = (cursus as any).niveauEtude?.libelle || null;
            coordonnees.classe = (cursus as any).classe?.libelle || (cursus.classeId ? `Classe #${cursus.classeId}` : null);
            coordonnees.anneeAcademique = (cursus as any).anneeAcademique?.libelle || null;
        }

        return coordonnees;
    }

    static async passerEnPreparation(demande: DemandeDocument, utilisateurId: number | null): Promise<DemandeDocument> {
        if (demande.statut !== 'paye' && demande.statut !== 'validee') {
            // 'validee' est accepté pour compatibilité avec la validation de masse (PUT /batch/statut) :
            // une demande validée en masse est déjà payée ou gratuite, donc légitimement prête à la préparation.
            throw new ErreurWorkflow('STATUT_INVALIDE', "La demande doit être payée ou validée avant préparation");
        }
        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const updated = await demande.update({
                statut: 'en_preparation',
                datePreparation: new Date()
            }, { transaction });
            await this.journaliser('EN_PREPARATION', utilisateurId, demande.id,
                `Document ${demande.typeDocument?.libelle || demande.id} mis en préparation`, transaction);
            await transaction.commit();
            return updated;
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }

    static async genererDocument(demande: DemandeDocument, utilisateurId: number | null, req?: Request): Promise<DemandeDocument> {
        if (demande.statut !== 'en_preparation') {
            throw new ErreurWorkflow('STATUT_INVALIDE', "La demande doit être en préparation avant génération");
        }
        if (!demande.fraisPayes && Number(demande.montant) > 0) {
            throw new ErreurWorkflow('PAIEMENT_REQUIS', "Paiement requis avant génération du document");
        }

        // Génération PDF — le succès n'est acquis qu'après vérification du fichier sur disque.
        // En cas d'échec : aucun changement de statut (pas de faux « document prêt »).
        // Le PDF est d'abord écrit dans un répertoire temporaire, puis rangé dans
        // le stockage documentaire unifié (documents/created/...) : la base ne
        // contient plus qu'un chemin relatif, jamais un nom de fichier isolé.
        const typeDocument = demande.typeDocument;
        let fichierPDF: string;
        let docgenDocumentId: number | null = null;
        try {
            const libelleNormalise = (typeDocument?.libelle || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            if (typeDocument?.docGenTypeCode) {
                const cursusWhere: Record<string, number> = {
                    utilisateurId: Number(demande.etudiantId),
                };
                if (demande.parcoursId) cursusWhere.parcoursId = Number(demande.parcoursId);
                if (demande.anneeAcademiqueId) cursusWhere.anneeAcademiqueId = Number(demande.anneeAcademiqueId);
                const cursus = await CursusApprenant.findOne({
                    where: cursusWhere,
                    order: [['updatedAt', 'DESC']],
                });
                const demandeInscription = ['API001', 'API002'].includes(typeDocument.docGenTypeCode)
                    ? await DemandeInscription.findOne({
                        where: { utilisateurId: demande.etudiantId },
                        order: [['createdAt', 'DESC']],
                    })
                    : null;
                const generated = await DocGenGeneratorService.generer({
                    typeCode: typeDocument.docGenTypeCode,
                    sourceType: 'demande_document',
                    metadata: { demandeDocumentId: demande.id },
                    utilisateurId: utilisateurId || undefined,
                    params: {
                        etudiantId: demande.etudiantId,
                        cursusApprenantId: cursus?.id,
                        demandeId: demandeInscription?.id,
                        autorisationDocumentId: demande.id,
                        anneeAcademiqueId: demande.anneeAcademiqueId || cursus?.anneeAcademiqueId,
                        semestre: demande.semestre || undefined,
                    },
                }, req);
                const saved = savePdf(fs.readFileSync(generated.filePath), {
                    fileName: path.basename(generated.filePath),
                    type: 'scolarite',
                    subcategory: 'documents',
                });
                fichierPDF = saved.relativePath;
                docgenDocumentId = generated.documentId || null;
            } else if (libelleNormalise.includes('releve') && libelleNormalise.includes('note')) {
                if (!demande.anneeAcademiqueId || !demande.semestre) {
                    throw new Error("L'année académique et le semestre du relevé sont absents");
                }
                const releve = await DocGenGeneratorService.generer({
                    typeCode: 'NOT002',
                    sourceType: 'demande_document',
                    sourceId: demande.id,
                    utilisateurId: utilisateurId || undefined,
                    params: {
                        etudiantId: demande.etudiantId,
                        anneeAcademiqueId: Number(demande.anneeAcademiqueId),
                        semestre: demande.semestre
                    }
                }, req);
                const saved = savePdf(fs.readFileSync(releve.filePath), {
                    fileName: path.basename(releve.filePath),
                    type: 'scolarite',
                    subcategory: 'documents',
                });
                fichierPDF = saved.relativePath;
                docgenDocumentId = releve.documentId || null;
            } else {
                const coordonnees = await this.construireCoordonneesEtudiant(demande);
                const tmpDir = path.join(process.cwd(), 'storage', 'tmp', 'scolarite-documents');
                const filename = await DocumentPDFGenerator.generateDocumentVerifie(
                    demande.id,
                    typeDocument?.libelle || 'Document',
                    tmpDir,
                    coordonnees
                );
                const tmpPath = path.join(tmpDir, filename);
                const saved = savePdf(fs.readFileSync(tmpPath), {
                    fileName: filename,
                    type: 'scolarite',
                    subcategory: 'documents',
                });
                try { fs.unlinkSync(tmpPath); } catch { /* fichier temporaire déjà absent */ }
                fichierPDF = saved.relativePath;
            }
        } catch (e: any) {
            console.error('[WORKFLOW][GENERATION_PDF] demande:', demande.id, 'erreur:', e?.message || e);
            throw new ErreurWorkflow('PDF_GENERATION_FAILED', "La génération du fichier PDF a échoué", 500);
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const updated = await demande.update({
                statut: 'document_pret',
                dateGeneration: new Date(),
                fichierPDF,
                ...(docgenDocumentId ? { docgenDocumentId } : {})
            }, { transaction });

            await this.journaliser('DOCUMENT_GENERE', utilisateurId, demande.id, `Document généré: ${fichierPDF}`, transaction);

            // Notification email secondaire : ne bloque PAS l'opération métier,
            // mais tout échec est tracé dans le journal (identifiable + retentable).
            if (demande.etudiant?.email) {
                try {
                    await EmailSender.getInstance().sendMail({
                        to: demande.etudiant.email,
                        subject: "Document prêt",
                        text: `Votre document ${typeDocument?.libelle || ''} est prêt. Vous pouvez venir le retirer au secrétariat.`
                    });
                } catch (emailErr) {
                    console.error('[WORKFLOW][EMAIL] envoi impossible à', demande.etudiant.email, ':', emailErr);
                    await this.journaliser('EMAIL_ECHEC', utilisateurId, demande.id,
                        `Notification non envoyée à ${demande.etudiant.email}`, transaction);
                }
            }

            await transaction.commit();
            return updated;
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }

    static async confirmerImpression(demande: DemandeDocument, utilisateurId: number | null, ipAddress?: string | null): Promise<DemandeDocument> {
        if (!['approuve', 'document_pret'].includes(demande.statut)) {
            throw new ErreurWorkflow('STATUT_INVALIDE', "Le document doit être approuvé avant impression", 409);
        }
        if (!demande.fichierPDF) {
            throw new ErreurWorkflow('FICHIER_ABSENT', "Aucun fichier généré pour cette demande", 409);
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const locked = await DemandeDocument.findByPk(demande.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!locked) throw new ErreurWorkflow('DEMANDE_NOT_FOUND', 'Demande introuvable', 404);
            if (!['approuve', 'document_pret'].includes(locked.statut)) {
                throw new ErreurWorkflow('STATUT_INVALIDE', 'Le document n’est plus imprimable', 409);
            }
            if (!locked.fichierPDF) throw new ErreurWorkflow('FICHIER_ABSENT', 'Aucun fichier généré pour cette demande', 409);

            const nbImpressions = (locked.nbImpressions || 0) + 1;
            const random = crypto.randomBytes(18).toString('hex').toUpperCase();
            const numeroSerie = locked.numeroSerie || `ESE-${new Date().getUTCFullYear()}-${random}`;
            const verificationHash = locked.verificationHash || crypto.createHash('sha256').update(random).digest('hex');
            await this.ajouterSecuritePdf(locked.fichierPDF, numeroSerie, random, false);
            const updated = await demande.update({
                statut: 'imprime',
                dateImpression: new Date(),
                nbImpressions,
                numeroSerie,
                verificationHash
            }, { transaction });
            await this.journaliser(
                'DOCUMENT_IMPRIME',
                utilisateurId,
                demande.id,
                `Impression #${nbImpressions}`,
                transaction,
                { ipAddress: ipAddress || null, nombreImpressions: 1 }
            );
            await transaction.commit();
            return Object.assign(updated, { verificationToken: random });
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }

    static async confirmerReimpression(demande: DemandeDocument, utilisateurId: number | null, motif: string, ipAddress?: string | null): Promise<DemandeDocument> {
        const motifNettoye = String(motif || '').trim();
        if (motifNettoye.length < 5) {
            throw new ErreurWorkflow('MOTIF_REQUIS', 'Un motif d’au moins 5 caractères est obligatoire', 400);
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const locked = await DemandeDocument.findByPk(demande.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!locked) throw new ErreurWorkflow('DEMANDE_NOT_FOUND', 'Demande introuvable', 404);
            if (!['imprime', 'remis'].includes(locked.statut)) {
                throw new ErreurWorkflow('STATUT_INVALIDE', 'La réimpression exige un document imprimé ou remis', 409);
            }
            if (!locked.fichierPDF) throw new ErreurWorkflow('FICHIER_ABSENT', 'Aucun fichier généré pour cette demande', 409);

            const nbImpressions = (locked.nbImpressions || 0) + 1;
            const reprintToken = crypto.randomBytes(18).toString('hex').toUpperCase();
            await this.ajouterSecuritePdf(
                locked.fichierPDF,
                locked.numeroSerie || `ESE-${new Date().getUTCFullYear()}-${locked.id}`,
                reprintToken,
                true
            );
            const updated = await locked.update({
                nbImpressions,
                dateImpression: new Date(),
                verificationHash: crypto.createHash('sha256').update(reprintToken).digest('hex')
            }, { transaction });
            await this.journaliser(
                'DOCUMENT_REIMPRIME',
                utilisateurId,
                locked.id,
                `Duplicata — motif: ${motifNettoye}`,
                transaction,
                { ipAddress: ipAddress || null, motif: motifNettoye, nombreImpressions: 1 }
            );
            await transaction.commit();
            return updated;
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }

    static async confirmerRemise(demande: DemandeDocument, utilisateurId: number | null, retirantNom: string, signaturePath?: string | null, ipAddress?: string | null): Promise<DemandeDocument> {
        const nom = String(retirantNom || '').trim();
        if (nom.length < 2) {
            throw new ErreurWorkflow('RETIRANT_REQUIS', 'Le nom du retirant est obligatoire', 400);
        }
        if (!['imprime', 'remis'].includes(demande.statut)) {
            throw new ErreurWorkflow('STATUT_INVALIDE', "Seul un document imprimé peut être marqué remis", 409);
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const locked = await DemandeDocument.findByPk(demande.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!locked) throw new ErreurWorkflow('DEMANDE_NOT_FOUND', 'Demande introuvable', 404);
            if (!['imprime', 'remis'].includes(locked.statut)) {
                throw new ErreurWorkflow('STATUT_INVALIDE', 'Seul un document imprimé peut être marqué remis', 409);
            }
            const updated = await locked.update({
                statut: 'remis',
                dateRemise: new Date(),
                remisParId: utilisateurId,
                retirantNom: nom,
                signatureRemisePath: signaturePath || null
            }, { transaction });
            await DatabaseConnection.getInstance().sequelize.query(
                `INSERT INTO scol_document_remises
                 (demandeDocumentId, utilisateurId, retirantNom, dateRemise, signaturePath, createdAt, updatedAt)
                 VALUES (:demandeDocumentId, :utilisateurId, :retirantNom, :dateRemise, :signaturePath, NOW(), NOW())`,
                {
                    replacements: {
                        demandeDocumentId: locked.id,
                        utilisateurId,
                        retirantNom: nom,
                        dateRemise: new Date(),
                        signaturePath: signaturePath || null
                    },
                    transaction
                }
            );
            await this.journaliser('DOCUMENT_REMIS', utilisateurId, locked.id,
                `Document remis à ${nom}${signaturePath ? ' avec signature' : ''}`, transaction,
                { ipAddress: ipAddress || null });
            await transaction.commit();
            return updated;
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }

    static async rejeterDemande(demande: DemandeDocument, motif: string, utilisateurId: number | null): Promise<DemandeDocument> {
        if (['remise', 'rejetee', 'annulee'].includes(demande.statut)) {
            throw new ErreurWorkflow('STATUT_INVALIDE', `Une demande ${demande.statut} ne peut plus être rejetée`);
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            const updated = await demande.update({
                statut: 'rejetee',
                motifRejet: motif
            }, { transaction });
            await this.journaliser('DEMANDE_REJETEE', utilisateurId, demande.id, motif, transaction);
            await transaction.commit();
            return updated;
        } catch (e) {
            await transaction.rollback();
            throw e;
        }
    }
}
