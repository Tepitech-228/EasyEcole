import { Request, Response } from "express";
import { RhBulletinPaie } from "../models/RhBulletinPaie";
import { RhLigneBulletin } from "../models/RhLigneBulletin";
import { creerEcritureComptable } from "../../comptabilite/helpers/ComptabiliteHelper";
import { RhGedBridge } from "../services/RhGedBridge";
import { Includeable, Op } from "sequelize";
import { RhEmploye } from "../models/RhEmploye";
import { Enseignant } from "../../auth/models/Enseignant";
import { SeancePointage } from "../../inscription/models/SeancePointage";
import { Seance } from "../../inscription/models/Seance";
import { Utilisateur } from "../../auth/models/Utilisateur";

export default class RhBulletinPaieController {

  static async getAll(req: Request, res: Response): Promise<Response> {
    try {
      const where: Record<string, any> = {};
      if (req.query.periodeId !== undefined) {
        const periodeId = Number(req.query.periodeId);
        if (!Number.isSafeInteger(periodeId) || periodeId <= 0) {
          return res.status(400).json({ success: false, message: "Identifiant de période invalide" });
        }
        where.periodeId = periodeId;
      }

      const population = req.query.population;
      if (population !== undefined) {
        if (population !== "personnel" && population !== "enseignants") {
          return res.status(400).json({ success: false, message: "Population de paie invalide" });
        }
        const employes = await RhEmploye.findAll({ attributes: ["id", "utilisateurId"] });
        if (employes.length === 0) return res.status(200).send([]);
        const enseignants = await Enseignant.findAll({
          where: { utilisateurId: { [Op.in]: employes.map(employe => Number(employe.utilisateurId)) } },
          attributes: ["utilisateurId"]
        });
        const utilisateurEnseignantIds = new Set(enseignants.map(enseignant => Number(enseignant.utilisateurId)));
        const employeIds = employes
          .filter(employe => population === "enseignants"
            ? utilisateurEnseignantIds.has(Number(employe.utilisateurId))
            : !utilisateurEnseignantIds.has(Number(employe.utilisateurId)))
          .map(employe => Number(employe.id));
        if (employeIds.length === 0) return res.status(200).send([]);
        where.employeId = { [Op.in]: employeIds };
      }

      const include: Includeable[] = [RhBulletinPaie.associations.employe, RhBulletinPaie.associations.periode];
      if (req.query.details === "true" && req.query.periodeId !== undefined) {
        include.push(RhBulletinPaie.associations.lignesBulletin);
      }
      const data = await RhBulletinPaie.findAll({ where, include });
      const utilisateurIds = Array.from(new Set(data
        .map(bulletin => Number(bulletin.employe?.utilisateurId))
        .filter(Number.isSafeInteger)));
      const utilisateurs = utilisateurIds.length
        ? await Utilisateur.findAll({
          where: { id: { [Op.in]: utilisateurIds } },
          attributes: ["id", "nom", "prenoms"]
        })
        : [];
      const utilisateursParId = new Map(utilisateurs.map(utilisateur => [Number(utilisateur.id), utilisateur]));
      const bulletinsAvecNoms = data.map(record => {
        const employe = record.employe?.toJSON();
        const utilisateur = employe
          ? utilisateursParId.get(Number(employe.utilisateurId))
          : undefined;
        return {
          ...record.toJSON(),
          employe: employe ? {
            ...employe,
            nom: employe.nom || utilisateur?.nom || "",
            prenoms: employe.prenoms || utilisateur?.prenoms || ""
          } : undefined,
          periode: record.periode?.toJSON()
        };
      });
      if (
        population !== "enseignants"
        || req.query.details !== "true"
        || req.query.periodeId === undefined
        || data.length === 0
      ) {
        return res.status(200).send(bulletinsAvecNoms);
      }

      const sourceIds = data.flatMap(bulletin =>
        (bulletin.lignesBulletin || [])
          .filter(ligne => ligne.source === "prestation" && ligne.sourceId)
          .map(ligne => Number(ligne.sourceId))
          .filter(Number.isSafeInteger)
      );
      const enseignants = await Enseignant.findAll({
        where: { utilisateurId: { [Op.in]: utilisateurIds } },
        attributes: ["utilisateurId", "plusHautDiplome", "nifOtr"]
      });
      const pointages = sourceIds.length
        ? await SeancePointage.findAll({
            where: { id: { [Op.in]: sourceIds } },
            attributes: ["id"],
            include: [{
              association: SeancePointage.associations.seance,
              attributes: ["niveauEtudeId"],
              include: [
                { association: Seance.associations.niveauEtude, attributes: ["libelle"], required: false }
              ]
            }]
          })
        : [];
      const profilesByUserId = new Map<number, { plusHautDiplome: string; nifFourni: boolean }>();
      enseignants.forEach(enseignant => profilesByUserId.set(Number(enseignant.utilisateurId), {
        plusHautDiplome: enseignant.plusHautDiplome,
        nifFourni: Boolean(String(enseignant.nifOtr || "").trim())
      }));
      const pointagesById = new Map<number, { niveauEtudeLibelle: string }>();
      pointages.forEach(pointage => pointagesById.set(Number(pointage.id), {
          niveauEtudeLibelle: pointage.seance?.niveauEtude?.libelle || ""
      }));
      const result = data.map((record, index) => {
        const lignesBulletin = (record.lignesBulletin || []).map(ligne => ({
          ...ligne.toJSON(),
          ...(ligne.source === "prestation" && ligne.sourceId
            ? pointagesById.get(Number(ligne.sourceId)) || {}
            : {})
        }));
        return {
          ...bulletinsAvecNoms[index],
          lignesBulletin,
          prestataire: profilesByUserId.get(Number(record.employe?.utilisateurId)) || null
        };
      });
      return res.status(200).send(result);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async get(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhBulletinPaie.findOne({ where: { id: req.params.id }, include: [RhBulletinPaie.associations.employe, RhBulletinPaie.associations.periode, { association: RhBulletinPaie.associations.lignesBulletin, include: [RhLigneBulletin.associations.rubrique] }] });
      if (!data) return res.status(404).json({ success: false, message: "Bulletin non trouvé" });
      return res.status(200).send(data);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async valider(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhBulletinPaie.findByPk(req.params.id);
      if (!data) return res.status(404).json({ success: false, message: "Bulletin non trouvé" });
      await data.update({ statut: 'validé' });
      return res.status(200).send(data);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async verser(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhBulletinPaie.findByPk(req.params.id, {
        include: [RhBulletinPaie.associations.employe]
      });
      if (!data) return res.status(404).json({ success: false, message: "Bulletin non trouvé" });
      if (data.statut !== 'validé') {
        return res.status(400).json({ success: false, message: "Le bulletin doit d'abord être validé" });
      }
      await data.update({ statut: 'versé' });
      if (data.netAPayer && Number(data.netAPayer) > 0) {
        await creerEcritureComptable({
          req,
          journalCode: 'PAI',
          compteDebitNumero: '611',
          compteCreditNumero: '512',
          montant: Number(data.netAPayer),
          libelle: `Versement bulletin paie #${data.id}`,
          reference: `Bulletin #${data.id}`,
          moduleSource: 'rh',
          referenceModuleId: String(data.id)
        })
      }
      RhGedBridge.verserBulletinPaie(data, (req as any).utilisateurId)
        .catch(err => console.error('Erreur archivage bulletin GED:', err));
      return res.status(200).send(data);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }
}
