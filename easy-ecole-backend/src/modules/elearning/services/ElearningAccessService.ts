import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { DemandeInscription } from "../../inscription/models/DemandeInscription";
import { CoursEnLigne } from "../models/CoursEnLigne";
import { ModuleElearning } from "../models/ModuleElearning";
import { SelectionCours } from "../models/SelectionCours";

export default class ElearningAccessService {
  static async estEtudiantEnLigne(utilisateurId: number): Promise<boolean> {
    if (!Number.isSafeInteger(utilisateurId) || utilisateurId <= 0) return false;
    const demande = await DemandeInscription.findOne({
      where: { utilisateurId },
      attributes: ["id", "modeFormation"],
      order: [["updatedAt", "DESC"], ["id", "DESC"]],
    });
    return demande?.modeFormation === "en_ligne";
  }

  static async canGradeCourse(utilisateurId: number, role: string, coursId: number): Promise<boolean> {
    if (role === RolesUtilisateur.ADMIN || role === RolesUtilisateur.INSTITUTION) return true;
    if (role !== RolesUtilisateur.ENSEIGNANT) return false;
    const course = await CoursEnLigne.findByPk(coursId, {
      attributes: ["id", "enseignantId", "professeurId"],
    });
    return Boolean(course && (
      Number(course.professeurId) === utilisateurId || Number(course.enseignantId) === utilisateurId
    ));
  }

  static async canManageCourse(utilisateurId: number, role: string, coursId: number): Promise<boolean> {
    if (role === RolesUtilisateur.ADMIN || role === RolesUtilisateur.INSTITUTION) return true;
    const course = await CoursEnLigne.findByPk(coursId, {
      attributes: ["id", "enseignantId", "professeurId", "chargeSupportId"],
    });
    if (!course) return false;
    return (Number(course.professeurId) === utilisateurId || Number(course.enseignantId) === utilisateurId)
      || Number(course.chargeSupportId) === utilisateurId;
  }

  static async canAccessCourse(utilisateurId: number, role: string, coursId: number): Promise<boolean> {
    if (role !== RolesUtilisateur.APPRENANT) {
      return this.canManageCourse(utilisateurId, role, coursId);
    }
    if (!(await this.estEtudiantEnLigne(utilisateurId))) return false;
    return (await SelectionCours.count({
      where: { utilisateurId, coursId, statut: "acces_ouvert" },
    })) > 0;
  }

  static async canAccessModule(utilisateurId: number, role: string, moduleId: number): Promise<boolean> {
    const module = await ModuleElearning.findByPk(moduleId, { attributes: ["id", "coursId"] });
    return Boolean(module && await this.canAccessCourse(utilisateurId, role, Number(module.coursId)));
  }
}
