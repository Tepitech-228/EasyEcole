import { Request, Response } from "express";
import { CountOptions, FindOptions, InferAttributes, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { DemandeDocument } from "../models/DemandeDocument";
import { TypeDocument } from "../models/TypeDocument";
import { DocumentDelivre } from "../models/DocumentDelivre";
import { DocumentPDFGenerator } from "../../../core/helpers/DocumentPDFGenerator";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { DossierEtudiant } from "../../inscription/models/DossierEtudiant";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { ArchiveGedService } from "../../../core/services/ArchiveGedService";
import { resolveStoredDocumentPath } from "../../../core/services/DocumentStorageService";
import { savePdf } from "../../../core/services/PdfStorageService";
import { SecretariatWorkflowService, ErreurWorkflow } from "../services/SecretariatWorkflowService";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { RecuCaisse } from "../models/RecuCaisse";
import { DemandeDocumentPiece } from "../models/DemandeDocumentPiece";
import { DemandeDocumentVote } from "../models/DemandeDocumentVote";
import { JournalCaisse } from "../models/JournalCaisse";
import { DemandeDocumentWorkflowService } from "../services/DemandeDocumentWorkflowService";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

const UPLOAD_DOCUMENTS_DIR = path.resolve(process.cwd(), 'storage', 'private', 'demandes-documents');
const STATUTS_MODIFIABLES_PAR_ETUDIANT = ['brouillon', 'rejetee'];
const ROLES_INTERNES_DOCUMENTS: string[] = [
    RolesUtilisateur.SECRETAIRE,
    RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
    RolesUtilisateur.INSTITUTION,
    RolesUtilisateur.ADMIN,
    RolesUtilisateur.COMITE_ORIENTATION,
    RolesUtilisateur.ESA_COMPTA,
    RolesUtilisateur.SUPERVISEUR_GENERAL
];
const SEMESTRES_DEMANDE_RELEVE = ['semestre1', 'semestre2', 'semestre3', 'semestre4', 'semestre5', 'semestre6'];

function fichiersCourantsParCle(pieces: DemandeDocumentPiece[]): Map<string, DemandeDocumentPiece> {
    return new Map(pieces.filter(piece => piece.estCourante).map(piece => [piece.cle, piece]));
}

function estTypeReleve(typeDocument: TypeDocument): boolean {
    const libelle = typeDocument.libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return libelle.includes('releve') && libelle.includes('note');
}

function nomFichierSecurise(nom: string): string {
    return path.basename(nom).replace(/[\r\n"\\]/g, '_').slice(0, 255) || 'piece';
}


export default class DemandeDocumentController {
    static async verifierDocumentParToken(req: Request, res: Response): Promise<Response> {
        const token = String(req.params.token || '').trim();
        if (!/^[a-f0-9]{36,128}$/i.test(token)) {
            return res.status(400).json({ success: false, valid: false, message: 'Code de vérification invalide' });
        }
        const verificationHash = crypto.createHash('sha256').update(token).digest('hex');
        try {
            const demande = await DemandeDocument.findOne({
                where: { verificationHash },
                include: [{ association: DemandeDocument.associations.typeDocument }]
            });
            if (!demande) {
                return res.status(404).json({ success: false, valid: false, message: 'Document introuvable ou falsifié' });
            }
            if (['rejetee', 'annulee'].includes(demande.statut)) {
                return res.status(410).json({ success: false, valid: false, message: 'Document révoqué' });
            }
            return res.status(200).json({
                success: true,
                valid: ['imprime', 'remis', 'approuve', 'document_pret'].includes(demande.statut),
                data: {
                    type: (demande as any).typeDocument?.libelle || 'Document',
                    dateCreation: demande.dateImpression || demande.approvedAt || demande.updatedAt,
                    statut: demande.statut,
                    duplicata: (demande.nbImpressions || 0) > 1
                }
            });
        } catch (error) {
            return res.status(500).json({ success: false, valid: false, message: 'Impossible de vérifier le document' });
        }
    }

    constructor() { }

    static async getAllDemandesDocument(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole
        if (role !== RolesUtilisateur.APPRENANT && !ROLES_INTERNES_DOCUMENTS.includes(role)) {
            return res.status(403).json({ success: false })
        }

        const page = parseInt(req.query.page as string) || 1
        const limit = Math.min(parseInt(req.query.limit as string) || 20, 100)
        const offset = (page - 1) * limit

        const where: any = {}

        if (req.query.statut) where.statut = req.query.statut
        if (req.query.typeDocumentId) where.typeDocumentId = req.query.typeDocumentId
        if (req.query.parcoursId) where.parcoursId = req.query.parcoursId
        if (req.query.niveauEtudeId) where.niveauEtudeId = req.query.niveauEtudeId
        if (req.query.anneeAcademiqueId) where.anneeAcademiqueId = req.query.anneeAcademiqueId
        if (req.query.classeId) where.classeId = req.query.classeId

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            where.etudiantId = (req as any).utilisateurId
        }
        const orderBy = (req.query.orderBy as string) || 'createdAt'
        const orderDir = (req.query.orderDir as string) || 'DESC'
        const order = [[orderBy, orderDir]] as any

        try {
            const recherche = String(req.query.search || '').trim()
            if (recherche && role !== RolesUtilisateur.APPRENANT) {
                const jeton = `%${recherche}%`
                const [utilisateurs, dossiers] = await Promise.all([
                    Utilisateur.findAll({
                        where: {
                            [Op.or]: [
                                { nom: { [Op.like]: jeton } },
                                { prenoms: { [Op.like]: jeton } },
                                { identifiant: { [Op.like]: jeton } }
                            ]
                        },
                        attributes: ['id'],
                        raw: true
                    }),
                    DossierEtudiant.findAll({
                        where: { matricule: { [Op.like]: jeton } },
                        attributes: ['utilisateurId'],
                        raw: true
                    })
                ])
                const etudiantIds = new Set<number>()
                utilisateurs.forEach(u => etudiantIds.add(Number(u.id)))
                dossiers.forEach(d => { if (d.utilisateurId) etudiantIds.add(Number(d.utilisateurId)) })
                where.etudiantId = { [Op.in]: [...etudiantIds] }
            }

            const { rows, count: total } = await DemandeDocument.findAndCountAll({
                where,
                include: [
                    { model: TypeDocument, as: 'typeDocument' },
                    { model: DocumentDelivre, as: 'documentDelivre' },
                    { model: Utilisateur, as: 'etudiant' },
                    { model: RecuCaisse, as: 'recuCaisse', required: false },
                    { model: DemandeDocumentPiece, as: 'pieces', where: { estCourante: true }, required: false }
                ],
                order,
                limit,
                offset,
                distinct: true
            })

            return res.status(200).json({
                data: rows,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            })
        } catch (error) {
            return res.status(500).json({ success: false, error })
        }
    }

    static async getFileImpression(req: Request, res: Response): Promise<Response> {
        const etat = String(req.query.etat || 'a_imprimer');
        if (!['a_imprimer', 'imprimes'].includes(etat)) {
            return res.status(400).json({ success: false, message: "État de file invalide" });
        }
        const role = req.utilisateurRole;
        const requestedSite = req.query.etablissementId;
        let scopedSiteId: number | undefined;
        if (requestedSite !== undefined && requestedSite !== null && requestedSite !== '') {
            if (
                typeof requestedSite !== 'string'
                || !/^\d+$/.test(requestedSite)
                || !Number.isSafeInteger(Number(requestedSite))
                || Number(requestedSite) <= 0
            ) {
                return res.status(400).json({ success: false, message: "Identifiant du site invalide" });
            }
            scopedSiteId = Number(requestedSite);
        }
        if (role !== RolesUtilisateur.ADMIN) {
            const activeSiteId = Number(req.etablissementId);
            if (!Number.isSafeInteger(activeSiteId) || activeSiteId <= 0) {
                return res.status(403).json({ success: false, message: "Sélectionnez un site autorisé pour consulter la file d'impression" });
            }
            if (scopedSiteId !== undefined && scopedSiteId !== activeSiteId) {
                return res.status(403).json({ success: false, message: "Vous ne pouvez consulter que la file de votre site actif" });
            }
            scopedSiteId = activeSiteId;
        }
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
        try {
            const typeDocumentId = Number(req.query.typeDocumentId);
            const classeId = Number(req.query.classeId);
            const niveauEtudeId = Number(req.query.niveauEtudeId);
            const parcoursId = Number(req.query.parcoursId);
            const statutDemande = String(req.query.statut || '');
            const reimpressionsOnly = req.query.reimpressionsOnly === 'true';
            const dateDebut = String(req.query.dateDebut || '');
            const dateFin = String(req.query.dateFin || '');
            const recherche = String(req.query.recherche || '').trim().slice(0, 100);
            if (statutDemande && !['imprime', 'remis'].includes(statutDemande)) {
                return res.status(400).json({ success: false, message: "Statut de file invalide" });
            }
            if (reimpressionsOnly && etat !== 'imprimes') {
                return res.status(400).json({ success: false, message: "Le filtre duplicata exige l’historique des impressions" });
            }
            let filteredEtudiantIds: Set<number> | null = null;
            const intersectEtudiantIds = (current: Set<number> | null, ids: number[]): Set<number> => {
                if (current === null) return new Set(ids);
                const matchingIds = new Set(ids);
                return new Set(Array.from(current).filter(id => matchingIds.has(id)));
            };
            const cursusWhere: Record<string, number> = {};
            if (Number.isInteger(classeId) && classeId > 0) cursusWhere.classeId = classeId;
            if (Number.isInteger(niveauEtudeId) && niveauEtudeId > 0) cursusWhere.niveauEtudeId = niveauEtudeId;
            if (Number.isInteger(parcoursId) && parcoursId > 0) cursusWhere.parcoursId = parcoursId;
            if (scopedSiteId !== undefined) cursusWhere.etablissementId = scopedSiteId;
            if (Object.keys(cursusWhere).length > 0) {
                const cursusRows = await CursusApprenant.findAll({
                    where: cursusWhere,
                    attributes: ['utilisateurId'],
                });
                filteredEtudiantIds = intersectEtudiantIds(
                    filteredEtudiantIds,
                    cursusRows.map(cursus => Number(cursus.utilisateurId))
                );
            }
            if (recherche) {
                const [matchingUsers, matchingDossiers] = await Promise.all([
                    Utilisateur.findAll({
                        where: {
                            [Op.or]: [
                                { nom: { [Op.like]: `%${recherche}%` } },
                                { prenoms: { [Op.like]: `%${recherche}%` } },
                                { identifiant: { [Op.like]: `%${recherche}%` } },
                            ],
                        },
                        attributes: ['id'],
                    }),
                    DossierEtudiant.findAll({
                        where: { matricule: { [Op.like]: `%${recherche}%` } },
                        attributes: ['utilisateurId'],
                    }),
                ]);
                filteredEtudiantIds = intersectEtudiantIds(
                    filteredEtudiantIds,
                    [
                        ...matchingUsers.map(utilisateur => Number(utilisateur.id)),
                        ...matchingDossiers.map(dossier => Number(dossier.utilisateurId)),
                    ]
                );
            }
            if (filteredEtudiantIds && filteredEtudiantIds.size === 0) {
                return res.status(200).json({
                    data: [],
                    pagination: { page, limit, total: 0, totalPages: 0 },
                });
            }
            const statutWhere = etat === 'a_imprimer'
                ? { statut: { [Op.in]: ['approuve', 'document_pret'] } }
                : {
                    statut: statutDemande
                        ? statutDemande
                        : { [Op.in]: ['imprime', 'remis'] }
                };
            const where: any = {
                ...statutWhere,
                fichierPDF: { [Op.ne]: null },
                ...(Number.isInteger(typeDocumentId) && typeDocumentId > 0 ? { typeDocumentId } : {}),
                ...(reimpressionsOnly ? { nbImpressions: { [Op.gt]: 1 } } : {}),
                ...(filteredEtudiantIds ? { etudiantId: { [Op.in]: Array.from(filteredEtudiantIds) } } : {}),
                ...(etat === 'a_imprimer' ? { dateImpression: { [Op.is]: null } } : {}),
            };
            if (dateDebut || dateFin) {
                const start = dateDebut ? new Date(dateDebut) : null;
                const end = dateFin ? new Date(dateFin) : null;
                if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) {
                    return res.status(400).json({ success: false, message: "La période sélectionnée est invalide" });
                }
                if (end) end.setHours(23, 59, 59, 999);
                const dateRange: Record<symbol, Date> = {};
                if (start) dateRange[Op.gte] = start;
                if (end) dateRange[Op.lte] = end;
                if (etat === 'a_imprimer') {
                    where[Op.and] = [{
                        [Op.or]: [
                            { approvedAt: dateRange },
                            { approvedAt: { [Op.is]: null }, dateGeneration: dateRange },
                        ],
                    }];
                } else {
                    where.dateImpression = dateRange;
                }
            }
            const { rows, count } = await DemandeDocument.findAndCountAll({
                where,
                include: [
                    { association: DemandeDocument.associations.typeDocument },
                    { association: DemandeDocument.associations.etudiant }
                ],
                order: [['dateGeneration', 'DESC'], ['createdAt', 'DESC']],
                limit,
                offset: (page - 1) * limit,
                distinct: true
            });
            const utilisateurIds = Array.from(new Set(rows.map(demande => Number(demande.etudiantId))));
            const [cursusRows, dossiers] = utilisateurIds.length > 0
                ? await Promise.all([
                    CursusApprenant.findAll({
                    where: { utilisateurId: { [Op.in]: utilisateurIds } },
                    include: [
                        CursusApprenant.associations.parcours,
                        CursusApprenant.associations.niveauEtude,
                        CursusApprenant.associations.classe,
                        CursusApprenant.associations.etablissement,
                    ],
                    order: [['updatedAt', 'DESC']],
                    }),
                    DossierEtudiant.findAll({
                        where: { utilisateurId: { [Op.in]: utilisateurIds } },
                        attributes: ['utilisateurId', 'matricule'],
                    }),
                ])
                : [[], []];
            const approverIds = Array.from(new Set(rows
                .map(demande => Number(demande.approvedById))
                .filter(id => Number.isInteger(id) && id > 0)));
            const approvers = approverIds.length > 0
                ? await Utilisateur.findAll({
                    where: { id: { [Op.in]: approverIds } },
                    attributes: ['id', 'nom', 'prenoms'],
                })
                : [];
            const data = rows.map(demande => {
                const cursus = cursusRows.find(item =>
                    Number(item.utilisateurId) === Number(demande.etudiantId)
                    && (!demande.parcoursId || Number(item.parcoursId) === Number(demande.parcoursId))
                    && (!demande.anneeAcademiqueId || Number(item.anneeAcademiqueId) === Number(demande.anneeAcademiqueId))
                ) || cursusRows.find(item => Number(item.utilisateurId) === Number(demande.etudiantId));
                const approver = approvers.find(item => Number(item.id) === Number(demande.approvedById));
                const dossier = dossiers.find(item => Number(item.utilisateurId) === Number(demande.etudiantId));
                const cursusData = cursus as any;
                return {
                    ...demande.toJSON(),
                    matricule: dossier?.matricule || '',
                    filiere: cursusData?.parcours?.titre || cursusData?.intituleParcours || '',
                    parcoursId: cursusData?.parcoursId || demande.parcoursId,
                    niveau: cursusData?.niveauEtude?.libelle || '',
                    niveauEtudeId: cursusData?.niveauEtudeId || null,
                    classe: cursusData?.classe?.libelle || '',
                    classeId: demande.classeId || cursusData?.classeId || null,
                    pole: cursusData?.etablissement?.nom || cursusData?.etablissement?.libelle || '',
                    etablissementId: cursusData?.etablissementId || null,
                    approbateur: approver
                        ? `${approver.nom || ''} ${approver.prenoms || ''}`.trim()
                        : null,
                };
            });
            return res.status(200).json({
                data,
                pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) }
            });
        } catch (error) {
            console.error('[SECRETARIAT][printQueue]', error);
            return res.status(500).json({ success: false, message: "Impossible de charger la file d'impression" });
        }
    }

    static async getAutorisationsProvisoires(req: Request, res: Response): Promise<Response> {
        try {
            const type = await TypeDocument.findOne({ where: { libelle: "Autorisation provisoire d'inscription" } });
            if (!type) return res.status(200).json({ data: [], pagination: { total: 0, page: 1, totalPages: 0 } });
            const autorisations = await DemandeDocument.findAll({
                where: { typeDocumentId: type.id, source: 'automatique' },
                include: [{ association: DemandeDocument.associations.etudiant, attributes: ['id', 'nom', 'prenoms', 'identifiant'] }],
                order: [['createdAt', 'DESC']],
            });
            const utilisateurIds = autorisations.map(demande => demande.etudiantId);
            const cursus = utilisateurIds.length > 0
                ? await CursusApprenant.findAll({
                    where: { utilisateurId: { [Op.in]: utilisateurIds } },
                    include: [
                        CursusApprenant.associations.demandeInscription,
                        CursusApprenant.associations.parcours,
                        CursusApprenant.associations.anneeAcademique,
                    ],
                })
                : [];
            const demandes = autorisations
                .map(demande => {
                    const cursusEtudiant = cursus.find(item =>
                        Number(item.utilisateurId) === Number(demande.etudiantId)
                        && (!demande.anneeAcademiqueId || Number(item.anneeAcademiqueId) === Number(demande.anneeAcademiqueId))
                        && (!demande.parcoursId || Number(item.parcoursId) === Number(demande.parcoursId))
                        );
                    if (!cursusEtudiant) return null;
                    const demandeInscription = cursusEtudiant.demandeInscription as any;
                    return {
                        ...demande.toJSON(),
                        matricule: demandeInscription?.matricule || null,
                        parcoursLibelle: (cursusEtudiant as any).parcours?.titre || cursusEtudiant.intituleParcours,
                        anneeLibelle: (cursusEtudiant as any).anneeAcademique?.libelle || null,
                    };
                })
                .filter(Boolean);
            return res.status(200).json({ data: demandes, pagination: { total: demandes.length, page: 1, totalPages: 1 } });
        } catch (error) {
            return res.status(500).json({ success: false, message: "Erreur lors du chargement des autorisations provisoires" });
        }
    }

    static async telechargerAutorisationProvisoire(req: Request, res: Response): Promise<Response | void> {
        try {
            const demande = await DemandeDocument.findByPk(req.params.id);
            if (!demande || demande.source !== 'automatique' || !demande.fichierPDF) {
                return res.status(404).json({ success: false, message: "Autorisation provisoire introuvable" });
            }
            const fichier = resolveStoredDocumentPath(demande.fichierPDF, [
                path.resolve(process.cwd(), 'public', 'scolarite', 'documents'),
                path.resolve(process.cwd(), 'public', 'inscription', 'autorisations'),
                path.resolve(process.cwd(), 'storage', 'docgen'),
            ]);
            if (!fichier) return res.status(404).json({ success: false, message: "Fichier PDF indisponible" });
            return await new Promise<void>((resolve) => {
                res.download(fichier, `autorisation-provisoire-${demande.numeroDemande || demande.id}.pdf`, (error) => {
                    if (error) {
                        console.error('[autorisationProvisoire][download]', error);
                        if (!res.headersSent) {
                            res.status(500).json({ success: false, message: "Téléchargement impossible" });
                        }
                    }
                    resolve();
                });
            });
        } catch (error) {
            console.error('[autorisationProvisoire]', error);
            if (!res.headersSent) return res.status(500).json({ success: false, message: "Téléchargement impossible" });
        }
    }

    static async getDemandeDocument(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<DemandeDocument>> = {
            where: { id: req.params.id },
            include: [
                { model: TypeDocument, as: 'typeDocument' },
                { model: DocumentDelivre, as: 'documentDelivre' },
                { model: DemandeDocumentPiece, as: 'pieces', where: { estCourante: true }, required: false }
            ]
        }

        try {
            const demande: DemandeDocument | null = await DemandeDocument.findOne(options);

            if (demande == null)
                return res.status(404).json({ success: false, message: "Demande non trouvée" });

            const role = (req as any).utilisateurRole;
            const proprietaire = role === RolesUtilisateur.APPRENANT && demande.etudiantId === (req as any).utilisateurId;
            const rolesInternes = [
                RolesUtilisateur.SECRETAIRE, RolesUtilisateur.INSTITUTION,
                RolesUtilisateur.ADMIN, RolesUtilisateur.COMITE_ORIENTATION,
                RolesUtilisateur.ESA_COMPTA
            ];
            if (!proprietaire && !rolesInternes.includes(role)) return res.status(403).json({ success: false });

            return res.status(200).send(demande);
        } catch (error) {
            return res.status(500).json({ success: false, error: error });
        }
    }

    static async createDemandeDocument(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        const typeDocumentId = Number(req.body.typeDocumentId);
        if (!Number.isInteger(typeDocumentId) || typeDocumentId <= 0) {
            return res.status(400).json({ success: false, message: "typeDocumentId invalide" });
        }

        try {
            const typeDocument = await TypeDocument.findByPk(typeDocumentId);
            if (!typeDocument || !typeDocument.actif) {
                return res.status(404).json({ success: false, message: "Type de document indisponible" });
            }

            const montant = Number(typeDocument.frais) || 0;
            const etudiantId = Number((req as any).utilisateurId);
            const estReleve = estTypeReleve(typeDocument);
            const selectedYearId = Number(req.body.anneeAcademiqueId);
            const semestre = String(req.body.semestre || '').trim();
            let cursus = null;

            if (estReleve) {
                if (!Number.isInteger(selectedYearId) || selectedYearId <= 0
                    || !SEMESTRES_DEMANDE_RELEVE.includes(semestre)) {
                    return res.status(400).json({
                        success: false,
                        message: "Pour un relevé de notes, sélectionnez l'année académique et le semestre concernés"
                    });
                }
                cursus = await CursusApprenant.findOne({
                    where: { utilisateurId: etudiantId, anneeAcademiqueId: selectedYearId },
                    order: [['createdAt', 'DESC']]
                });
                if (!cursus) {
                    return res.status(400).json({
                        success: false,
                        message: "Aucun cursus n'est enregistré pour l'année académique sélectionnée"
                    });
                }
            } else {
                cursus = await CursusApprenant.findOne({
                    where: { utilisateurId: etudiantId },
                    order: [['createdAt', 'DESC']]
                });
            }

            const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
            let copiedReceiptPath: string | null = null;
            try {
                let recu: RecuCaisse | null = null;
                if (montant > 0) {
                    const recuCaisseId = Number(req.body.recuCaisseId);
                    if (!Number.isInteger(recuCaisseId) || recuCaisseId <= 0) {
                        await transaction.rollback();
                        return res.status(409).json({
                            success: false,
                            code: 'DOCUMENT_PAYMENT_REQUIRED',
                            message: "Un reçu de paiement valide est requis avant de demander ce document"
                        });
                    }

                    recu = await RecuCaisse.findOne({
                        where: {
                            id: recuCaisseId,
                            etudiantId,
                            typeDocumentId: typeDocument.id,
                            demandeDocumentId: null,
                            fichierPDF: { [Op.ne]: null }
                        },
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    });
                    if (!recu) {
                        await transaction.rollback();
                        return res.status(409).json({
                            success: false,
                            code: 'DOCUMENT_PAYMENT_NOT_AVAILABLE',
                            message: "Ce reçu n'est pas disponible pour votre compte ou a déjà été utilisé"
                        });
                    }
                    const receiptSourcePath = resolveStoredDocumentPath(recu.fichierPDF || '');
                    if (!receiptSourcePath) {
                        await transaction.rollback();
                        return res.status(409).json({
                            success: false,
                            code: 'DOCUMENT_RECEIPT_FILE_MISSING',
                            message: "Le PDF du reçu est indisponible. Contactez le service de recouvrement."
                        });
                    }
                    await fs.promises.mkdir(UPLOAD_DOCUMENTS_DIR, { recursive: true });
                    copiedReceiptPath = path.join(UPLOAD_DOCUMENTS_DIR, `${crypto.randomBytes(24).toString('hex')}.pdf`);
                    await fs.promises.copyFile(receiptSourcePath, copiedReceiptPath);
                }

                const demande = await DemandeDocument.create({
                    etudiantId,
                    typeDocumentId: typeDocument.id,
                    statut: 'brouillon',
                    etapeWizard: 1,
                    source: 'demande_etudiant',
                    montant: recu ? Number(recu.montant) : montant,
                    fraisPayes: montant <= 0 || !!recu,
                    paiementId: recu?.id || null,
                    recuCaisseId: recu?.id || null,
                    datePaiement: recu?.datePaiement || null,
                    modePaiement: recu?.modePaiement || null,
                    numeroRecu: recu?.numero || null,
                    referencePaiement: recu?.referencePaiement || null,
                    caissierId: recu?.caissierId || null,
                    compteProduit: '704',
                    ...(cursus ? {
                        parcoursId: cursus.parcoursId ? Number(cursus.parcoursId) : null,
                        niveauEtudeId: cursus.niveauEtudeId ? Number(cursus.niveauEtudeId) : null,
                        classeId: cursus.classeId ? Number(cursus.classeId) : null,
                        anneeAcademiqueId: estReleve ? selectedYearId : (cursus.anneeAcademiqueId ? Number(cursus.anneeAcademiqueId) : null)
                    } : {}),
                    ...(estReleve ? { semestre } : {})
                }, { transaction });

                if (recu && copiedReceiptPath) {
                    await DemandeDocumentPiece.create({
                        demandeId: demande.id,
                        cle: 'bordereau',
                        libelle: 'Reçu de paiement',
                        nomOriginal: `RCU-${nomFichierSecurise(recu.numero)}.pdf`,
                        cheminFichier: copiedReceiptPath,
                        typeMime: 'application/pdf',
                        tailleOctets: (await fs.promises.stat(copiedReceiptPath)).size,
                        version: 1,
                        estCourante: true,
                        statutAudit: 'validee',
                        motifRejet: null
                    }, { transaction });
                    await recu.update({ demandeDocumentId: demande.id }, { transaction });
                    await JournalCaisse.update(
                        { demandeDocumentId: demande.id },
                        { where: { recuId: recu.id }, transaction }
                    );
                }

                await transaction.commit();
                return res.status(201).send(demande);
            } catch (error) {
                await transaction.rollback().catch(rollbackError =>
                    console.error('[DEMANDE_DOC][createDraft] rollback failed', rollbackError)
                );
                if (copiedReceiptPath) {
                    await fs.promises.unlink(copiedReceiptPath).catch(unlinkError => {
                        if ((unlinkError as NodeJS.ErrnoException).code !== 'ENOENT') {
                            console.error('[DEMANDE_DOC][createDraft] receipt copy cleanup failed', unlinkError);
                        }
                    });
                }
                throw error;
            }
        } catch (error) {
            console.error('[DEMANDE_DOC][createDraft]', error);
            return res.status(500).json({ success: false, message: "Impossible de créer le brouillon" });
        }
    }

    static async getMesPaiementsDisponibles(req: Request, res: Response): Promise<Response> {
        if ((req as any).utilisateurRole !== RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false, message: "Accès réservé aux apprenants" });
        }
        const typeDocumentId = Number(req.query.typeDocumentId);
        if (!Number.isInteger(typeDocumentId) || typeDocumentId <= 0) {
            return res.status(400).json({ success: false, message: "typeDocumentId invalide" });
        }
        try {
            const typeDocument = await TypeDocument.findOne({
                where: { id: typeDocumentId, actif: true, frais: { [Op.gt]: 0 } },
                attributes: ['id', 'frais']
            });
            if (!typeDocument) {
                return res.status(404).json({ success: false, message: "Type de document payant indisponible" });
            }
            const recus = await RecuCaisse.findAll({
                where: {
                    etudiantId: (req as any).utilisateurId,
                    typeDocumentId,
                    demandeDocumentId: null,
                    fichierPDF: { [Op.ne]: null }
                },
                attributes: ['id', 'numero', 'montant', 'datePaiement', 'modePaiement'],
                order: [['datePaiement', 'DESC']]
            });
            return res.status(200).json(recus);
        } catch (error) {
            console.error('[DEMANDE_DOC][availableReceipts]', error);
            return res.status(500).json({ success: false, message: "Impossible de charger vos reçus disponibles" });
        }
    }

    static async sauvegarderProgressionWizard(req: Request, res: Response): Promise<Response> {
        const demande = await DemandeDocument.findByPk(req.params.id);
        if (!demande) return res.status(404).json({ success: false, message: "Demande non trouvée" });
        if (demande.etudiantId !== (req as any).utilisateurId || (req as any).utilisateurRole !== RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false });
        }
        if (!STATUTS_MODIFIABLES_PAR_ETUDIANT.includes(demande.statut)) {
            return res.status(409).json({ success: false, message: "Cette demande n'est plus modifiable" });
        }

        const etape = Number(req.body.etapeWizard);
        if (!Number.isInteger(etape) || etape < 1 || etape > 3) {
            return res.status(400).json({ success: false, message: "Étape du wizard invalide" });
        }
        try {
            await demande.update({ etapeWizard: etape });
            return res.status(200).json(demande);
        } catch (error) {
            console.error(`[DEMANDE_DOC][saveStep] id=${demande.id}`, error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer la progression" });
        }
    }

    static async televerserPieceDemande(req: Request, res: Response): Promise<Response> {
        const demande = await DemandeDocument.findByPk(req.params.id, {
            include: [{ model: TypeDocument, as: 'typeDocument' }]
        });
        if (!demande) return res.status(404).json({ success: false, message: "Demande non trouvée" });
        if (demande.etudiantId !== (req as any).utilisateurId || (req as any).utilisateurRole !== RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false });
        }
        if (!STATUTS_MODIFIABLES_PAR_ETUDIANT.includes(demande.statut)) {
            return res.status(409).json({ success: false, message: "Cette demande n'est plus modifiable" });
        }
        if (!req.file) return res.status(400).json({ success: false, message: "Fichier requis" });

        const cle = String(req.body.cle || '').trim();
        const typeDocument = demande.typeDocument;
        const piecesRequises = Array.isArray(typeDocument?.piecesRequises) ? typeDocument.piecesRequises : [];
        const pieceConfiguree = piecesRequises.find(piece => piece.cle === cle);
        const estBordereau = cle === 'bordereau' && Number(demande.montant) > 0;
        if (!pieceConfiguree && !estBordereau) {
            return res.status(400).json({ success: false, message: "Cette pièce n'est pas requise pour la demande" });
        }

        const file = req.file;
        const signatures: Record<string, { signature: number[]; extension: string }> = {
            'application/pdf': { signature: [0x25, 0x50, 0x44, 0x46], extension: '.pdf' },
            'image/jpeg': { signature: [0xff, 0xd8, 0xff], extension: '.jpg' },
            'image/png': { signature: [0x89, 0x50, 0x4e, 0x47], extension: '.png' }
        };
        const signature = signatures[file.mimetype];
        if (!signature || !signature.signature.every((byte, index) => file.buffer[index] === byte)) {
            return res.status(400).json({ success: false, message: "Format de fichier invalide (PDF, JPG ou PNG requis)" });
        }

        const fichierId = crypto.randomBytes(24).toString('hex');
        const cheminFichier = path.join(UPLOAD_DOCUMENTS_DIR, `${fichierId}${signature.extension}`);
        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        try {
            await fs.promises.mkdir(UPLOAD_DOCUMENTS_DIR, { recursive: true });
            await fs.promises.writeFile(cheminFichier, file.buffer, { flag: 'wx' });
            const precedente = await DemandeDocumentPiece.findOne({
                where: { demandeId: demande.id, cle, estCourante: true },
                transaction
            });
            const version = precedente ? precedente.version + 1 : 1;
            await DemandeDocumentPiece.update(
                { estCourante: false },
                { where: { demandeId: demande.id, cle, estCourante: true }, transaction }
            );
            const piece = await DemandeDocumentPiece.create({
                demandeId: demande.id,
                cle,
                libelle: estBordereau ? 'Bordereau de paiement' : pieceConfiguree!.libelle,
                nomOriginal: nomFichierSecurise(file.originalname),
                cheminFichier,
                typeMime: file.mimetype,
                tailleOctets: file.size,
                version,
                estCourante: true,
                statutAudit: 'en_attente',
                motifRejet: null
            }, { transaction });
            await transaction.commit();
            return res.status(201).json(piece);
        } catch (error) {
            await transaction.rollback();
            try { await fs.promises.unlink(cheminFichier); } catch (unlinkError: any) {
                if (unlinkError.code !== 'ENOENT') console.error('[DEMANDE_DOC][uploadCleanup]', unlinkError);
            }
            console.error(`[DEMANDE_DOC][uploadPiece] id=${demande.id} cle=${cle}`, error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer cette pièce" });
        }
    }

    static async soumettreDemandeWizard(req: Request, res: Response): Promise<Response> {
        const demande = await DemandeDocument.findByPk(req.params.id, {
            include: [
                { model: TypeDocument, as: 'typeDocument' },
                { model: DemandeDocumentPiece, as: 'pieces', where: { estCourante: true }, required: false }
            ]
        });
        if (!demande) return res.status(404).json({ success: false, message: "Demande non trouvée" });
        if (demande.etudiantId !== (req as any).utilisateurId || (req as any).utilisateurRole !== RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false });
        }
        if (!STATUTS_MODIFIABLES_PAR_ETUDIANT.includes(demande.statut)) {
            return res.status(409).json({ success: false, message: "Cette demande ne peut pas être soumise depuis son état actuel" });
        }

        const piecesCourantes = fichiersCourantsParCle((demande as any).pieces || []);
        if (Number(demande.montant) > 0) {
            const recuValide = demande.fraisPayes && demande.recuCaisseId
                ? await RecuCaisse.findOne({
                    where: {
                        id: demande.recuCaisseId,
                        demandeDocumentId: demande.id,
                        etudiantId: demande.etudiantId,
                        typeDocumentId: demande.typeDocumentId,
                        montant: Number(demande.montant),
                        fichierPDF: { [Op.ne]: null }
                    }
                })
                : null;
            if (!recuValide) {
                return res.status(409).json({
                    success: false,
                    code: 'DOCUMENT_PAYMENT_REQUIRED',
                    message: "Un reçu du service de recouvrement correspondant à cette demande est requis avant la soumission"
                });
            }
        }
        const piecesRequises = (demande.typeDocument?.piecesRequises || [])
            .filter(piece => piece.obligatoire !== false);
        const manquantes = piecesRequises
            .filter(piece => !piecesCourantes.has(piece.cle) || piecesCourantes.get(piece.cle)?.statutAudit === 'rejetee')
            .map(piece => piece.libelle);
        if (Number(demande.montant) > 0
            && (!piecesCourantes.has('bordereau') || piecesCourantes.get('bordereau')?.statutAudit === 'rejetee')) {
            manquantes.push('Bordereau de paiement');
        }
        for (const piece of piecesCourantes.values()) {
            if (piece.statutAudit === 'rejetee' && !manquantes.includes(piece.libelle)) manquantes.push(piece.libelle);
        }
        if (manquantes.length > 0) {
            return res.status(400).json({
                success: false,
                message: `Pièces obligatoires manquantes : ${manquantes.join(', ')}`
            });
        }

        try {
            await demande.update({
                statut: 'soumise',
                etapeWizard: 3,
                motifRejet: null,
                tourComite: demande.statut === 'rejetee' ? demande.tourComite + 1 : demande.tourComite
            });
            await DemandeDocumentWorkflowService.promouvoirAuComiteSiPret(demande.id);
            const demandeMiseAJour = await DemandeDocument.findByPk(demande.id);
            return res.status(200).json(demandeMiseAJour || demande);
        } catch (error) {
            console.error(`[DEMANDE_DOC][submitWizard] id=${demande.id}`, error);
            return res.status(500).json({ success: false, message: "Impossible de soumettre cette demande" });
        }
    }

    static async telechargerPieceDemande(req: Request, res: Response): Promise<Response | void> {
        const piece = await DemandeDocumentPiece.findOne({
            where: { id: req.params.pieceId, demandeId: req.params.id, estCourante: true },
            include: [{ model: DemandeDocument, as: 'demande' }]
        });
        if (!piece?.demande) return res.status(404).json({ success: false, message: "Pièce introuvable" });

        const role = (req as any).utilisateurRole;
        const estProprietaire = role === RolesUtilisateur.APPRENANT && piece.demande.etudiantId === (req as any).utilisateurId;
        const rolesInternes = [
            RolesUtilisateur.SECRETAIRE, RolesUtilisateur.INSTITUTION,
            RolesUtilisateur.ADMIN, RolesUtilisateur.COMITE_ORIENTATION,
            RolesUtilisateur.ESA_COMPTA
        ];
        if (!estProprietaire && !rolesInternes.includes(role)) return res.status(403).json({ success: false });

        const chemin = path.resolve(piece.cheminFichier);
        if (!chemin.startsWith(`${UPLOAD_DOCUMENTS_DIR}${path.sep}`) || !fs.existsSync(chemin)) {
            return res.status(404).json({ success: false, message: "Fichier indisponible" });
        }
        res.type(piece.typeMime);
        res.setHeader('Content-Disposition', `inline; filename="${nomFichierSecurise(piece.nomOriginal)}"`);
        return res.sendFile(chemin);
    }

    static async telechargerDocumentPret(req: Request, res: Response): Promise<Response | void> {
        const demande = await DemandeDocument.findByPk(req.params.id);
        if (!demande) return res.status(404).json({ success: false, message: "Demande non trouvée" });
        const statutsAvecDocumentGenere = ['document_pret', 'imprime', 'remis', 'remise', 'delivree', 'paye'];
        if (!statutsAvecDocumentGenere.includes(demande.statut) || !demande.fichierPDF) {
            return res.status(409).json({ success: false, message: "Le document n'est pas encore disponible" });
        }
        const role = (req as any).utilisateurRole;
        const proprietaire = role === RolesUtilisateur.APPRENANT && demande.etudiantId === (req as any).utilisateurId;
        const rolesInternes = [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN];
        if (!proprietaire && !rolesInternes.includes(role)) return res.status(403).json({ success: false });

        // Nouveaux PDF : documents/created/... ; anciens PDF : nom de fichier
        // isolé dans public/scolarite/documents (compatibilité ascendante).
        const fichier = resolveStoredDocumentPath(demande.fichierPDF, [
            path.resolve(process.cwd(), 'public', 'scolarite', 'documents'),
        ]);
        if (!fichier) {
            return res.status(404).json({ success: false, message: "Fichier PDF indisponible" });
        }
        res.type('application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="document-${demande.numeroDemande || demande.id}.pdf"`);
        return res.sendFile(fichier);
    }

    static async auditerPieceDemandeDocument(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole;
        if (![RolesUtilisateur.SECRETAIRE, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN].includes(role)) {
            return res.status(403).json({ success: false });
        }
        const statutAudit = req.body.statutAudit;
        const motif = String(req.body.motif || '').trim();
        if (!['validee', 'rejetee'].includes(statutAudit)) {
            return res.status(400).json({ success: false, message: "Décision d'audit invalide" });
        }
        if (statutAudit === 'rejetee' && !motif) {
            return res.status(400).json({ success: false, message: "Un motif est requis pour refuser une pièce" });
        }

        const demande = await DemandeDocument.findByPk(req.params.id);
        if (!demande) return res.status(404).json({ success: false, message: "Demande non trouvée" });
        if (!['soumise', 'paye'].includes(demande.statut)) {
            return res.status(409).json({ success: false, message: "Les pièces de cette demande ne sont pas en cours d'audit" });
        }

        const piece = await DemandeDocumentPiece.findOne({
            where: { id: req.params.pieceId, demandeId: demande.id, estCourante: true }
        });
        if (!piece) return res.status(404).json({ success: false, message: "Pièce courante introuvable" });

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        let transactionCommitted = false;
        try {
            await piece.update({
                statutAudit,
                motifRejet: statutAudit === 'rejetee' ? motif.slice(0, 255) : null
            }, { transaction });
            if (statutAudit === 'rejetee') {
                await demande.update({
                    statut: 'rejetee',
                    motifRejet: motif.slice(0, 255)
                }, { transaction });
            }
            await transaction.commit();
            transactionCommitted = true;
        } catch (error) {
            if (!transactionCommitted) {
                await transaction.rollback().catch(rollbackError =>
                    console.error(`[DEMANDE_DOC][auditPiece] rollback demande=${demande.id}`, rollbackError)
                );
            }
            console.error(`[DEMANDE_DOC][auditPiece] demande=${demande.id} piece=${piece.id}`, error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer l'audit" });
        }

        try {
            const transmiseAuComite = statutAudit === 'validee'
                ? await DemandeDocumentWorkflowService.promouvoirAuComiteSiPret(demande.id)
                : false;
            return res.status(200).json({
                success: true,
                piece,
                statut: demande.statut,
                transmiseAuComite
            });
        } catch (error) {
            console.error(`[DEMANDE_DOC][advanceAfterAudit] demande=${demande.id} piece=${piece.id}`, error);
            return res.status(500).json({ success: false, message: "Audit enregistré, mais l'étape suivante n'a pas pu être activée" });
        }
    }

    static async listerDemandesComiteDocuments(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole;
        if (role !== RolesUtilisateur.COMITE_ORIENTATION && role !== RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false });
        }
        try {
            const votesRequis = await Utilisateur.count({
                where: { role: RolesUtilisateur.COMITE_ORIENTATION, deletedAt: null }
            });
            const demandes = await DemandeDocument.findAll({
                where: { statut: 'en_comite' },
                include: [
                    { model: TypeDocument, as: 'typeDocument' },
                    { model: Utilisateur, as: 'etudiant', attributes: ['id', 'nom', 'prenoms', 'identifiant'] },
                    {
                        model: DemandeDocumentVote,
                        as: 'votesComite',
                        required: false
                    },
                    {
                        model: DemandeDocumentPiece,
                        as: 'pieces',
                        where: { estCourante: true },
                        required: false
                    }
                ],
                order: [['createdAt', 'ASC']]
            });
            const data = demandes.map(demande => {
                const json: any = demande.toJSON();
                json.votesComite = (json.votesComite || []).filter((vote: any) => vote.tour === demande.tourComite);
                json.votesRequis = votesRequis;
                return json;
            });
            return res.status(200).json({ data });
        } catch (error) {
            console.error('[DEMANDE_DOC][listCommittee]', error);
            return res.status(500).json({ success: false, message: 'Impossible de charger les demandes du comité' });
        }
    }

    static async deciderComiteDemandeDocument(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole;
        const membreId = Number((req as any).utilisateurId);
        if (role !== RolesUtilisateur.COMITE_ORIENTATION) return res.status(403).json({ success: false });

        const decision = req.body.decision;
        const motif = String(req.body.motif || '').trim();
        if (!['valider', 'corriger'].includes(decision)) {
            return res.status(400).json({ success: false, message: "Décision du comité invalide" });
        }
        if (decision === 'corriger' && !motif) {
            return res.status(400).json({ success: false, message: "Un motif de correction est requis" });
        }

        const membreActif = await Utilisateur.findOne({
            where: { id: membreId, role: RolesUtilisateur.COMITE_ORIENTATION, deletedAt: null }
        });
        if (!membreActif) return res.status(403).json({ success: false, message: "Membre du comité inactif" });

        const sequelize = DatabaseConnection.getInstance().sequelize;
        const transaction = await sequelize.transaction();
        let transactionCommitted = false;
        let demandePourGeneration: DemandeDocument | null = null;
        let votesRequis = 0;
        let votesExprimes = 0;
        try {
            const demande = await DemandeDocument.findByPk(req.params.id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!demande) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Demande non trouvée" });
            }
            const existingVote = await DemandeDocumentVote.findOne({
                where: { demandeId: demande.id, membreId, tour: demande.tourComite },
                transaction
            });
            if (demande.statut !== 'en_comite'
                && !(existingVote?.decision === 'valider' && ['validee', 'en_preparation', 'document_pret'].includes(demande.statut))) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Cette demande n'attend pas une décision du comité" });
            }
            if (existingVote) {
                if (existingVote.decision === 'valider' && ['validee', 'en_preparation', 'document_pret'].includes(demande.statut)) {
                    demandePourGeneration = demande;
                } else {
                    await transaction.rollback();
                    return res.status(409).json({ success: false, message: "Vous avez déjà voté pour ce tour" });
                }
            } else {
                await DemandeDocumentVote.create({
                    demandeId: demande.id,
                    membreId,
                    tour: demande.tourComite,
                    decision,
                    motif: decision === 'corriger' ? motif.slice(0, 255) : null
                }, { transaction });

                if (decision === 'corriger') {
                    await demande.update({
                        statut: 'rejetee',
                        motifRejet: motif.slice(0, 255)
                    }, { transaction });
                } else {
                    const membres = await Utilisateur.findAll({
                        where: { role: RolesUtilisateur.COMITE_ORIENTATION, deletedAt: null },
                        attributes: ['id'],
                        transaction
                    });
                    votesRequis = membres.length;
                    const votes = await DemandeDocumentVote.findAll({
                        where: { demandeId: demande.id, tour: demande.tourComite },
                        transaction
                    });
                    votesExprimes = votes.length;
                    const votesParMembre = new Map(votes.map(vote => [Number(vote.membreId), vote.decision]));
                    const unanimite = membres.length > 0
                        && membres.every(membre => votesParMembre.get(Number(membre.id)) === 'valider');
                    if (unanimite) {
                        await demande.update({ statut: 'validee' }, { transaction });
                        demandePourGeneration = demande;
                    }
                }
            }
            await transaction.commit();
            transactionCommitted = true;
        } catch (error) {
            if (!transactionCommitted) {
                await transaction.rollback().catch(rollbackError =>
                    console.error(`[DEMANDE_DOC][committeeVote] rollback demande=${req.params.id}`, rollbackError)
                );
            }
            console.error(`[DEMANDE_DOC][committeeVote] demande=${req.params.id} membre=${membreId}`, error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer le vote" });
        }

        if (demandePourGeneration) {
            try {
                const demandeComplete = await DemandeDocument.findByPk(demandePourGeneration.id, {
                    include: [
                        { model: TypeDocument, as: 'typeDocument' },
                        { model: Utilisateur, as: 'etudiant' }
                    ]
                });
                if (!demandeComplete) return res.status(404).json({ success: false, message: "Demande non trouvée après vote" });
                if (demandeComplete.statut === 'validee') {
                    await SecretariatWorkflowService.passerEnPreparation(demandeComplete, membreId);
                    await demandeComplete.reload({
                        include: [
                            { model: TypeDocument, as: 'typeDocument' },
                            { model: Utilisateur, as: 'etudiant' }
                        ]
                    });
                }
                const documentPret = demandeComplete.statut === 'en_preparation'
                    ? await SecretariatWorkflowService.genererDocument(demandeComplete, membreId, req)
                    : demandeComplete;
                return res.status(200).json({
                    success: true,
                    unanimite: true,
                    votesRequis,
                    votesExprimes,
                    demande: documentPret
                });
            } catch (error) {
                if (error instanceof ErreurWorkflow) {
                    return res.status(error.httpStatus).json({ success: false, code: error.code, message: error.message });
                }
                console.error(`[DEMANDE_DOC][committeeFinalize] demande=${demandePourGeneration.id}`, error);
                return res.status(500).json({ success: false, message: "Vote enregistré, mais génération du document impossible" });
            }
        }

        return res.status(200).json({
            success: true,
            unanimite: false,
            votesRequis,
            votesExprimes
        });
    }

    static async traiterDemandeDocument(req: Request, res: Response): Promise<Response | null> {
        try {
            return await DemandeDocumentController.traiterDemandeDocumentInterne(req, res)
        } catch (error: any) {
            console.error('[traiterDemandeDocument]', error)
            if (res.headersSent) return null
            return res.status(500).json({ success: false, message: "Erreur lors du traitement de la demande" })
        }
    }

    private static async traiterDemandeDocumentInterne(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false })
        }

        let demande: DemandeDocument | null = await DemandeDocument.findOne({
            where: { id: req.params.id },
            include: [
                { model: TypeDocument, as: 'typeDocument' },
                { model: Utilisateur, as: 'etudiant' }
            ]
        });

        if (demande == null) {
            return res.status(404).json({ success: false, message: "Demande non trouvée" });
        }

        if (demande.source === 'demande_etudiant'
            && ['validee', 'delivree', 'paye', 'en_preparation', 'document_pret'].includes(String(req.body.statut))) {
            return res.status(409).json({
                success: false,
                message: "Les demandes volontaires suivent le circuit d'audit et de validation du comité"
            });
        }

            if (req.body.statut == 'validee' || req.body.statut == 'delivree') {
            // Règle métier : une demande volontaire payante doit être réglée avant
            // validation / délivrance du document.
            if (demande.source === 'demande_etudiant' && !demande.fraisPayes) {
                return res.status(400).json({ success: false, message: "Paiement requis avant délivrance du document" });
            }

            let typeDocument = demande.typeDocument
            if (!typeDocument) {
                typeDocument = (await TypeDocument.findOne({ where: { id: demande.typeDocumentId } })) ?? undefined
            }

            const documentExistant = await DocumentDelivre.findOne({ where: { demandeId: demande.id } })
            if (!documentExistant) {
                const coordonnees = await SecretariatWorkflowService.construireCoordonneesEtudiant(demande);
                const tmpDir = path.join(process.cwd(), 'storage', 'tmp', 'scolarite-documents');
                const filename = await DocumentPDFGenerator.generateDocumentVerifie(
                    demande.id,
                    typeDocument?.libelle || 'Document',
                    tmpDir,
                    coordonnees
                )
                const tmpPath = path.join(tmpDir, filename);
                const saved = savePdf(fs.readFileSync(tmpPath), {
                    fileName: filename,
                    type: 'scolarite',
                    subcategory: 'documents',
                });
                try { fs.unlinkSync(tmpPath); } catch { /* fichier temporaire déjà absent */ }

                const docDelivre = new DocumentDelivre();
                docDelivre.demandeId = demande.id
                docDelivre.fichierPDF = saved.relativePath
                await docDelivre.save()

                // Archivage avec le service dédié (plus de champs contextuels renseignés)
                const aai = Number(demande.anneeAcademiqueId) || 0;
                const pi = Number(demande.parcoursId) || 0;
                const nei = Number(demande.niveauEtudeId) || 0;
                if (aai && pi && nei) {
                    ArchiveGedService.archiverDocumentScolarite({
                        titre: `${typeDocument?.libelle || 'Document'} - ${demande.id}`,
                        documentTypeCode: 'attestation',
                        fichier: filename,
                        anneeAcademiqueId: aai,
                        parcoursId: pi,
                        niveauEtudeId: nei,
                        classeId: Number(demande.classeId) || undefined,
                        semestre: undefined,
                        cursusApprenantId: undefined,
                        uploaderId: (req as any).utilisateurId || 1,
                    }).catch((err: any) => console.error("Erreur archivage document scolarite:", err));
                }
            }
        }

        await demande.update({ statut: req.body.statut })
            .then(async (demande) => {
                return res.status(200).send(demande);
            })
            .catch((error) => {
                return res.status(400).json({ success: false, error: error });
            });

        return null
    }

    static async deleteDemandeDocument(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole;
        const utilisateurId = (req as any).utilisateurId;
        const estSecretariat = [
            RolesUtilisateur.SECRETAIRE,
            RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
            RolesUtilisateur.INSTITUTION,
            RolesUtilisateur.ADMIN
        ].includes(role);
        const estApprenant = role === RolesUtilisateur.APPRENANT;
        if (!estSecretariat && !estApprenant) {
            return res.status(403).json({ success: false });
        }

        const demande: DemandeDocument | null = await DemandeDocument.findOne({ where: { id: req.params.id } });
        if (!demande) {
            return res.status(404).json({ success: false, message: "Demande non trouvée" });
        }

        const estProprietaire = estApprenant
            && Number(demande.etudiantId) === Number(utilisateurId);

        if (!estSecretariat && !estProprietaire) {
            return res.status(403).json({ success: false });
        }
        if (estProprietaire && (
            demande.source !== 'demande_etudiant'
            || demande.fraisPayes
            || demande.recuCaisseId
            || !['brouillon', 'soumise', 'en_attente_paiement', 'rejetee'].includes(demande.statut)
        )) {
            return res.status(409).json({
                success: false,
                message: "Seules les demandes non payées et pas encore traitées peuvent être annulées"
            });
        }

        try {
            await demande.destroy();
            return res.status(200).json({ success: true, message: "Demande supprimée" });
        } catch (error) {
            return res.status(500).json({ success: false, error });
        }
    }

    /**
     * GET /scolarite/mes-documents
     * Liste les documents de l'étudiant connecté avec informations enrichies :
     * - statut de paiement
     * - référence du reçu de caisse
     * - fichier PDF généré
     * - disponibilité du téléchargement
     */
    static async getMesDocuments(req: Request, res: Response): Promise<Response> {
        const utilisateurId = (req as any).utilisateurId;
        const role = (req as any).utilisateurRole;

        if (role !== RolesUtilisateur.APPRENANT && role !== RolesUtilisateur.INSTITUTION && role !== RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false });
        }

        try {
            const where: any = {};
            // L'étudiant ne voit que ses propres demandes
            if (role === RolesUtilisateur.APPRENANT) {
                where.etudiantId = utilisateurId;
            }
            const demandes = await DemandeDocument.findAll({
                where,
                include: [
                    { model: TypeDocument, as: 'typeDocument' },
                    { model: DocumentDelivre, as: 'documentDelivre' },
                    { model: DemandeDocumentPiece, as: 'pieces', where: { estCourante: true }, required: false },
                    {
                        model: RecuCaisse,
                        as: 'recuCaisse',
                        required: false
                    }
                ],
                order: [['createdAt', 'DESC']]
            });

            // Enrichir chaque demande avec des indicateurs d'interface
            const result = demandes.map(d => {
                const montant = Number(d.montant) || 0;
                const estPayable = montant > 0 && d.source === 'demande_etudiant';
                const estTelechargeable = !!d.fichierPDF || !!d.documentDelivre?.fichierPDF;
                const estImprimable = ['document_pret', 'paye'].includes(d.statut || '') && estTelechargeable;
                const estEnAttentePaiement = estPayable && !d.fraisPayes;

                return {
                    id: d.id,
                    typeDocument: d.typeDocument ? {
                        id: d.typeDocument.id,
                        libelle: d.typeDocument.libelle,
                        categorie: d.typeDocument.categorie
                    } : null,
                    statut: d.statut,
                    etapeWizard: d.etapeWizard,
                    motifRejet: d.motifRejet,
                    pieces: ((d as any).pieces || []).map((piece: DemandeDocumentPiece) => ({
                        id: piece.id,
                        cle: piece.cle,
                        libelle: piece.libelle,
                        nomOriginal: piece.nomOriginal,
                        typeMime: piece.typeMime,
                        tailleOctets: piece.tailleOctets,
                        version: piece.version,
                        statutAudit: piece.statutAudit,
                        motifRejet: piece.motifRejet,
                        createdAt: piece.createdAt
                    })),
                    montant,
                    source: d.source,
                    date: d.date,
                    // Paiement
                    estPayable,
                    fraisPayes: !!d.fraisPayes,
                    modePaiement: d.modePaiement,
                    datePaiement: d.datePaiement,
                    // Reçu de caisse
                    recuCaisse: (d as any).recuCaisse ? {
                        id: (d as any).recuCaisse.id,
                        numero: (d as any).recuCaisse.numero,
                        montant: (d as any).recuCaisse.montant,
                        fichierPDF: (d as any).recuCaisse.fichierPDF
                    } : null,
                    // Document généré
                    fichierPDF: d.fichierPDF,
                    dateGeneration: d.dateGeneration,
                    documentDelivre: d.documentDelivre ? {
                        fichierPDF: d.documentDelivre.fichierPDF,
                        dateDelivrance: (d.documentDelivre as any).dateDelivrance
                    } : null,
                    // Indicateurs UI
                    estTelechargeable,
                    estImprimable,
                    estEnAttentePaiement
                };
            });

            return res.status(200).json(result);
        } catch (error) {
            console.error('[DEMANDE_DOC][getMesDocuments]', error);
            return res.status(500).json({ success: false, error });
        }
    }

    static async getCount(req: Request, res: Response): Promise<Response | null> {
        if (!ROLES_INTERNES_DOCUMENTS.includes((req as any).utilisateurRole)) {
            return res.status(403).json({ success: false })
        }

        await DemandeDocument.count()
            .then((value) => {
                return res.status(200).json({ success: true, count: value });
            })
            .catch((error) => {
                return res.status(500).json({ success: false, error: error });
            });

        return null
    }

    static async batchStatut(req: Request, res: Response): Promise<Response> {
        const { ids, statut } = req.body

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ success: false, message: "ids must be a non-empty array" })
        }

        const validStatuts = ['validee', 'rejetee', 'delivree']
        if (!validStatuts.includes(statut)) {
            return res.status(400).json({ success: false, message: "statut must be one of: validee, rejetee, delivree" })
        }

        if (statut === 'validee' || statut === 'delivree') {
            const demandes = await DemandeDocument.findAll({ where: { id: ids } })
            if (demandes.some(d => d.source === 'demande_etudiant')) {
                return res.status(409).json({
                    success: false,
                    message: "Les demandes volontaires ne peuvent être validées que par le comité"
                })
            }
            const nonPayees = demandes.filter(d =>
                d.source === 'demande_etudiant' && !d.fraisPayes && Number(d.montant) > 0
            )
            if (nonPayees.length > 0) {
                return res.status(400).json({ success: false, message: "Paiement requis avant délivrance du document" })
            }
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction()
        try {
            const [count] = await DemandeDocument.update(
                { statut },
                { where: { id: ids }, transaction }
            )
            await transaction.commit()
            return res.json({ success: true, count })
        } catch (error) {
            await transaction.rollback()
            return res.status(500).json({ success: false, error })
        }
    }

    static async paiementApresCreationDesactive(_req: Request, res: Response): Promise<Response> {
        return res.status(410).json({
            success: false,
            code: 'PAYMENT_MUST_PRECEDE_REQUEST',
            message: "Le paiement après création est désactivé. L'étudiant doit payer au service de recouvrement avant de créer sa demande."
        });
    }

    static async verifierAccesDemandeDocument(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole
        const utilisateurId = (req as any).utilisateurId

        const demande: DemandeDocument | null = await DemandeDocument.findByPk(req.params.id)
        if (demande == null) {
            return res.status(404).json({ success: false, message: "Demande non trouvée" })
        }

        const isOwner = role == RolesUtilisateur.APPRENANT && demande.etudiantId == utilisateurId
        if (!isOwner && role != RolesUtilisateur.INSTITUTION && role != RolesUtilisateur.ADMIN && role != RolesUtilisateur.ESA_COMPTA) {
            return res.status(403).json({ success: false })
        }

        const montant = Number(demande.montant) || 0
        return res.status(200).json({
            gratuit: montant <= 0 || demande.source === 'automatique',
            montant,
            fraisPayes: !!demande.fraisPayes,
            source: demande.source
        })
    }

    static async preparerDocument(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole
        const utilisateurId = (req as any).utilisateurId

        if (role != RolesUtilisateur.SECRETAIRE && role != RolesUtilisateur.ADMIN && role != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false, message: "Accès réservé au secrétariat" })
        }

        try {
            const demande = await DemandeDocument.findByPk(req.params.id)
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: "Demande non trouvée" })
            }
            const updated = await SecretariatWorkflowService.passerEnPreparation(demande, utilisateurId)
            return res.status(200).json(updated)
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message })
            console.error(`[SECRETARIAT][preparerDocument] user=${utilisateurId} demande=${req.params.id}`, e)
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: "Erreur interne lors de la préparation" })
        }
    }

    static async genererDocument(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole
        const utilisateurId = (req as any).utilisateurId

        if (role != RolesUtilisateur.SECRETAIRE && role != RolesUtilisateur.PERSONNEL_ADMINISTRATIF && role != RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false, message: "Accès réservé au secrétariat" })
        }

        try {
            const demande = await DemandeDocument.findByPk(req.params.id, {
                include: [
                    { model: TypeDocument, as: 'typeDocument' },
                    { model: Utilisateur, as: 'etudiant' }
                ]
            })
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: "Demande non trouvée" })
            }
            const updated = await SecretariatWorkflowService.genererDocument(demande, utilisateurId, req)
            return res.status(200).json(updated)
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message })
            console.error(`[SECRETARIAT][genererDocument] user=${utilisateurId} demande=${req.params.id}`, e)
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: "Erreur interne lors de la génération" })
        }
    }

    static async imprimerDocument(req: Request, res: Response): Promise<Response | null> {
        const utilisateurId = (req as any).utilisateurId

        try {
            const demande = await DemandeDocument.findByPk(req.params.id)
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: "Demande non trouvée" })
            }
            const updated = await SecretariatWorkflowService.confirmerImpression(demande, utilisateurId, req.ip)
            return res.status(200).json(updated)
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message })
            console.error(`[SECRETARIAT][imprimerDocument] user=${utilisateurId} demande=${req.params.id}`, e)
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: "Erreur interne lors de la confirmation d'impression" })
        }
    }

    static async imprimerLot(req: Request, res: Response): Promise<Response> {
        const utilisateurId = (req as any).utilisateurId;
        const documentIds = Array.isArray(req.body?.documentIds) ? req.body.documentIds : [];
        const ids: number[] = [...new Set(
            (documentIds as unknown[])
                .map((id: unknown) => Number(id))
                .filter((id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)
        )].slice(0, 100);
        if (ids.length === 0) {
            return res.status(400).json({ success: false, code: 'DOCUMENT_IDS_REQUIRED', message: 'Sélectionnez au moins un document valide' });
        }

        let imprimes = 0;
        const erreurs: Array<{ documentId: number; code: string; message: string }> = [];
        for (const id of ids) {
            try {
                const demande = await DemandeDocument.findByPk(id);
                if (!demande) throw new ErreurWorkflow('DEMANDE_NOT_FOUND', 'Demande introuvable', 404);
                await SecretariatWorkflowService.confirmerImpression(demande, utilisateurId, req.ip);
                imprimes += 1;
            } catch (e) {
                if (e instanceof ErreurWorkflow) {
                    erreurs.push({ documentId: id, code: e.code, message: e.message });
                } else {
                    erreurs.push({ documentId: id, code: 'INTERNAL_ERROR', message: 'Erreur pendant l’impression' });
                }
            }
        }
        return res.status(erreurs.length ? 207 : 200).json({ success: erreurs.length === 0, imprimes, erreurs });
    }

    static async reimprimerDocument(req: Request, res: Response): Promise<Response | null> {
        const utilisateurId = (req as any).utilisateurId;
        const motif = typeof req.body?.motif === 'string' ? req.body.motif : '';
        try {
            const demande = await DemandeDocument.findByPk(req.params.id);
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: 'Demande introuvable' });
            }
            const updated = await SecretariatWorkflowService.confirmerReimpression(demande, utilisateurId, motif, req.ip);
            return res.status(200).json({
                success: true,
                duplicata: true,
                data: updated
            });
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message });
            console.error(`[SECRETARIAT][reimprimerDocument] user=${utilisateurId} demande=${req.params.id}`, e);
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Erreur interne lors de la réimpression' });
        }
    }

    static async remettreDocument(req: Request, res: Response): Promise<Response | null> {
        const utilisateurId = (req as any).utilisateurId

        try {
            const demande = await DemandeDocument.findByPk(req.params.id, {
                include: [{ model: Utilisateur, as: 'etudiant' }]
            })
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: "Demande non trouvée" })
            }
            const retirantNom = typeof req.body?.retirantNom === 'string' ? req.body.retirantNom : '';
            const signaturePath = typeof req.body?.signaturePath === 'string' ? req.body.signaturePath : null;
            const updated = await SecretariatWorkflowService.confirmerRemise(demande, utilisateurId, retirantNom, signaturePath, req.ip)
            return res.status(200).json(updated)
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message })
            console.error(`[SECRETARIAT][remettreDocument] user=${utilisateurId} demande=${req.params.id}`, e)
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: "Erreur interne lors de la remise" })
        }
    }

    static async rejeterDemande(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole
        const utilisateurId = (req as any).utilisateurId

        if (role != RolesUtilisateur.SECRETAIRE && role != RolesUtilisateur.ADMIN && role != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false, message: "Accès réservé au secrétariat" })
        }

        const motif = req.body.motif || "Demande rejetée"

        try {
            const demande = await DemandeDocument.findByPk(req.params.id)
            if (!demande) {
                return res.status(404).json({ success: false, code: 'DEMANDE_NOT_FOUND', message: "Demande non trouvée" })
            }
            const updated = await SecretariatWorkflowService.rejeterDemande(demande, motif, utilisateurId)
            return res.status(200).json(updated)
        } catch (e) {
            if (e instanceof ErreurWorkflow) return res.status(e.httpStatus).json({ success: false, code: e.code, message: e.message })
            console.error(`[SECRETARIAT][rejeterDemande] user=${utilisateurId} demande=${req.params.id}`, e)
            return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: "Erreur interne lors du rejet" })
        }
    }
}
