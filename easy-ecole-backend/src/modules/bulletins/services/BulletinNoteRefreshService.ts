import { Op } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { CoursParticipant } from "../../inscription/models/CoursParticipant";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { ListeNoteEvaluation } from "../../inscription/models/ListeNoteEvaluation";
import { Cours } from "../../inscription/models/Cours";
import { Bulletin } from "../models/Bulletin";
import { GenerationBulletinService } from "./GenerationBulletinService";

export class BulletinNoteRefreshService {
  static async actualiserBulletinsBrouillon(
    evaluation: ListeNoteEvaluation,
    coursParticipantIds: number[]
  ): Promise<{ brouillonsActualises: number; bulletinsPubliesARegenerer: number }> {
    const participants = await CoursParticipant.findAll({
      where: { id: { [Op.in]: coursParticipantIds }, coursId: evaluation.coursId },
      attributes: ["id", "cursusApprenantId"]
    });
    const cursusIds = [...new Set(participants.map(participant => Number(participant.cursusApprenantId)))];
    if (cursusIds.length === 0) return { brouillonsActualises: 0, bulletinsPubliesARegenerer: 0 };

    const cours = await Cours.findByPk(evaluation.coursId, { attributes: ["semestre"] });
    if (!cours?.semestre) return { brouillonsActualises: 0, bulletinsPubliesARegenerer: 0 };

    const [cursus, bulletinsPubliesARegenerer] = await Promise.all([
      CursusApprenant.findAll({
        where: { id: { [Op.in]: cursusIds }, anneeAcademiqueId: evaluation.anneeAcademiqueId },
        attributes: ["id", "classeId"]
      }),
      Bulletin.count({
        where: {
          cursusApprenantId: { [Op.in]: cursusIds },
          anneeAcademiqueId: evaluation.anneeAcademiqueId,
          semestre: cours.semestre,
          statut: "publie"
        }
      })
    ]);
    const classes = new Set<number>();
    for (const item of cursus) {
      if (item.classeId) classes.add(Number(item.classeId));
    }

    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      let brouillonsActualises = 0;
      for (const classeId of classes) {
        const resultats = await GenerationBulletinService.generer(
          classeId,
          cours.semestre,
          Number(evaluation.anneeAcademiqueId),
          transaction,
          undefined,
          { refreshExisting: true, onlyExisting: true }
        );
        brouillonsActualises += resultats.length;
        if (resultats.length > 0) {
          await GenerationBulletinService.recalculerRangs(
            classeId,
            cours.semestre,
            Number(evaluation.anneeAcademiqueId),
            transaction
          );
        }
      }
      await transaction.commit();
      return { brouillonsActualises, bulletinsPubliesARegenerer };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}
