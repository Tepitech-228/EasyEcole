import { Request, Response } from "express";
import { Op } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { Bulletin } from "../models/Bulletin";
import { LigneBulletin } from "../models/LigneBulletin";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { ArchiveGedService } from "../../../core/services/ArchiveGedService";
import { GenerationBulletinService } from "../services/GenerationBulletinService";
import { SemestresParcours } from "../../../core/enums/SemestresParcours";
import { SemestreProgressionService } from "../../../core/services/SemestreProgressionService";
import { logger } from "../../../core/helpers/Logger";
import { RattrapageInscription } from "../../inscription/models/RattrapageInscription";
import { Cours } from "../../inscription/models/Cours";
import { Mcc } from "../../inscription/models/Mcc";
import { Classe } from "../../inscription/models/Classe";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { ListeNoteEvaluation } from "../../inscription/models/ListeNoteEvaluation";
import { TypeNoteEvaluation } from "../../inscription/models/TypeNoteEvaluation";
import { randomUUID } from "crypto";

export default class BulletinController {
  constructor() {}

  private async classeAccessible(req: Request, classeId: number): Promise<boolean> {
    if (req.utilisateurRole === RolesUtilisateur.ADMIN && !req.etablissementId) return true;
    if (!req.etablissementId) return false;
    const classe = await Classe.findByPk(classeId, { attributes: ['id', 'etablissementId'] });
    return !!classe && Number(classe.etablissementId) === Number(req.etablissementId);
  }

// POST /bulletins/generer
  async generer(req: Request, res: Response) {
    const t = await DatabaseConnection.getInstance().sequelize.transaction();

    try {
      const { classeId, semestre, anneeAcademiqueId, salleId, typeReleve } = req.body;

      if (!classeId || !anneeAcademiqueId) {
        await t.rollback();
        return res.status(400).json({ message: 'classeId et anneeAcademiqueId sont requis' });
      }
      if (!await this.classeAccessible(req, Number(classeId))) {
        await t.rollback();
        return res.status(404).json({ message: 'Classe non trouvée sur ce site' });
      }

      const typeDocument = String(typeReleve || 'PROVISOIRE').toUpperCase();
      if (!['PROVISOIRE', 'OFFICIEL'].includes(typeDocument)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Type de relevé invalide' });
      }
      if (req.utilisateurRole !== RolesUtilisateur.SERVICE_EVALUATIONS
        && req.utilisateurRole !== RolesUtilisateur.ADMIN
        && typeDocument === 'OFFICIEL') {
        await t.rollback();
        return res.status(403).json({ success: false, message: 'Seul le Service Évaluations peut générer un relevé officiel' });
      }

      if (typeDocument === 'OFFICIEL') {
        const coursClasse = await Cours.findAll({
          where: { classeId: Number(classeId), ...(semestre ? { semestre } : {}) },
          attributes: ['id', 'intitule']
        });
        const coursIds = coursClasse.map(cours => Number(cours.id));
        const evaluations = await ListeNoteEvaluation.findAll({
          where: {
            coursId: { [Op.in]: coursIds },
            anneeAcademiqueId: Number(anneeAcademiqueId)
          },
          include: [ListeNoteEvaluation.associations.typeNoteEvaluation]
        });
        const manquants: Array<{ coursId: number; cours: string; types: string[] }> = [];
        for (const cours of coursClasse) {
          const evaluationsCours = evaluations.filter(item => Number(item.coursId) === Number(cours.id));
          const categoriesValidees = new Set(
            evaluationsCours
              .filter((item: any) => item.statutGestion === 'valide')
              .map((item: any) => String(item.typeNoteEvaluation?.categorie || '').toLowerCase())
          );
          const typesManquants: string[] = [];
          if (!categoriesValidees.has('devoir')) typesManquants.push('Devoir');
          if (!categoriesValidees.has('examen')) typesManquants.push('Examen');
          if (typesManquants.length) {
            manquants.push({ coursId: Number(cours.id), cours: cours.intitule, types: typesManquants });
          }
        }
        if (manquants.length) {
          await t.rollback();
          return res.status(400).json({
            success: false,
            code: 'RELEVE_OFFICIEL_INCOMPLET',
            message: 'La génération officielle est bloquée',
            pvManquants: manquants,
            proposition: 'Générez un relevé provisoire'
          });
        }
      }

      // Salle optionnelle : si fournie, le bulletin porte salleId et seuls les étudiants
      // liés à cette salle sont inclus (filtrage dans GenerationBulletinService).
      const salleIdNum = salleId !== undefined && salleId !== null && salleId !== ''
        ? Number(salleId)
        : undefined;

      // Semi-contrat : si `semestre` absent, génération pour TOUS les semestres de l'année (1..6, cycle LMD).
      const semestres: string[] = semestre
        ? [semestre]
        : Object.values(SemestresParcours);

      let bulletinsCrees: number[] = [];

      for (const sem of semestres) {
        const resultats = await GenerationBulletinService.generer(
          classeId, sem, anneeAcademiqueId, t, salleIdNum, { refreshExisting: true }
        );

        const ids = resultats.map(r => Number(r.bulletin.id));

        if (ids.length) {
          // Rang calculé par classe effective portée par chaque bulletin généré
          // (cas salle rattachée à une autre classe que le classeId paramètre).
          const classesDistinctes = Array.from(
            new Set(resultats.map(r => String(r.bulletin.classeId)))
          );
          for (const classeEffective of classesDistinctes) {
            await GenerationBulletinService.recalculerRangs(Number(classeEffective), sem, anneeAcademiqueId, t);
          }
          bulletinsCrees.push(...ids);
        }
      }

      if (!bulletinsCrees.length) {
        const cursusCount = await CursusApprenant.count({
          where: { classeId, anneeAcademiqueId }
        });
        if (!cursusCount) {
          await t.rollback();
          return res.status(404).json({ message: 'Aucun apprenant trouvé dans cette classe' });
        }
      }

      await t.commit();

      if (bulletinsCrees.length) {
        await Bulletin.update({
          typeReleve: typeDocument as any,
          formuleAppliquee: 'Devoir 40% + Examen 60%; moyenne generale ponderee ECTS; arrondi classique 2 decimales'
        }, { where: { id: { [Op.in]: bulletinsCrees } }, transaction: undefined });
        for (const bulletinId of bulletinsCrees) {
          const bulletin = await Bulletin.findByPk(bulletinId);
          if (!bulletin?.numeroUnique) {
            const numeroUnique = `ECO-${randomUUID().replace(/-/g, '').toUpperCase()}`;
            await bulletin?.update({
              numeroUnique,
              qrCode: `/verification/releve/${numeroUnique}`,
              version: 'V1'
            });
          }
        }
      }

      const bulletins = await Bulletin.findAll({
        where: { id: { [Op.in]: bulletinsCrees } },
        include: [{ association: Bulletin.associations.lignesBulletins }]
      });

      return res.status(201).json(bulletins);
    } catch (error) {
      await t.rollback();
      logger.error('Erreur génération bulletins:', error);
      return res.status(500).json({ message: 'Erreur lors de la génération' });
    }
  }

  async regenererUn(req: Request, res: Response) {
    const bulletinId = Number(req.params.id);
    if (!Number.isSafeInteger(bulletinId) || bulletinId <= 0) {
      return res.status(400).json({ message: 'Identifiant de bulletin invalide' });
    }

    try {
      const bulletin = await Bulletin.findByPk(bulletinId);
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!bulletin.cursusApprenantId) {
        return res.status(409).json({ message: 'Ce bulletin ne peut pas être régénéré pour un cursus étudiant' });
      }

      const classe = await Classe.findByPk(bulletin.classeId, { attributes: ['id', 'etablissementId'] });
      if (!classe) return res.status(404).json({ message: 'Classe du bulletin introuvable' });
      if (!await this.classeAccessible(req, Number(classe.id))) {
        return res.status(404).json({ message: 'Bulletin non trouvé sur ce site' });
      }

      const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
      let committed = false;
      try {
        const resultats = await GenerationBulletinService.generer(
          Number(bulletin.classeId),
          bulletin.semestre,
          Number(bulletin.anneeAcademiqueId),
          transaction,
          bulletin.salleId ? Number(bulletin.salleId) : undefined,
          {
            refreshExisting: true,
            reissuePublished: true,
            cursusApprenantId: Number(bulletin.cursusApprenantId)
          }
        );
        if (resultats.length === 0) {
          await transaction.rollback();
          return res.status(409).json({ message: 'Les notes disponibles ne permettent pas de régénérer ce bulletin' });
        }

        await GenerationBulletinService.recalculerRangs(
          Number(bulletin.classeId),
          bulletin.semestre,
          Number(bulletin.anneeAcademiqueId),
          transaction
        );
        await transaction.commit();
        committed = true;

        const updatedBulletin = await Bulletin.findByPk(bulletinId, {
          include: [{ association: Bulletin.associations.lignesBulletins }]
        });
        return res.status(200).json({
          success: true,
          message: 'Bulletin recalculé en brouillon. Une nouvelle publication est requise.',
          data: updatedBulletin
        });
      } catch (error) {
        if (!committed) await transaction.rollback();
        throw error;
      }
    } catch (error) {
      logger.error('Erreur régénération bulletin individuel:', error);
      return res.status(500).json({ message: 'Impossible de régénérer ce bulletin' });
    }
  }

  // GET /bulletins
  async getAll(req: Request, res: Response) {
    try {
      const { classeId, semestre, anneeAcademiqueId, statut, page, limit } = req.query;
      if (!req.etablissementId && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
        return res.status(403).json({ message: 'Un site actif est requis pour consulter les bulletins' });
      }

      const where: any = {};
      if (classeId) where.classeId = classeId;
      if (req.query.niveauEtudeId) where.niveauEtudeId = req.query.niveauEtudeId;
      if (req.query.parcoursId) where.parcoursId = req.query.parcoursId;
      if (semestre) where.semestre = semestre;
      if (anneeAcademiqueId) where.anneeAcademiqueId = anneeAcademiqueId;
      if (statut) where.statut = statut;

      const pageNum = Math.max(1, parseInt(page as string) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));
      const offset = (pageNum - 1) * limitNum;

      const { count, rows: bulletins } = await Bulletin.findAndCountAll({
        where,
        include: [
          { association: Bulletin.associations.utilisateur },
          {
            association: Bulletin.associations.classe,
            required: !!req.etablissementId,
            ...(req.etablissementId ? { where: { etablissementId: req.etablissementId } } : {})
          },
          { association: Bulletin.associations.anneeAcademique },
          { association: Bulletin.associations.lignesBulletins }
        ],
        order: [['createdAt', 'DESC']],
        limit: limitNum,
        offset
      });

      return res.json({
        data: bulletins,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: count,
          totalPages: Math.ceil(count / limitNum)
        }
      });
    } catch (error) {
      logger.error('Erreur liste bulletins:', error);
      return res.status(500).json({ message: 'Erreur lors de la récupération' });
    }
  }

  // GET /bulletins/:id
  async getOne(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id), {
        include: [
          { association: Bulletin.associations.utilisateur },
          { association: Bulletin.associations.classe },
          { association: Bulletin.associations.parcours },
          { association: Bulletin.associations.niveauEtude },
          { association: Bulletin.associations.anneeAcademique },
          {
            association: Bulletin.associations.lignesBulletins,
            include: [{ association: LigneBulletin.associations.cours }]
          }
        ]
      });
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }

      const lignes = bulletin.get('lignesBulletins') as LigneBulletin[] | undefined;
      const uesBulletin: {
        ueCode: string;
        ueLibelle: string;
        categorieUe: 'MINEURE' | 'MAJEURE' | 'LIBRE' | null;
        creditEcts: number;
        moyenneUe: number | null;
        estValidee: boolean;
        lignes: LigneBulletin[];
      }[] = [];
      if (bulletin.parcoursId && lignes?.length) {
        const ues = await Cours.findAll({
          where: { parcoursId: bulletin.parcoursId, semestre: bulletin.semestre },
          include: [{
            model: Mcc,
            as: 'mccs',
            required: false,
            include: [{ model: Cours, as: 'cours', required: false }],
          }],
        });
        for (const ue of ues) {
          const mccs = ue.get('mccs') as Array<{ cours?: { id?: number } | null }> | undefined;
          const coursIds = new Set<number>(
            (mccs || [])
              .map(mcc => Number(mcc.cours?.id))
              .filter(id => Number.isFinite(id)),
          );
          const ueLignes = lignes.filter(ligne => coursIds.has(Number(ligne.coursId)));
          if (ueLignes.length === 0) continue;
          const lignesNotees = ueLignes.filter(ligne => ligne.moyenne != null);
          const sommeCoefficients = lignesNotees.reduce(
            (somme, ligne) => somme + (Number(ligne.coefficient) || 1),
            0,
          );
          const moyenneUe = sommeCoefficients
            ? Math.round(lignesNotees.reduce(
                (somme, ligne) =>
                  somme + Number(ligne.moyenne) * (Number(ligne.coefficient) || 1),
                0,
              ) / sommeCoefficients * 100) / 100
            : null;

          uesBulletin.push({
            ueCode: ue.code,
            ueLibelle: ue.intitule,
            categorieUe: ue.categorieUe || null,
            creditEcts: ue.creditEcts || ue.credit || 0,
            moyenneUe,
            estValidee: moyenneUe != null && moyenneUe >= 10,
            lignes: ueLignes,
          });
        }
      }
      return res.json({ ...bulletin.toJSON(), ues: uesBulletin });
    } catch (error) {
      logger.error('Erreur détail bulletin:', error);
      return res.status(500).json({ message: 'Erreur lors de la récupération' });
    }
  }

  // PUT /bulletins/:id
  async update(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id));
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }

      if (bulletin.statut === 'publie') {
        return res.status(400).json({ message: 'Impossible de modifier un bulletin publié' });
      }

      const { appreciation } = req.body;
      if (appreciation !== undefined) {
        await bulletin.update({ appreciation });
      }

      return res.json(bulletin);
    } catch (error) {
      logger.error('Erreur mise à jour bulletin:', error);
      return res.status(500).json({ message: 'Erreur lors de la mise à jour' });
    }
  }

  // PUT /bulletins/:id/publier
  async publier(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id));
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }
      if (bulletin.statut === 'publie') return res.status(400).json({ message: 'Déjà publié' });

      await bulletin.update({
        statut: 'publie',
        datePublication: new Date()
      });

      await ArchiveGedService.archiverBulletin({
        id: Number(bulletin.id),
        anneeAcademiqueId: Number(bulletin.anneeAcademiqueId),
        parcoursId: Number(bulletin.parcoursId),
        niveauEtudeId: Number(bulletin.niveauEtudeId),
        classeId: Number(bulletin.classeId),
        semestre: bulletin.semestre,
        cursusApprenantId: bulletin.cursusApprenantId ? Number(bulletin.cursusApprenantId) : undefined,
        mention: bulletin.mention,
        moyenneGenerale: bulletin.moyenneGenerale
      });

      return res.json(bulletin);
    } catch (error) {
      logger.error('Erreur publication bulletin:', error);
      return res.status(500).json({ message: 'Erreur lors de la publication' });
    }
  }

  // PUT /bulletins/:id/signer-enseignant
  async signerEnseignant(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id));
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }

      const { signature } = req.body;
      if (!signature) return res.status(400).json({ message: 'Signature requise' });

      await bulletin.update({
        signatureEnseignant: signature,
        dateSignatureEnseignant: new Date()
      });

      return res.json(bulletin);
    } catch (error) {
      logger.error('Erreur signature enseignant:', error);
      return res.status(500).json({ message: 'Erreur lors de la signature' });
    }
  }

  // PUT /bulletins/:id/signer-chef
  async signerChef(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id));
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }

      const { signature } = req.body;
      if (!signature) return res.status(400).json({ message: 'Signature requise' });

      await bulletin.update({
        signatureChef: signature,
        dateSignatureChef: new Date()
      });

      return res.json(bulletin);
    } catch (error) {
      logger.error('Erreur signature chef:', error);
      return res.status(500).json({ message: 'Erreur lors de la signature' });
    }
  }

  // DELETE /bulletins/:id
  async delete(req: Request, res: Response) {
    try {
      const bulletin = await Bulletin.findByPk(Number(req.params.id));
      if (!bulletin) return res.status(404).json({ message: 'Bulletin non trouvé' });
      if (!await this.classeAccessible(req, Number(bulletin.classeId))) {
        return res.status(404).json({ message: 'Bulletin non trouvé' });
      }

      await bulletin.destroy();
      return res.status(204).end();
    } catch (error) {
      logger.error('Erreur suppression bulletin:', error);
      return res.status(500).json({ message: 'Erreur lors de la suppression' });
    }
  }

  // GET /bulletins/moyennes
  async getMoyennes(req: Request, res: Response) {
    try {
      const { anneeAcademiqueId, semestre, classeId } = req.query;
      if (!req.etablissementId && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
        return res.status(403).json({ message: 'Un site actif est requis pour consulter les moyennes' });
      }
      const where: any = { statut: { [Op.ne]: 'brouillon' } };
      if (anneeAcademiqueId) where.anneeAcademiqueId = anneeAcademiqueId;
      if (semestre) where.semestre = semestre;
      if (classeId) where.classeId = classeId;

      const bulletins = await Bulletin.findAll({
        where,
        include: [
          { association: Bulletin.associations.utilisateur },
          {
            association: Bulletin.associations.classe,
            required: !!req.etablissementId,
            ...(req.etablissementId ? { where: { etablissementId: req.etablissementId } } : {})
          }
        ]
      });

      const grouped: any = {};
      for (const b of bulletins) {
        const key = String(b.classeId);
        if (!grouped[key]) {
          grouped[key] = {
            classeId: b.classeId,
            classe: b.classe?.libelle || '',
            effectif: 0,
            sommeMoyennes: 0,
            moyenneMin: Infinity,
            moyenneMax: -Infinity,
            admis: 0,
            meilleurEleve: '',
            meilleureMoyenne: -Infinity
          };
        }
        const g = grouped[key];
        g.effectif++;
        if (b.moyenneGenerale != null) {
          g.sommeMoyennes += b.moyenneGenerale;
          g.moyenneMin = Math.min(g.moyenneMin, b.moyenneGenerale);
          g.moyenneMax = Math.max(g.moyenneMax, b.moyenneGenerale);
          if (b.moyenneGenerale >= 10) g.admis++;
          if (b.moyenneGenerale > g.meilleureMoyenne) {
            g.meilleureMoyenne = b.moyenneGenerale;
            g.meilleurEleve = (b.utilisateur?.nom || '') + ' ' + (b.utilisateur?.prenoms || '');
          }
        }
      }

      const resultats = Object.values(grouped).map((g: any) => ({
        classe: g.classe,
        effectif: g.effectif,
        moyenneGenerale: g.effectif > 0 ? +(g.sommeMoyennes / g.effectif).toFixed(2) : 0,
        moyenneMin: g.moyenneMin === Infinity ? 0 : g.moyenneMin,
        moyenneMax: g.moyenneMax === -Infinity ? 0 : g.moyenneMax,
        tauxReussite: g.effectif > 0 ? +((g.admis / g.effectif) * 100).toFixed(1) : 0,
        meilleurEleve: g.meilleurEleve
      }));

      return res.json(resultats);
    } catch (error) {
      logger.error('Erreur moyennes:', error);
      return res.status(500).json({ message: 'Erreur lors du calcul des moyennes' });
    }
  }

// GET /bulletins/mon-releve
  async monReleve(req: Request, res: Response) {
    try {
      const utilisateurId = req.utilisateurId!;
      if (!utilisateurId) return res.status(401).json({ message: 'Non authentifié' });

      // Restriction 1ère année : un apprenant en Licence 1 ne doit voir QUE les
      // bulletins des semestres 1 et 2 (déterminé via son niveau d'étude courant).
      const semestresAutorises = await SemestreProgressionService.getSemestresAutorisesApprenant(utilisateurId);

      const where: any = { utilisateurId, statut: 'publie' };
      // Bulletin.semestre est un ENUM ('semestre1'..'semestre6') exploitable : on
      // filtre directement les bulletins d'une première année sur les semestres 1-2.
      if (semestresAutorises) {
        where.semestre = { [Op.in]: semestresAutorises };
      }

      const bulletin = await Bulletin.findOne({
        where,
        include: [
          { association: Bulletin.associations.classe },
          { association: Bulletin.associations.anneeAcademique },
          {
            association: Bulletin.associations.lignesBulletins,
            include: [{ association: LigneBulletin.associations.cours }]
          }
        ],
        order: [['datePublication', 'DESC']]
      });
      if (!bulletin) return res.status(404).json({ message: 'Aucun bulletin publié trouvé' });
      const rattrapageEffectue = await RattrapageInscription.count({
        where: {
          demandePar: utilisateurId,
          noteRattrapage: { [Op.ne]: null },
          statut: 'valide'
        }
      });
      (bulletin as any).setDataValue('aFaitRattrapage', rattrapageEffectue > 0);
      return res.json(bulletin);
    } catch (error) {
      logger.error('Erreur relevé:', error);
      return res.status(500).json({ message: 'Erreur lors de la récupération' });
    }
  }
}
