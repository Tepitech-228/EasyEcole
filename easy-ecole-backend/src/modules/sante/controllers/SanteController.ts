import { Request, Response } from "express";
import { Op, Transaction } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Role } from "../../auth/models/Role";
import { UserRole } from "../../auth/models/UserRole";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Apprenant } from "../../auth/models/Apprenant";
import { ParentEnfant } from "../../parent/models/ParentEnfant";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { DossierEtudiant } from "../../inscription/models/DossierEtudiant";
import { AnneeAcademique } from "../../inscription/models/AnneeAcademique";
import { SanteAuditLog, SanteAuditAction } from "../models/SanteAuditLog";
import { SanteConsultation, SanteConsultationType } from "../models/SanteConsultation";
import { SanteDossier } from "../models/SanteDossier";
import { SanteVaccination } from "../models/SanteVaccination";

interface NurseContext {
  utilisateurId: number;
  etablissementId: number;
}

type NurseAccess = { context: NurseContext } | { response: Response };

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function dateOnly(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function optionalText(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maxLength) return undefined;
  return value.trim() || null;
}

function sendInvalid(res: Response, field: string): Response {
  return res.status(400).json({ success: false, message: `Valeur invalide pour le champ « ${field} »` });
}

async function rollbackTransaction(transaction: Transaction): Promise<void> {
  const finished = (transaction as Transaction & { finished?: string }).finished;
  if (!finished) await transaction.rollback();
}

async function requireNurse(req: Request, res: Response): Promise<NurseAccess> {
  const utilisateurId = positiveId(req.utilisateurId);
  const etablissementId = positiveId(req.etablissementId);
  if (!utilisateurId) {
    return { response: res.status(401).json({ success: false, message: "Authentification requise" }) };
  }
  if (!etablissementId) {
    return { response: res.status(400).json({ success: false, message: "Sélectionnez un site actif pour accéder à l’infirmerie" }) };
  }

  if (req.utilisateurRole !== RolesUtilisateur.ADMIN) {
    const userRoles = await UserRole.findAll({
      where: { utilisateurId },
      attributes: ["roleId"]
    });
    const roleIds = userRoles.map(userRole => Number(userRole.roleId));
    const nurseRole = roleIds.length > 0
      ? await Role.findOne({ where: { id: { [Op.in]: roleIds }, nom: "Infirmier" }, attributes: ["id"] })
      : null;
    if (!nurseRole) {
      return { response: res.status(403).json({ success: false, message: "Accès réservé à l’infirmerie" }) };
    }

    const siteAssignment = await SiteUtilisateur.findOne({
      where: { utilisateurId, etablissementId },
      attributes: ["id"]
    });
    if (!siteAssignment) {
      return { response: res.status(403).json({ success: false, message: "Vous n’êtes pas affecté à ce site" }) };
    }
  }

  return { context: { utilisateurId, etablissementId } };
}

async function assertStudentBelongsToSite(utilisateurId: number, etablissementId: number): Promise<boolean> {
  const [studentDossier, cursus] = await Promise.all([
    DossierEtudiant.findOne({
      where: { utilisateurId, etablissementId, statut: "actif" },
      attributes: ["id"]
    }),
    CursusApprenant.findOne({
      where: { utilisateurId, etablissementId },
      attributes: ["id"]
    })
  ]);
  return Boolean(studentDossier || cursus);
}

async function audit(
  utilisateurId: number,
  etablissementId: number | null,
  dossierId: number | null,
  action: SanteAuditAction,
  cibleId: number | null = null,
  transaction?: Transaction
): Promise<void> {
  await SanteAuditLog.create({
    utilisateurId,
    etablissementId,
    dossierId,
    action,
    cibleId
  }, { transaction });
}

async function findSiteDossier(id: number, etablissementId: number): Promise<SanteDossier | null> {
  return SanteDossier.findOne({ where: { id, etablissementId } });
}

const PROFILE_TEXT_FIELDS = {
  antecedentsMedicaux: 8000,
  allergies: 5000,
  maladiesChroniques: 5000,
  medecinReferent: 160,
  contactMedecin: 80,
  contactUrgenceNom: 160,
  contactUrgenceLien: 80,
  contactUrgenceTelephone: 80,
  consignesUrgence: 5000
} as const;

export default class SanteController {
  static async getAcademicYears(req: Request, res: Response): Promise<Response> {
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) return access.response;
      const years = await AnneeAcademique.findAll({
        attributes: ["id", "libelle"],
        order: [["libelle", "DESC"]]
      });
      return res.status(200).json({ success: true, data: years });
    } catch (error) {
      console.error("[Sante] Chargement des années académiques impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de charger les années académiques" });
    }
  }

  static async listStudents(req: Request, res: Response): Promise<Response> {
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) return access.response;
      const { utilisateurId, etablissementId } = access.context;
      const anneeAcademiqueId = positiveId(req.query.anneeAcademiqueId);
      if (!anneeAcademiqueId) return sendInvalid(res, "anneeAcademiqueId");
      const year = await AnneeAcademique.findByPk(anneeAcademiqueId, { attributes: ["id"] });
      if (!year) return res.status(404).json({ success: false, message: "Année académique introuvable" });

      const page = Math.max(1, positiveId(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, positiveId(req.query.limit) || 50));
      const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
      const matchingMatricules = search
        ? await Apprenant.findAll({
          where: { matriculeEtudiant: { [Op.like]: `%${search}%` } },
          attributes: ["utilisateurId"]
        })
        : [];
      const matchingUserIds = [...new Set(matchingMatricules.map(student => Number(student.utilisateurId)))];
      const userWhere = search
        ? {
          [Op.or]: [
            { nom: { [Op.like]: `%${search}%` } },
            { prenoms: { [Op.like]: `%${search}%` } },
            { identifiant: { [Op.like]: `%${search}%` } },
            ...(matchingUserIds.length > 0 ? [{ id: { [Op.in]: matchingUserIds } }] : [])
          ]
        }
        : undefined;

      const cursus = await CursusApprenant.findAndCountAll({
        where: { etablissementId, anneeAcademiqueId },
        attributes: ["id", "utilisateurId"],
        include: [{
          model: Utilisateur,
          as: "utilisateur",
          attributes: ["id", "nom", "prenoms", "identifiant"],
          where: userWhere,
          required: true
        }],
        order: [[{ model: Utilisateur, as: "utilisateur" }, "nom", "ASC"]],
        limit,
        offset: (page - 1) * limit,
        distinct: true
      });

      const uniqueStudents = new Map<number, {
        id: number;
        nom: string;
        prenoms: string;
        identifiant: string;
        matricule: string | null;
        dossierSanteId: number | null;
        misAJourLe: string | null;
      }>();
      for (const row of cursus.rows) {
        const user = (row as any).utilisateur as Utilisateur | undefined;
        if (!user || uniqueStudents.has(Number(user.id))) continue;
        uniqueStudents.set(Number(user.id), {
          id: Number(user.id),
          nom: user.nom,
          prenoms: user.prenoms,
          identifiant: user.identifiant,
          matricule: null,
          dossierSanteId: null,
          misAJourLe: null
        });
      }

      const userIds = [...uniqueStudents.keys()];
      if (userIds.length > 0) {
        const [students, healthRecords] = await Promise.all([
          Apprenant.findAll({
            where: { utilisateurId: { [Op.in]: userIds } },
            attributes: ["utilisateurId", "matriculeEtudiant"]
          }),
          SanteDossier.findAll({
            where: { utilisateurId: { [Op.in]: userIds }, etablissementId },
            attributes: ["id", "utilisateurId", "updatedAt"]
          })
        ]);
        for (const student of students) {
          const item = uniqueStudents.get(Number(student.utilisateurId));
          if (item) item.matricule = student.matriculeEtudiant ? String(student.matriculeEtudiant) : null;
        }
        const recordByUserId = new Map(healthRecords.map(record => [Number(record.utilisateurId), record]));
        for (const item of uniqueStudents.values()) {
          const record = recordByUserId.get(item.id);
          item.dossierSanteId = record ? Number(record.id) : null;
          item.misAJourLe = record?.updatedAt ? record.updatedAt.toISOString() : null;
        }
      }

      await audit(utilisateurId, etablissementId, null, "liste_dossiers_consultee");
      return res.status(200).json({
        success: true,
        data: [...uniqueStudents.values()],
        pagination: {
          page,
          limit,
          total: cursus.count,
          pages: Math.ceil(cursus.count / limit)
        }
      });
    } catch (error) {
      console.error("[Sante] Chargement des étudiants impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de charger les étudiants du site" });
    }
  }

  static async createDossier(req: Request, res: Response): Promise<Response> {
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) return access.response;
      const { utilisateurId, etablissementId } = access.context;
      const studentId = positiveId(req.body?.utilisateurId);
      if (!studentId) return sendInvalid(res, "utilisateurId");
      if (!await assertStudentBelongsToSite(studentId, etablissementId)) {
        return res.status(404).json({ success: false, message: "Étudiant non trouvé sur ce site" });
      }

      const [dossier, created] = await SanteDossier.findOrCreate({
        where: { utilisateurId: studentId, etablissementId },
        defaults: {
          utilisateurId: studentId,
          etablissementId,
          createdById: utilisateurId,
          updatedById: null
        }
      });
      await audit(utilisateurId, etablissementId, Number(dossier.id), "dossier_consulte");
      return res.status(created ? 201 : 200).json({ success: true, data: dossier });
    } catch (error) {
      console.error("[Sante] Création du dossier impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de créer le dossier de santé" });
    }
  }

  static async getDossier(req: Request, res: Response): Promise<Response> {
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) return access.response;
      const { utilisateurId, etablissementId } = access.context;
      const id = positiveId(req.params.id);
      const anneeAcademiqueId = positiveId(req.query.anneeAcademiqueId);
      if (!id) return sendInvalid(res, "id");
      if (!anneeAcademiqueId) return sendInvalid(res, "anneeAcademiqueId");
      const [dossier, year] = await Promise.all([
        findSiteDossier(id, etablissementId),
        AnneeAcademique.findByPk(anneeAcademiqueId, { attributes: ["id", "libelle"] })
      ]);
      if (!dossier) return res.status(404).json({ success: false, message: "Dossier de santé introuvable" });
      if (!year) return res.status(404).json({ success: false, message: "Année académique introuvable" });

      const [student, consultations, vaccinations] = await Promise.all([
        Utilisateur.findByPk(dossier.utilisateurId, { attributes: ["id", "nom", "prenoms", "identifiant"] }),
        SanteConsultation.findAll({
          where: { dossierId: id, etablissementId, anneeAcademiqueId },
          order: [["dateConsultation", "DESC"], ["id", "DESC"]]
        }),
        SanteVaccination.findAll({
          where: { dossierId: id, etablissementId, anneeAcademiqueId },
          order: [["dateAdministration", "DESC"], ["id", "DESC"]]
        })
      ]);
      await audit(utilisateurId, etablissementId, id, "dossier_consulte");
      return res.status(200).json({
        success: true,
        data: {
          dossier,
          etudiant: student,
          anneeAcademique: year,
          consultations,
          vaccinations
        }
      });
    } catch (error) {
      console.error("[Sante] Lecture du dossier impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de charger ce dossier de santé" });
    }
  }

  static async updateDossier(req: Request, res: Response): Promise<Response> {
    const sequelize = SanteDossier.sequelize!;
    let transaction: Transaction;
    try {
      transaction = await sequelize.transaction();
    } catch (error) {
      console.error("[Sante] Démarrage de transaction impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de préparer l’enregistrement du profil" });
    }
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) {
        await rollbackTransaction(transaction);
        return access.response;
      }
      const { utilisateurId, etablissementId } = access.context;
      const id = positiveId(req.params.id);
      if (!id) {
        await transaction.rollback();
        return sendInvalid(res, "id");
      }
      const dossier = await findSiteDossier(id, etablissementId);
      if (!dossier) {
        await transaction.rollback();
        return res.status(404).json({ success: false, message: "Dossier de santé introuvable" });
      }

      const updates: Record<string, unknown> = {};
      for (const [field, maxLength] of Object.entries(PROFILE_TEXT_FIELDS)) {
        const value = optionalText(req.body?.[field], maxLength);
        if (value === undefined) {
          await transaction.rollback();
          return sendInvalid(res, field);
        }
        if (req.body?.[field] !== undefined) updates[field] = value;
      }
      if (req.body?.groupeSanguin !== undefined) {
        const group = optionalText(req.body.groupeSanguin, 8);
        if (group === undefined || (group && !/^(A|B|AB|O)[+-]$/i.test(group))) {
          await transaction.rollback();
          return sendInvalid(res, "groupeSanguin");
        }
        updates.groupeSanguin = group?.toUpperCase() || null;
      }
      if (Object.keys(updates).length === 0) {
        await transaction.rollback();
        return res.status(400).json({ success: false, message: "Aucune donnée de santé à enregistrer" });
      }

      updates.updatedById = utilisateurId;
      await dossier.update(updates, { transaction });
      await audit(utilisateurId, etablissementId, id, "profil_modifie", null, transaction);
      await transaction.commit();
      return res.status(200).json({ success: true, data: dossier });
    } catch (error) {
      await rollbackTransaction(transaction);
      console.error("[Sante] Modification du profil impossible", error);
      return res.status(500).json({ success: false, message: "Impossible d’enregistrer le profil de santé" });
    }
  }

  static async addConsultation(req: Request, res: Response): Promise<Response> {
    const sequelize = SanteConsultation.sequelize!;
    let transaction: Transaction;
    try {
      transaction = await sequelize.transaction();
    } catch (error) {
      console.error("[Sante] Démarrage de transaction impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de préparer l’enregistrement de la consultation" });
    }
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) {
        await rollbackTransaction(transaction);
        return access.response;
      }
      const { utilisateurId, etablissementId } = access.context;
      const dossierId = positiveId(req.params.id);
      const anneeAcademiqueId = positiveId(req.body?.anneeAcademiqueId);
      const date = dateOnly(req.body?.dateConsultation);
      const motif = optionalText(req.body?.motif, 500);
      const type = req.body?.type === undefined ? "consultation" : req.body.type;
      if (!dossierId || !anneeAcademiqueId) {
        await transaction.rollback();
        return sendInvalid(res, !dossierId ? "id" : "anneeAcademiqueId");
      }
      if (!date) {
        await transaction.rollback();
        return sendInvalid(res, "dateConsultation");
      }
      if (motif === undefined || !motif) {
        await transaction.rollback();
        return sendInvalid(res, "motif");
      }
      if (!["consultation", "incident", "visite", "traitement_preventif", "traitement_curatif"].includes(type)) {
        await transaction.rollback();
        return sendInvalid(res, "type");
      }
      const dossier = await findSiteDossier(dossierId, etablissementId);
      const year = await AnneeAcademique.findByPk(anneeAcademiqueId, { attributes: ["id"] });
      if (!dossier || !year) {
        await transaction.rollback();
        return res.status(404).json({ success: false, message: "Dossier ou année académique introuvable" });
      }

      const fields: Record<string, string | null> = {};
      for (const [field, maxLength] of Object.entries({
        symptomes: 8000,
        diagnostic: 8000,
        soinsEffectues: 8000,
        medicamentAdministre: 5000,
        consignesSuivi: 5000
      })) {
        const value = optionalText(req.body?.[field], maxLength);
        if (value === undefined) {
          await transaction.rollback();
          return sendInvalid(res, field);
        }
        fields[field] = value;
      }
      const prochaineDate = req.body?.prochaineDate ? dateOnly(req.body.prochaineDate) : null;
      if (req.body?.prochaineDate && (!prochaineDate || prochaineDate < date)) {
        await transaction.rollback();
        return sendInvalid(res, "prochaineDate");
      }

      const consultation = await SanteConsultation.create({
        dossierId,
        etablissementId,
        anneeAcademiqueId,
        dateConsultation: date,
        type: type as SanteConsultationType,
        motif,
        ...fields,
        prochaineDate,
        createdById: utilisateurId
      }, { transaction });
      await audit(utilisateurId, etablissementId, dossierId, "consultation_ajoutee", Number(consultation.id), transaction);
      await transaction.commit();
      return res.status(201).json({ success: true, data: consultation });
    } catch (error) {
      await rollbackTransaction(transaction);
      console.error("[Sante] Ajout de consultation impossible", error);
      return res.status(500).json({ success: false, message: "Impossible d’enregistrer la consultation" });
    }
  }

  static async addVaccination(req: Request, res: Response): Promise<Response> {
    const sequelize = SanteVaccination.sequelize!;
    let transaction: Transaction;
    try {
      transaction = await sequelize.transaction();
    } catch (error) {
      console.error("[Sante] Démarrage de transaction impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de préparer l’enregistrement de la vaccination" });
    }
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) {
        await rollbackTransaction(transaction);
        return access.response;
      }
      const { utilisateurId, etablissementId } = access.context;
      const dossierId = positiveId(req.params.id);
      const anneeAcademiqueId = positiveId(req.body?.anneeAcademiqueId);
      const vaccin = optionalText(req.body?.vaccin, 180);
      const dateAdministration = dateOnly(req.body?.dateAdministration);
      if (!dossierId || !anneeAcademiqueId) {
        await transaction.rollback();
        return sendInvalid(res, !dossierId ? "id" : "anneeAcademiqueId");
      }
      if (!vaccin) {
        await transaction.rollback();
        return sendInvalid(res, "vaccin");
      }
      if (!dateAdministration) {
        await transaction.rollback();
        return sendInvalid(res, "dateAdministration");
      }
      const prochaineDate = req.body?.prochaineDate ? dateOnly(req.body.prochaineDate) : null;
      if (req.body?.prochaineDate && (!prochaineDate || prochaineDate < dateAdministration)) {
        await transaction.rollback();
        return sendInvalid(res, "prochaineDate");
      }
      const dose = optionalText(req.body?.dose, 80);
      const observations = optionalText(req.body?.observations, 5000);
      if (dose === undefined || observations === undefined) {
        await transaction.rollback();
        return sendInvalid(res, dose === undefined ? "dose" : "observations");
      }
      const [dossier, year] = await Promise.all([
        findSiteDossier(dossierId, etablissementId),
        AnneeAcademique.findByPk(anneeAcademiqueId, { attributes: ["id"] })
      ]);
      if (!dossier || !year) {
        await transaction.rollback();
        return res.status(404).json({ success: false, message: "Dossier ou année académique introuvable" });
      }

      const vaccination = await SanteVaccination.create({
        dossierId,
        etablissementId,
        anneeAcademiqueId,
        vaccin,
        dose,
        dateAdministration,
        prochaineDate,
        observations,
        createdById: utilisateurId
      }, { transaction });
      await audit(utilisateurId, etablissementId, dossierId, "vaccination_ajoutee", Number(vaccination.id), transaction);
      await transaction.commit();
      return res.status(201).json({ success: true, data: vaccination });
    } catch (error) {
      await rollbackTransaction(transaction);
      console.error("[Sante] Ajout de vaccination impossible", error);
      return res.status(500).json({ success: false, message: "Impossible d’enregistrer la vaccination" });
    }
  }

  static async getAnnualReport(req: Request, res: Response): Promise<Response> {
    try {
      const access = await requireNurse(req, res);
      if ("response" in access) return access.response;
      const { etablissementId } = access.context;
      const anneeAcademiqueId = positiveId(req.query.anneeAcademiqueId);
      if (!anneeAcademiqueId) return sendInvalid(res, "anneeAcademiqueId");
      const [year, profiles, consultations, incidents, vaccinations] = await Promise.all([
        AnneeAcademique.findByPk(anneeAcademiqueId, { attributes: ["id", "libelle"] }),
        SanteDossier.count({ where: { etablissementId } }),
        SanteConsultation.count({
          where: {
            etablissementId,
            anneeAcademiqueId,
            type: { [Op.in]: ["consultation", "incident", "visite"] }
          }
        }),
        SanteConsultation.count({ where: { etablissementId, anneeAcademiqueId, type: "incident" } }),
        SanteVaccination.count({ where: { etablissementId, anneeAcademiqueId } })
      ]);
      if (!year) return res.status(404).json({ success: false, message: "Année académique introuvable" });
      return res.status(200).json({
        success: true,
        data: {
          anneeAcademique: year,
          dossiersSante: profiles,
          consultations,
          incidents,
          vaccinations
        }
      });
    } catch (error) {
      console.error("[Sante] Rapport annuel impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de charger le rapport annuel" });
    }
  }

  static async getMySummaries(req: Request, res: Response): Promise<Response> {
    try {
      const userId = positiveId(req.utilisateurId);
      if (!userId) return res.status(401).json({ success: false, message: "Authentification requise" });
      let studentIds: number[] = [];
      let studentUserIds: number[] = [];
      if (req.utilisateurRole === RolesUtilisateur.APPRENANT) {
        const student = await Apprenant.findOne({
          where: { utilisateurId: userId },
          attributes: ["id", "utilisateurId"]
        });
        if (student) {
          studentIds = [Number(student.id)];
          studentUserIds = [Number(student.utilisateurId)];
        }
      } else if (req.utilisateurRole === RolesUtilisateur.PARENT) {
        const relations = await ParentEnfant.findAll({
          where: { parentUtilisateurId: userId },
          attributes: ["apprenantId"]
        });
        studentIds = [...new Set(relations.map(relation => Number(relation.apprenantId)))];
        if (studentIds.length > 0) {
          const students = await Apprenant.findAll({
            where: { id: { [Op.in]: studentIds } },
            attributes: ["id", "utilisateurId"]
          });
          studentIds = students.map(student => Number(student.id));
          studentUserIds = [...new Set(students.map(student => Number(student.utilisateurId)))];
        }
      } else {
        return res.status(403).json({ success: false, message: "Résumé réservé à l’étudiant concerné ou à son parent lié" });
      }

      if (studentUserIds.length === 0) {
        return res.status(200).json({ success: true, data: [] });
      }
      const where: Record<string, unknown> = { utilisateurId: { [Op.in]: studentUserIds } };
      if (req.etablissementId) where.etablissementId = req.etablissementId;
      const [profiles, users] = await Promise.all([
        SanteDossier.findAll({
          where,
          attributes: [
            "id", "utilisateurId", "etablissementId", "groupeSanguin",
            "allergies", "maladiesChroniques", "contactUrgenceNom",
            "contactUrgenceLien", "contactUrgenceTelephone", "consignesUrgence",
            "updatedAt"
          ],
          order: [["updatedAt", "DESC"]]
        }),
        Utilisateur.findAll({
          where: { id: { [Op.in]: studentUserIds } },
          attributes: ["id", "nom", "prenoms"]
        })
      ]);
      const userById = new Map(users.map(user => [Number(user.id), user]));
      const studentIdByUserId = new Map<number, number>();
      const students = await Apprenant.findAll({
        where: { id: { [Op.in]: studentIds } },
        attributes: ["id", "utilisateurId"]
      });
      for (const student of students) studentIdByUserId.set(Number(student.utilisateurId), Number(student.id));
      const data = profiles.map(profile => {
        const user = userById.get(Number(profile.utilisateurId));
        return {
          dossierId: Number(profile.id),
          apprenantId: studentIdByUserId.get(Number(profile.utilisateurId)) || null,
          nom: user?.nom || "",
          prenoms: user?.prenoms || "",
          etablissementId: Number(profile.etablissementId),
          groupeSanguin: profile.groupeSanguin,
          allergies: profile.allergies,
          maladiesChroniques: profile.maladiesChroniques,
          contactUrgenceNom: profile.contactUrgenceNom,
          contactUrgenceLien: profile.contactUrgenceLien,
          contactUrgenceTelephone: profile.contactUrgenceTelephone,
          consignesUrgence: profile.consignesUrgence,
          updatedAt: profile.updatedAt
        };
      });
      for (const profile of profiles) {
        await audit(userId, Number(profile.etablissementId), Number(profile.id), "resume_consulte");
      }
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("[Sante] Résumé de santé impossible", error);
      return res.status(500).json({ success: false, message: "Impossible de charger le résumé de santé" });
    }
  }
}
