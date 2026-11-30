import { Request, Response } from "express";
import { ComiteOrientation } from "../models/ComiteOrientation";
import { Utilisateur } from "../models/Utilisateur";
import { CoursParticipant } from "../../inscription/models/CoursParticipant";
import { Cours } from "../../inscription/models/Cours";
import { CursusApprenant } from "../../inscription/models/CursusApprenant";
import { Parcours } from "../../inscription/models/Parcours";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";

export default class ComiteOrientationController {

    constructor() { }

    private static async estPrescripteur(req: Request): Promise<boolean> {
        const role = (req as any).utilisateurRole;
        if (role === RolesUtilisateur.ADMIN) return true;
        if (role !== RolesUtilisateur.COMITE_ORIENTATION || !(req as any).utilisateurId) return false;

        const membre = await ComiteOrientation.findOne({
            where: { utilisateurId: (req as any).utilisateurId },
            attributes: ['estPrescripteur'],
        });
        return Boolean(membre?.estPrescripteur);
    }

    static async getUeEtudiant(req: Request, res: Response): Promise<Response> {
        try {
            if (!(await ComiteOrientationController.estPrescripteur(req))) {
                return res.status(403).json({
                    success: false,
                    message: "Cette action est réservée aux membres du comité habilités prescripteurs."
                });
            }

            const utilisateurId = Number(req.params.utilisateurId);
            if (!Number.isSafeInteger(utilisateurId) || utilisateurId <= 0) {
                return res.status(400).json({ success: false, message: "Identifiant d'étudiant invalide." });
            }

            const etudiant = await Utilisateur.findByPk(utilisateurId, {
                attributes: ['id', 'role'],
            });
            if (!etudiant || etudiant.role !== RolesUtilisateur.APPRENANT) {
                return res.status(404).json({ success: false, message: "Étudiant non trouvé." });
            }

            const ues = await CoursParticipant.findAll({
                where: { utilisateurId },
                attributes: ['id', 'coursId'],
                include: [{
                    association: CoursParticipant.associations.cours,
                    attributes: ['id', 'code', 'intitule', 'semestre', 'parcoursId'],
                }],
            });
            return res.status(200).send(ues);
        } catch (error) {
            console.error('Erreur chargement UE étudiant:', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    /**
     * Permet à un membre du comité d'orientation d'ajouter des UE à un étudiant
     * dans un parcours spécifique (en plus de ses UE actuelles).
     */
    static async ajouterUeEtudiant(req: Request, res: Response): Promise<Response> {
        try {
            if (!(await ComiteOrientationController.estPrescripteur(req))) {
                return res.status(403).json({
                    success: false,
                    message: "Cette action est réservée aux membres du comité habilités prescripteurs."
                });
            }

            const { utilisateurId, parcoursId, ueIds } = req.body;

            if (!utilisateurId || !parcoursId || !ueIds || !Array.isArray(ueIds)) {
                return res.status(400).json({
                    success: false,
                    message: "utilisateurId, parcoursId et ueIds (tableau) sont requis"
                });
            }

            const apprenantId = Number(utilisateurId);
            const parcoursIdNumber = Number(parcoursId);
            if (
                !Number.isSafeInteger(apprenantId) || apprenantId <= 0 ||
                !Number.isSafeInteger(parcoursIdNumber) || parcoursIdNumber <= 0
            ) {
                return res.status(400).json({ success: false, message: "Identifiant d'étudiant ou de parcours invalide." });
            }

            // Vérifier que l'étudiant existe
            const etudiant = await Utilisateur.findByPk(apprenantId);
            if (!etudiant) {
                return res.status(404).json({ success: false, message: "Étudiant non trouvé" });
            }
            if (etudiant.role !== RolesUtilisateur.APPRENANT) {
                return res.status(400).json({ success: false, message: "L'utilisateur sélectionné n'est pas un étudiant." });
            }

            // Vérifier que le parcours existe
            const parcours = await Parcours.findByPk(parcoursIdNumber);
            if (!parcours) {
                return res.status(404).json({ success: false, message: "Parcours non trouvé" });
            }

            if (ueIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Aucune UE à ajouter (tableau ueIds vide)"
                });
            }

            const ueIdsUniques = [...new Set(ueIds.map((id: unknown) => Number(id)))];
            if (ueIdsUniques.some(id => !Number.isSafeInteger(id) || id <= 0)) {
                return res.status(400).json({ success: false, message: "Un ou plusieurs identifiants d'UE sont invalides." });
            }

            // Règle métier : le membre prescripteur AJOUTE des UE/ECUE EN PLUS
            // de la base de l'étudiant (niveau / parcours / filière). C'est un
            // cumul, pas un remplacement. On contrôle donc uniquement
            // l'EXISTENCE des UE et l'on accepte aussi bien les UE d'un autre
            // parcours que celles qui n'appartiennent à aucun parcours.
            //
            // TODO(schema) : la distinction base / prescrit reste DÉDUITE de
            // l'écart de parcours, faute de marqueur en base (les migrations de
            // schéma sont momentanément indisponibles). Limite connue : si
            // l'étudiant change de parcours, toutes ses UE s'inversent. Un
            // marqueur persistant sera introduit dès que le schéma pourra évoluer.
            const ueValides = await Cours.findAll({ where: { id: ueIdsUniques } });
            const ueValidesIds = ueValides.map((ue: any) => ue.id);
            const ueManquantes = ueIdsUniques.filter((id: number) => !ueValidesIds.includes(id));

            if (ueManquantes.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: "UE introuvable(s)",
                    ueManquantes
                });
            }

            // Année académique : aucune valeur devinée. Le modèle
            // AnneeAcademique ne porte ni dates ni indicateur « active », on
            // reprend donc l'année du cursus déjà ouvert par l'étudiant ; à
            // défaut, l'appelant doit la fournir explicitement.
            let anneeAcademiqueId: number | null = req.body.anneeAcademiqueId ?? null;

            if (!anneeAcademiqueId) {
                const cursusExistant = await CursusApprenant.findOne({
                    where: { utilisateurId: apprenantId },
                    order: [['id', 'DESC']]
                });
                anneeAcademiqueId = cursusExistant?.anneeAcademiqueId ?? null;
            }

            // Rattacher la prescription au cursus le plus récent de l'étudiant.
            // Le parcours choisi sert au catalogue d'UE et ne doit pas créer un
            // second cursus quand l'étudiant en possède déjà un.
            let cursus = await CursusApprenant.findOne({
                where: { utilisateurId: apprenantId },
                order: [['id', 'DESC']]
            });

            if (!cursus) {
                if (!anneeAcademiqueId) {
                    return res.status(400).json({
                        success: false,
                        message: "Année académique de l'étudiant introuvable : renseignez anneeAcademiqueId."
                    });
                }
                if (parcours.niveauEtudeId == null) {
                    return res.status(400).json({
                        success: false,
                        message: "Le cursus de l'étudiant ne peut pas être créé tant que le parcours n'est associé à aucun niveau."
                    });
                }

                cursus = await CursusApprenant.create({
                    utilisateurId: apprenantId,
                    etablissementId: parcours.etablissementId ?? null,
                    parcoursId: parcoursIdNumber,
                    niveauEtudeId: parcours.niveauEtudeId,
                    classeId: null,
                    anneeAcademiqueId,
                    demandeInscriptionId: undefined,
                    externe: false,
                    intituleParcours: parcours.titre || ''
                });
            }

            // Ajouter les UE à l'étudiant (éviter les doublons)
            const resultats = [];
            for (const ueId of ueIdsUniques) {
                const [coursParticipant, created] = await CoursParticipant.findOrCreate({
                    where: { utilisateurId: apprenantId, coursId: ueId },
                    defaults: {
                        utilisateurId: apprenantId,
                        coursId: ueId,
                        cursusApprenantId: cursus.id
                    }
                });

                resultats.push({
                    ueId,
                    created,
                    message: created ? "UE ajoutée" : "UE déjà assignée"
                });
            }

            // Récupérer la liste mise à jour des UE de l'étudiant
            const ueMaj = await CoursParticipant.findAll({
                where: { utilisateurId: apprenantId },
                include: [{ association: CoursParticipant.associations.cours }]
            });

            return res.status(200).json({
                success: true,
                message: `${resultats.filter(r => r.created).length} UE ajoutée(s) à l'étudiant`,
                resultats,
                ue: ueMaj
            });
        } catch (error) {
            console.error('Erreur ajout UE étudiant:', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getProfile(req: Request, res: Response): Promise<Response> {
        try {
            const membre = await ComiteOrientation.findOne({
                where: { utilisateurId: (req as any).utilisateurId },
                attributes: ['id', 'fonction', 'estPrescripteur', 'estSignataireApi', 'utilisateurId'],
                include: [{
                    association: ComiteOrientation.associations.utilisateur,
                    attributes: ['id', 'nom', 'prenoms', 'identifiant', 'email'],
                }]
            })

            if (!membre) {
                return res.status(404).json({ success: false, message: "Membre du comité non trouvé" })
            }

            return res.status(200).send(membre)
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async updateProfile(req: Request, res: Response): Promise<Response | null> {
        try {
            let membre = await ComiteOrientation.findOne({
                where: { utilisateurId: (req as any).utilisateurId }
            })

            if (membre) {
                await membre.update({ fonction: req.body.fonction })
            } else {
                membre = await ComiteOrientation.create({
                    utilisateurId: (req as any).utilisateurId,
                    fonction: req.body.fonction,
                    estPrescripteur: false
                })
            }

            return res.status(200).send(membre)
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }
}
