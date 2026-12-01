import { Request, Response } from "express";
import { Op, fn, col, literal } from "sequelize";
import os from "os";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { EtatsDePresence } from "../../../core/enums/EtatsDePresence";
import { Apprenant } from "../../auth/models/Apprenant";
import { Enseignant } from "../../auth/models/Enseignant";
import { PersonnelAdministratif } from "../../auth/models/PersonnelAdministratif";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { CursusApprenant } from "../models/CursusApprenant";
import { DemandeInscription } from "../models/DemandeInscription";
import { ComiteVote } from "../models/ComiteVote";
import { PreInscription } from "../models/PreInscription";
import { Seance } from "../models/Seance";
import { Cours } from "../models/Cours";
import { Classe } from "../models/Classe";
import { CoursParticipant } from "../models/CoursParticipant";
import { PresenceCoursParticipant } from "../models/PresenceCoursParticipant";
import { NoteEvaluation } from "../models/NoteEvaluation";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import { RhPlanningPersonnel } from "../../rh/models/RhPlanningPersonnel";
import { Notification } from "../../elearning/models/Notification";
import { Echeance } from "../models/Echeance";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { Bordereau } from "../models/Bordereau";
import { Session } from "../models/Session";
import { PaiementInscription } from "../models/PaiementInscription";
import { SemestreProgressionService } from "../../../core/services/SemestreProgressionService";
import { Etablissement } from "../../etablissement/models/Etablissement";

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

function toDateOnlyString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function echeanceDateStr(dateLimite: Date | string): string {
  return typeof dateLimite === 'string' ? dateLimite : toDateOnlyString(dateLimite);
}

function buildLibelleEcheance(e: Echeance): string {
  if (e.moisConcerne) return `Échéance ${e.moisConcerne}`;
  return `Échéance n°${e.numeroEcheance} (${e.type === 'scolarite' ? 'Scolarité' : 'Inscription'})`;
}

class DashboardController {

    static async getDashboard(req: Request, res: Response): Promise<Response> {
        try {
            const utilisateurId = req.utilisateurId!;
            const role = req.utilisateurRole as RolesUtilisateur;

            switch (role) {
                case RolesUtilisateur.ADMIN:
                    return res.json(await DashboardController.getAdminDashboard(req.etablissementId));
                case RolesUtilisateur.INSTITUTION:
                    return res.json(await DashboardController.getInstitutionDashboard());
                case RolesUtilisateur.ENSEIGNANT:
                    return res.json(await DashboardController.getEnseignantDashboard(utilisateurId, req.etablissementId));
                case RolesUtilisateur.APPRENANT:
                    return res.json(await DashboardController.getApprenantDashboard(utilisateurId));
                case RolesUtilisateur.CABINET_COMPTABLE:
                    return res.json(await DashboardController.getComptableDashboard());
                case RolesUtilisateur.ESA_COMPTA:
                    return res.json(await DashboardController.getEsacomptaDashboard());
                case RolesUtilisateur.COMITE_ORIENTATION:
                    return res.json(await DashboardController.getOrientationDashboard());
                case RolesUtilisateur.RESSOURCES_HUMAINES:
                    return res.json(await DashboardController.getRHDashboard());
                default:
                    return res.json(await DashboardController.getDefaultDashboard(utilisateurId, req.etablissementId));
            }
        } catch (error) {
            return res.status(500).json({ success: false, message: 'Erreur dashboard', error });
        }
    }

    private static async getAdminDashboard(etablissementId?: number | null) {
        const annee = new Date().getFullYear();
        const debutAnnee = new Date(annee, 0, 1);
        const finAnnee = new Date(annee, 11, 31, 23, 59, 59);
        const siteId = Number.isSafeInteger(Number(etablissementId)) && Number(etablissementId) > 0
            ? Number(etablissementId)
            : undefined;
        const siteWhere: { etablissementId?: number } = siteId === undefined ? {} : { etablissementId: siteId };
        const siteUserIds = siteId === undefined
            ? undefined
            : (await SiteUtilisateur.findAll({
                where: { etablissementId: siteId },
                attributes: ['utilisateurId'],
                raw: true,
            })).map(row => Number(row.utilisateurId));
        const now = new Date();
        const sitePersonnelWhere = siteId === undefined ? {} : {
            [Op.or]: [
                { etablissementId: siteId },
                { utilisateurId: { [Op.in]: siteUserIds || [] } },
            ],
        };
        const demandesOuvertesWhere = {
            ...siteWhere,
            [Op.or]: [
                { statutPipeline: null },
                { statutPipeline: { [Op.notIn]: ['valide', 'rejete'] } },
            ],
        };
        const statutsDemandeAudites = ['authentifie', 'saisie_validee', 'transmis_comite', 'valide', 'correction_demandee', 'rejete'];
        const statutsBordereauAudites = ['valide', 'rejete', 'en_saisie_comptable', 'traite'];
        const bordereauRecouvrementWhere = {
            ...siteWhere,
            statutPaiement: { [Op.in]: ['saisi', 'finalise'] },
            saisiParId: { [Op.ne]: null },
            dateSaisieComptable: { [Op.ne]: null },
            montant: { [Op.gt]: 0 },
        };

        const [totalApprenants, totalEnseignants, totalSessions, sessionsOuvertes, demandesEnAttente, demandesValidees, demandesRejetees, recentDemandes, demandesParMois, cursusActifs, totalClasses, totalCours, totalPaiements, echeancesImpayees, totalComptesApprenants, totalPersonnelAdministratif, totalSurveillants, demandesOuvertes, totalDemandes, demandesAuditees, totalBordereaux, bordereauxAudites, etudiantsRecouvres, montantRecouvre] = await Promise.all([
            siteId === undefined
                ? CursusApprenant.count({ distinct: true, col: 'utilisateurId' })
                : CursusApprenant.count({ where: siteWhere, distinct: true, col: 'utilisateurId' }),
            siteUserIds === undefined
                ? Enseignant.count()
                : Enseignant.count({ where: { utilisateurId: { [Op.in]: siteUserIds } } }),
            Session.count({ where: siteWhere }),
            Session.count({
                where: {
                    ...siteWhere,
                    dateDebut: { [Op.lte]: now },
                    dateFin: { [Op.gte]: now },
                },
            }),
            PreInscription.count({
                where: { statut: 'en_attente' },
                include: [{
                    association: PreInscription.associations.demandeInscription,
                    where: siteWhere,
                    required: siteId !== undefined,
                }],
            }),
            PreInscription.count({
                where: { statut: 'valide' },
                include: [{
                    association: PreInscription.associations.demandeInscription,
                    where: siteWhere,
                    required: siteId !== undefined,
                }],
            }),
            PreInscription.count({
                where: { statut: 'rejete' },
                include: [{
                    association: PreInscription.associations.demandeInscription,
                    where: siteWhere,
                    required: siteId !== undefined,
                }],
            }),
            DemandeInscription.findAll({
                where: siteWhere,
                order: [['dateDemande', 'DESC']],
                limit: 5,
                include: [
                    { association: DemandeInscription.associations.utilisateur, attributes: ['nom', 'prenoms'] },
                    { association: DemandeInscription.associations.preInscription, attributes: ['statut'] },
                ],
                attributes: ['id', 'dateDemande', 'matricule'],
            }),
            DemandeInscription.findAll({
                where: { ...siteWhere, dateDemande: { [Op.between]: [debutAnnee, finAnnee] } },
                attributes: [
                    [fn('MONTH', col('dateDemande')), 'mois'],
                    [fn('COUNT', col('id')), 'total'],
                ],
                group: [fn('MONTH', col('dateDemande'))],
                raw: true,
            }),
            CursusApprenant.findAll({
                where: siteWhere,
                attributes: ['utilisateurId', 'parcoursId', 'intituleParcours', 'createdAt'],
                include: [{ association: CursusApprenant.associations.parcours, attributes: ['id', 'titre'] }],
                order: [['createdAt', 'DESC'], ['id', 'DESC']],
            }),
            Classe.count({ where: siteWhere }),
            Cours.count({ where: siteWhere }),
            siteId === undefined
                ? PaiementInscription.count()
                : PaiementInscription.count({
                    include: [{
                        association: PaiementInscription.associations.demandeInscription,
                        where: siteWhere,
                        required: true,
                    }],
                }),
            Echeance.count({
                where: { statut: { [Op.in]: ['impaye', 'partiel'] } },
                include: siteId === undefined ? [] : [{
                    association: Echeance.associations.dossierEtudiant,
                    where: siteWhere,
                    required: true,
                }],
            }),
            siteId === undefined
                ? Apprenant.count()
                : Apprenant.count({
                    include: [{
                        association: Apprenant.associations.utilisateur,
                        where: {
                            [Op.or]: [
                                { etablissementId: siteId },
                                { id: { [Op.in]: siteUserIds || [] } },
                            ],
                        },
                        required: true,
                    }],
                }),
            PersonnelAdministratif.count({
                where: sitePersonnelWhere,
                include: [{
                    association: PersonnelAdministratif.associations.utilisateur,
                    where: { role: RolesUtilisateur.PERSONNEL_ADMINISTRATIF },
                    required: true,
                }],
                distinct: true,
                col: 'id',
            }),
            PersonnelAdministratif.count({
                where: sitePersonnelWhere,
                include: [{
                    association: PersonnelAdministratif.associations.utilisateur,
                    where: { role: RolesUtilisateur.SURVEILLANT },
                    required: true,
                }],
                distinct: true,
                col: 'id',
            }),
            DemandeInscription.count({ where: demandesOuvertesWhere }),
            DemandeInscription.count({ where: siteWhere }),
            DemandeInscription.count({
                where: { ...siteWhere, statutPipeline: { [Op.in]: statutsDemandeAudites } },
            }),
            Bordereau.count({ where: siteWhere }),
            Bordereau.count({
                where: { ...siteWhere, statut: { [Op.in]: statutsBordereauAudites } },
            }),
            Bordereau.count({
                where: bordereauRecouvrementWhere,
                distinct: true,
                col: 'utilisateurId',
            }),
            Bordereau.sum('montant', { where: bordereauRecouvrementWhere }),
        ]);
        const montantRecouvreTotal = Number(montantRecouvre) || 0;

        // 12 valeurs (Jan → Déc) pour le graphique des demandes du site actif.
        const moisCounts: number[] = Array(12).fill(0);
        for (const g of demandesParMois as any[]) {
            const mois = Number(g.mois);
            if (mois >= 1 && mois <= 12) moisCounts[mois - 1] = Number(g.total);
        }

        const derniersCursusParEtudiant = new Map<number, CursusApprenant>();
        for (const cursus of cursusActifs) {
            const utilisateurId = Number(cursus.utilisateurId);
            if (!derniersCursusParEtudiant.has(utilisateurId)) {
                derniersCursusParEtudiant.set(utilisateurId, cursus);
            }
        }

        const etudiantsParFiliereMap = new Map<string, number>();
        for (const cursus of derniersCursusParEtudiant.values()) {
            const libelle = cursus.parcours?.titre || cursus.intituleParcours || `Filière ${cursus.parcoursId}`;
            etudiantsParFiliereMap.set(libelle, (etudiantsParFiliereMap.get(libelle) || 0) + 1);
        }
        const etudiantsParFiliere = Array.from(etudiantsParFiliereMap.entries())
            .map(([filiere, total]) => ({ filiere, total }))
            .sort((a, b) => b.total - a.total);
        const bordereauxParEtape = await DashboardController.getBordereauxAffectationsAdmin(siteWhere);

        // Métriques système (CPU, RAM)
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const usedMem = totalMem - freeMem;
        const memUsagePercent = Math.round((usedMem / totalMem) * 100);
        const cpus = os.cpus();
        const cpuCount = cpus.length;
        const loadAvg = os.loadavg();

        return {
            success: true,
            role: 'admin',
            data: {
                totalApprenants,
                totalComptesApprenants,
                totalEnseignants,
                totalPersonnelAdministratif,
                totalSurveillants,
                totalClasses,
                totalCours,
                totalPaiements,
                echeancesImpayees,
                totalSessions,
                demandesEnAttente,
                demandesOuvertes,
                demandesAuditees,
                totalDemandes,
                bordereauxAudites,
                totalBordereaux,
                bordereauxParEtape,
                etudiantsRecouvres,
                montantRecouvre: montantRecouvreTotal,
                sessionsOuvertes,
                demandesParStatut: {
                    validees: demandesValidees,
                    enAttente: demandesEnAttente,
                    rejetees: demandesRejetees,
                },
                demandesParMois: moisCounts,
                etudiantsParFiliere,
                recentDemandes: await Promise.all(recentDemandes.map(async (d) => {
                    const u = d.utilisateur;
                    return {
                        id: d.id,
                        dateDemande: d.dateDemande,
                        matricule: d.matricule,
                        utilisateur: u ? { nom: u.nom, prenoms: u.prenoms } : null,
                        preInscription: d.preInscription ? { statut: d.preInscription.statut } : null,
                    };
                })),
                // Métriques système
                system: {
                    cpuCount,
                    cpuModel: cpus[0]?.model || 'N/A',
                    loadAvg1m: loadAvg[0]?.toFixed(2) || 0,
                    loadAvg5m: loadAvg[1]?.toFixed(2) || 0,
                    loadAvg15m: loadAvg[2]?.toFixed(2) || 0,
                    memTotal: Math.round(totalMem / (1024 * 1024 * 1024) * 100) / 100, // GB
                    memUsed: Math.round(usedMem / (1024 * 1024 * 1024) * 100) / 100, // GB
                    memFree: Math.round(freeMem / (1024 * 1024 * 1024) * 100) / 100, // GB
                    memUsagePercent,
                    platform: os.platform(),
                    uptime: Math.round(os.uptime() / 3600 * 10) / 10, // hours
                },
            }};
    }

    private static async getBordereauxAffectationsAdmin(siteWhere: { etablissementId?: number }) {
        const statutsAudit = ['en_attente'];
        const statutsRecouvrement = ['valide', 'en_saisie_comptable'];
        const chargerRepartition = (champ: 'auditAssigneAId' | 'recouvrementAssigneAId', statuts: string[]) =>
            Bordereau.findAll({
                attributes: [
                    champ,
                    'etablissementId',
                    [fn('COUNT', col('id')), 'total'],
                ],
                where: {
                    ...siteWhere,
                    statut: { [Op.in]: statuts },
                    [champ]: { [Op.ne]: null },
                },
                group: [champ, 'etablissementId'],
                raw: true,
            }) as unknown as Promise<Array<Record<string, unknown>>>;

        const [totalAudit, totalRecouvrement, lignesAudit, lignesRecouvrement] = await Promise.all([
            Bordereau.count({ where: { ...siteWhere, statut: { [Op.in]: statutsAudit } } }),
            Bordereau.count({ where: { ...siteWhere, statut: { [Op.in]: statutsRecouvrement } } }),
            chargerRepartition('auditAssigneAId', statutsAudit),
            chargerRepartition('recouvrementAssigneAId', statutsRecouvrement),
        ]);
        const utilisateurIds = [...new Set([...lignesAudit, ...lignesRecouvrement]
            .map(ligne => Number(ligne.auditAssigneAId ?? ligne.recouvrementAssigneAId))
            .filter(id => Number.isSafeInteger(id) && id > 0))];
        const siteIds = [...new Set([...lignesAudit, ...lignesRecouvrement]
            .map(ligne => Number(ligne.etablissementId))
            .filter(id => Number.isSafeInteger(id) && id > 0))];
        const [utilisateurs, etablissements] = await Promise.all([
            utilisateurIds.length > 0
                ? Utilisateur.findAll({
                    where: { id: { [Op.in]: utilisateurIds } },
                    attributes: ['id', 'nom', 'prenoms', 'role'],
                })
                : Promise.resolve([]),
            siteIds.length > 0
                ? Etablissement.findAll({
                    where: { id: { [Op.in]: siteIds } },
                    attributes: ['id', 'nom'],
                })
                : Promise.resolve([]),
        ]);
        const utilisateursParId = new Map(utilisateurs.map(utilisateur => [Number(utilisateur.id), utilisateur]));
        const etablissementsParId = new Map(etablissements.map(etablissement => [Number(etablissement.id), etablissement.nom]));
        const construireEtape = (
            lignes: Array<Record<string, unknown>>,
            champ: 'auditAssigneAId' | 'recouvrementAssigneAId',
            role: RolesUtilisateur,
            total: number,
        ) => {
            const parAgent = lignes.flatMap(ligne => {
                const utilisateurId = Number(ligne[champ]);
                const utilisateur = utilisateursParId.get(utilisateurId);
                if (!utilisateur || utilisateur.role !== role) return [];
                const etablissementId = Number(ligne.etablissementId);
                return [{
                    utilisateurId,
                    nom: utilisateur.nom,
                    prenoms: utilisateur.prenoms,
                    etablissementId: Number.isSafeInteger(etablissementId) && etablissementId > 0 ? etablissementId : null,
                    etablissement: etablissementsParId.get(etablissementId) ?? 'Site non défini',
                    total: Number(ligne.total) || 0,
                }];
            }).sort((a, b) =>
                a.etablissement.localeCompare(b.etablissement)
                || a.nom.localeCompare(b.nom)
                || a.prenoms.localeCompare(b.prenoms),
            );
            const affectes = parAgent.reduce((somme, agent) => somme + agent.total, 0);
            return { total, nonAffectes: Math.max(0, total - affectes), parAgent };
        };

        return {
            audit: construireEtape(lignesAudit, 'auditAssigneAId', RolesUtilisateur.CABINET_COMPTABLE, totalAudit),
            recouvrement: construireEtape(lignesRecouvrement, 'recouvrementAssigneAId', RolesUtilisateur.ESA_COMPTA, totalRecouvrement),
        };
    }

    private static async getEnseignantDashboard(utilisateurId: number, etablissementId?: number | null) {
        const today = new Date();
        const todayStr = today.toISOString().slice(0, 10);
        const todayName = String(today.getUTCDay() || 7);
        const dayOfWeek = today.getUTCDay() || 7;
        const weekStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
        weekStart.setUTCDate(weekStart.getUTCDate() - dayOfWeek + 1);
        const weekEnd = new Date(weekStart);
        weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
        const weekStartStr = weekStart.toISOString().slice(0, 10);
        const weekEndStr = weekEnd.toISOString().slice(0, 10);
        const siteId = Number.isSafeInteger(Number(etablissementId)) && Number(etablissementId) > 0
            ? Number(etablissementId)
            : undefined;
        const siteWhere = siteId === undefined ? {} : { etablissementId: siteId };
        const coursSiteWhere = siteId === undefined
            ? {}
            : { [Op.or]: [{ etablissementId: siteId }, { etablissementId: null }] };
        const enseignant = await Enseignant.findOne({ where: { utilisateurId } });

        const [seances, seancesSemaine, listeNotes, totalCours, totalApprenants] = enseignant
            ? await Promise.all([
                Seance.findAll({
                    where: {
                        enseignantId: enseignant.id,
                        jourSemaine: todayName,
                        dateDebut: { [Op.lte]: todayStr },
                        dateFin: { [Op.gte]: todayStr },
                        ...siteWhere,
                    },
                    include: [
                        { association: 'cours', attributes: ['id', 'intitule'] },
                        { association: 'salleDeClasse', attributes: ['id', 'libelle'] },
                    ],
                    order: [['heureDebut', 'ASC']],
                }),
                Seance.findAll({
                    where: {
                        enseignantId: enseignant.id,
                        jourSemaine: { [Op.in]: DAYS.slice(1).map((_, index) => String(index + 1)) },
                        dateDebut: { [Op.lte]: weekEndStr },
                        dateFin: { [Op.gte]: weekStartStr },
                        ...siteWhere,
                    },
                    attributes: ['jourSemaine'],
                    raw: true,
                }),
                ListeNoteEvaluation.findAll({
                    where: {
                        enseignantId: enseignant.id,
                        statutGestion: 'publie',
                        saisieBloquee: false,
                    },
                    attributes: ['id', 'coursId'],
                    include: [{
                        association: ListeNoteEvaluation.associations.cours,
                        attributes: ['id', 'intitule'],
                        where: coursSiteWhere,
                        required: true,
                    }],
                }),
                Cours.count({ where: { enseignantId: enseignant.id, ...coursSiteWhere } }),
                CoursParticipant.count({
                    distinct: true,
                    col: 'utilisateurId',
                    include: [{
                        association: CoursParticipant.associations.cours,
                        where: { enseignantId: enseignant.id, ...coursSiteWhere },
                        required: true,
                    }],
                }),
            ])
            : [[], [], [], 0, 0];

        const nextSeance = seances.find(s => {
            const debut = new Date(`${todayStr}T${s.heureDebut}`);
            return debut.getTime() > today.getTime();
        });

        const evaluationIds = listeNotes.map((liste: any) => Number(liste.id));
        const courseIds = listeNotes.map((liste: any) => Number(liste.coursId));
        const [participantsParCours, notesPubliees] = evaluationIds.length
            ? await Promise.all([
                CoursParticipant.findAll({
                    where: { coursId: { [Op.in]: courseIds } },
                    attributes: ['coursId', [fn('COUNT', col('id')), 'total']],
                    group: ['coursId'],
                    raw: true,
                }),
                NoteEvaluation.findAll({
                    where: {
                        listeNoteEvaluationId: { [Op.in]: evaluationIds },
                        note: { [Op.ne]: null },
                    },
                    attributes: ['listeNoteEvaluationId', [fn('COUNT', col('id')), 'total']],
                    group: ['listeNoteEvaluationId'],
                    raw: true,
                }),
            ])
            : [[], []];
        const participantsByCourse = new Map<number, number>(
            (participantsParCours as any[]).map(row => [Number(row.coursId), Number(row.total)])
        );
        const publishedNotesByEvaluation = new Map<number, number>(
            (notesPubliees as any[]).map(row => [Number(row.listeNoteEvaluationId), Number(row.total)])
        );
        let totalNotesSaisies = 0;
        let totalNotesASaisir = 0;
        const notesASaisir = listeNotes.flatMap((liste: any) => {
            const totalParticipants = participantsByCourse.get(Number(liste.coursId)) || 0;
            const saisies = publishedNotesByEvaluation.get(Number(liste.id)) || 0;
            const aSaisir = Math.max(totalParticipants - saisies, 0);
            totalNotesSaisies += saisies;
            totalNotesASaisir += aSaisir;
            return aSaisir > 0 ? [{
                id: liste.id,
                cours: liste.cours?.intitule || 'Cours',
                aSaisir,
            }] : [];
        });
        const agendaParJour = DAYS.slice(1).map((jour, index) => ({
            jour: jour.slice(0, 3),
            total: seancesSemaine.filter(seance => String(seance.jourSemaine) === String(index + 1)).length,
        }));

        return {
            success: true,
            role: 'enseignant',
            data: {
                agenda: seances.map(s => ({
                    id: s.id,
                    titre: s.titre || s.cours?.intitule || 'Séance',
                    heureDebut: s.heureDebut,
                    heureFin: s.heureFin,
                    salle: s.salleDeClasse?.libelle || s.salle || '',
                })),
                prochainCours: nextSeance ? {
                    id: nextSeance.id,
                    titre: nextSeance.titre || nextSeance.cours?.intitule || 'Cours',
                    heureDebut: nextSeance.heureDebut,
                    salle: nextSeance.salleDeClasse?.libelle || nextSeance.salle || '',
                } : null,
                notesASaisir,
                totalNotesSaisies,
                totalNotesASaisir,
                agendaParJour,
                totalCours,
                totalApprenants,
            }
        };
    }

    private static async getApprenantDashboard(utilisateurId: number) {
        const today = new Date();
        const todayName = DAYS[today.getDay()];

        const cursus = await CursusApprenant.findOne({
            where: { utilisateurId },
            include: [
                { association: 'demandeInscription', include: [{ association: 'cours' }] },
                { association: CursusApprenant.associations.niveauEtude },
                { association: CursusApprenant.associations.parcours }
            ],
            order: [['createdAt', 'DESC'], ['id', 'DESC']],
        });
        const dossierActif = await DossierEtudiant.findOne({ where: { utilisateurId, statut: 'actif' } });

        let agenda: any[] = [];
        let coursIds: number[] = [];
        let progression = null;
        if (cursus) {
            progression = await SemestreProgressionService.getProgression(Number(cursus.id));
            const coursData = (cursus as any).demandeInscription?.cours || [];
            coursIds = coursData.map((c: any) => c.id).filter(Boolean);
            if (coursIds.length > 0) {
                const seances = await Seance.findAll({
                    where: { coursId: { [Op.in]: coursIds }, jourSemaine: todayName },
                    include: [
                        { association: 'cours', attributes: ['id', 'intitule'] },
                        { association: 'salleDeClasse', attributes: ['id', 'libelle'] },
                    ],
                    order: [['heureDebut', 'ASC']],
                });
                agenda = seances.map(s => ({
                    id: s.id,
                    titre: s.titre || s.cours?.intitule || 'Séance',
                    heureDebut: s.heureDebut,
                    heureFin: s.heureFin,
                    salle: s.salleDeClasse?.libelle || s.salle || '',
                }));
            }
        }

        const notesRecentes = await DashboardController.getNotesRecentes(utilisateurId);

        const moyenne = notesRecentes.length > 0
            ? (notesRecentes.reduce((sum: number, n: any) => sum + (n.note || 0), 0) / notesRecentes.length).toFixed(1)
            : null;

        // Présences réellement renseignées (present / absence_justifiee) des cours participants de l'utilisateur.
        // On compte uniquement les états effectifs, jamais 'non_renseigne' ni les simples inscriptions aux cours.
        const totalPresences = await PresenceCoursParticipant.count({
            include: [{ association: 'coursParticipant', where: { utilisateurId } }],
            where: { etatDePresence: { [Op.in]: [EtatsDePresence.PRESENT, EtatsDePresence.ABSENCE_JUSTIFIEE] } }
        });

        const totalCours = coursIds.length;

        const echeances = await DashboardController.getEcheancesApprenant(utilisateurId);

        // ── Données graphiques dynamiques (Étudiant) ─────────────────────────
        // construit des séries prêtes à l'emploi pour les « chart-panel » du
        // dashboard apprenant (personnel // scope own). Aucun chiffre en dur.
        const charts = await DashboardController.getApprenantCharts(notesRecentes, totalPresences, progression);

        return { success: true, role: 'apprenant', data: { agenda, notesRecentes, moyenne, totalPresences, totalCours, progression, echeances, inscriptionComplete: Boolean(cursus && dossierActif), charts } };
    }

    /**
     * Séries dynamiques pour les graphiques du dashboard étudiant.
     * - notesRepartition : comptage des notes validées (>= 10) vs non validées.
     * - moyenneParCours   : moyenne obtenue par cours (pour barres).
     * - presenceRepartition: présents vs absents (depuis les compteurs).
     * - credits           : ECTS validés vs totaux par semestre (progression).
     */
    private static async getApprenantCharts(notesRecentes: any[], totalPresences: number, progression: any): Promise<any> {
        // Répartition des notes par seuil
        const validees = notesRecentes.filter((n: any) => (n.note || 0) >= 10).length;
        const nonValidees = notesRecentes.filter((n: any) => (n.note || 0) < 10).length;

        // Moyenne par cours (top 6)
        const parCours = new Map<string, { tot: number; n: number }>();
        for (const n of notesRecentes) {
            const lib = n.cours || 'Matière';
            const cur = parCours.get(lib) || { tot: 0, n: 0 };
            cur.tot += n.note || 0;
            cur.n += 1;
            parCours.set(lib, cur);
        }
        const moyenneParCours = Array.from(parCours.entries())
            .map(([cours, v]) => ({ cours, moyenne: Math.round((v.tot / v.n) * 10) / 10 }))
            .sort((a, b) => b.moyenne - a.moyenne)
            .slice(0, 6);

        // ECTS par semestre (depuis la progression pédagogique)
        const semestres = (progression?.semestres || []) as any[];
        const credits = semestres.map((s: any) => ({
            libelle: s.libelle,
            valides: s.ectsValides || 0,
            total: s.totalEcts || 0,
        }));

        return {
            notesRepartition: { validees, nonValidees },
            moyenneParCours,
            presenceRepartition: { presents: Number(totalPresences) || 0, absents: 0 },
            credits,
            totalNotes: notesRecentes.length,
        };
    }

    /**
     * Agrégation des échéances d'un apprenant pour le dashboard :
     * totalImpayees (impaye + en_retard), enRetard, et la prochaine échéance
     * (la plus proche à venir, sinon la plus récente échue).
     */
    private static async getEcheancesApprenant(utilisateurId: number): Promise<{
        totalImpayees: number;
        enRetard: number;
        prochaineEcheance: { libelle: string; montant: number; dateLimite: string } | null;
    }> {
        try {
            const dossier = await DossierEtudiant.findOne({
                where: { utilisateurId },
                include: [{ association: DossierEtudiant.associations.echeances }],
            });

            const echeances = (dossier?.echeances || []) as Echeance[];
            if (echeances.length === 0) {
                return { totalImpayees: 0, enRetard: 0, prochaineEcheance: null };
            }

            const impayees = echeances.filter(e => e.statut === 'impaye' || e.statut === 'en_retard');
            const enRetard = echeances.filter(e => e.statut === 'en_retard').length;

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const todayStr = toDateOnlyString(today);

            let prochaineEcheance: { libelle: string; montant: number; dateLimite: string } | null = null;
            if (impayees.length > 0) {
                const triees = impayees
                    .map(e => ({ echeance: e, dateStr: echeanceDateStr(e.dateLimite) }))
                    .sort((a, b) => (a.dateStr < b.dateStr ? -1 : a.dateStr > b.dateStr ? 1 : 0));

                const cible = triees.find(t => t.dateStr >= todayStr) || triees[triees.length - 1];
                prochaineEcheance = {
                    libelle: buildLibelleEcheance(cible.echeance),
                    montant: cible.echeance.montant,
                    dateLimite: cible.dateStr,
                };
            }

            return { totalImpayees: impayees.length, enRetard, prochaineEcheance };
        } catch (error) {
            console.error('[DashboardController] Erreur récupération échéances apprenant:', error);
            return { totalImpayees: 0, enRetard: 0, prochaineEcheance: null };
        }
    }

    private static async getNotesRecentes(utilisateurId: number): Promise<any[]> {
        try {
            const cursusList = await CursusApprenant.findAll({ where: { utilisateurId } });
            const cursusIds = cursusList.map(c => c.id).filter(Boolean);
            if (cursusIds.length === 0) return [];

            const participants = await CoursParticipant.findAll({
                where: { cursusApprenantId: { [Op.in]: cursusIds } },
                attributes: ['id'],
            });
            const participantIds = participants.map(p => p.id);
            if (participantIds.length === 0) return [];

            const notes = await NoteEvaluation.findAll({
                where: { coursParticipantId: { [Op.in]: participantIds }, statut: 'publie' },
                include: [
                    { association: 'listeNoteEvaluation', include: [
                        { association: 'cours', attributes: ['id', 'intitule'] },
                        { association: 'typeNoteEvaluation', attributes: ['id', 'libelle'] },
                    ]},
                ],
                order: [['createdAt', 'DESC']],
                limit: 5,
            });
            return notes.map(n => ({
                note: n.note,
                cours: (n as any).listeNoteEvaluation?.cours?.intitule || '',
                type: (n as any).listeNoteEvaluation?.typeNoteEvaluation?.libelle || '',
                date: n.createdAt,
            }));
        } catch (error) {
            // Le dashboard ne doit pas planter pour un widget, mais une panne DB
            // affichée comme « aucune note » est un faux succès : elle doit être tracée.
            console.error('[DashboardController] Erreur récupération notes récentes:', error);
            return [];
        }
    }

    private static async getInstitutionDashboard() {
        const [totalApprenants, totalEnseignants, totalClasses, totalCours, sessions, enAttente] = await Promise.all([
            Apprenant.count(),
            Enseignant.count(),
            Classe.count(),
            Cours.count(),
            Session.findAll({ attributes: ['id', 'dateDebut', 'dateFin', 'description'] }),
            PreInscription.findAll({ where: { statut: 'en_attente' }, attributes: ['id'] }),
        ]);

        return {
            success: true,
            role: 'institution',
            data: {
                totalApprenants,
                totalEnseignants,
                totalClasses,
                totalCours,
                totalSessions: sessions.length,
                sessionsOuvertes: sessions.filter((s: any) => { const now = new Date(); return new Date(s.dateDebut) <= now && new Date(s.dateFin) >= now; }).length,
                demandesEnAttente: enAttente.length,
            }
        };
    }

    private static async getCaissierDashboard() {
        const [totalPaiements, totalBordereaux, echeancesImpayees, paiementsRecents] = await Promise.all([
            PaiementInscription.count(),
            Bordereau.count(),
            Echeance.count({ where: { statut: 'impaye' } }),
            PaiementInscription.findAll({
                order: [['createdAt', 'DESC']],
                limit: 10,
                attributes: ['id', 'montant', 'type', 'datePaiement', 'numero'],
            }),
        ]);

        return {
            success: true,
            role: 'caissier',
            data: {
                totalPaiements,
                totalBordereaux,
                echeancesImpayees,
                paiementsRecents: paiementsRecents.map(p => ({
                    id: p.id,
                    montant: p.montant,
                    mode: p.type,
                    numero: p.numero,
                    date: p.datePaiement,
                })),
            }
        };
    }

    private static async getComptableDashboard() {
        const [totalBordereaux, valides, rejetes] = await Promise.all([
            Bordereau.count(),
            Bordereau.count({ where: { statut: 'valide' } }),
            Bordereau.count({ where: { statut: 'rejete' } }),
        ]);

        return {
            success: true,
            role: 'comptable',
            data: {
                totalBordereaux,
                valides,
                rejetes,
            }
        };
    }

    /**
     * Dashboard ESA-COMPTA : suivi financier des bordereaux (validation, montants,
     * doublons de numéros de bordereau). Spécifique au pôle ESA-COMPTA (finance).
     */
    private static async getEsacomptaDashboard() {
        const [totalBordereaux, enAttente, valides, rejetes, lus, montantTotal, doublonsNumeros, parBanque, parMois, moyPaiement, echeances] = await Promise.all([
            Bordereau.count(),
            Bordereau.count({ where: { statut: 'en_attente' } }),
            Bordereau.count({ where: { statut: 'valide' } }),
            Bordereau.count({ where: { statut: 'rejete' } }),
            Bordereau.count({ where: { statut: 'en_saisie_comptable' } }),
            Bordereau.sum('montant'),
            DashboardController.getDoublonsNumerosBordereau(),
            DashboardController.getBordereauxParBanque(),
            DashboardController.getBordereauxParMois(),
            DashboardController.getMontantsParMoyenPaiement(),
            Echeance.count({ where: { statut: 'impaye' } }),
        ]);

        const montantValide = (await Bordereau.sum('montant', { where: { statut: 'valide' } })) || 0;
        const montantAttente = (await Bordereau.sum('montant', { where: { statut: 'en_attente' } })) || 0;
        const montantRejete = (await Bordereau.sum('montant', { where: { statut: 'rejete' } })) || 0;

        const aTraiter = (await Bordereau.count({
            where: { statut: { [Op.in]: ['en_attente', 'en_saisie_comptable'] } },
        }));

        return {
            success: true,
            role: 'esa-compta',
            data: {
                totalBordereaux,
                bordereauxATraiter: aTraiter,
                bordereauxLus: lus,
                bordereauxEnAttente: enAttente,
                bordereauxValides: valides,
                bordereauxRejetes: rejetes,
                montantTotal: montantTotal || 0,
                montantValide,
                montantEnAttente: montantAttente,
                montantRejete,
                doublonsNumerosBordereau: doublonsNumeros,
                echeancesImpayees: echeances,
                tauxTraitement: totalBordereaux > 0 ? Math.round(((valides + enAttente + rejetes + lus) / totalBordereaux) * 100) : 0,
                charts: {
                    montantsParStatut: {
                        valide: montantValide,
                        attente: montantAttente,
                        rejete: montantRejete,
                    },
                    parBanque,
                    parMois,
                    repartitionModes: moyPaiement,
                },
            }
        };
    }

    /** Compte les numéros de bordereau dupliqués (>= 2 bordereaux avec le même numéro). */
    private static async getDoublonsNumerosBordereau(): Promise<number> {
        try {
            const bordereaux = await Bordereau.findAll({
                attributes: ['numeroBordereau'],
                raw: true,
            });
            const countMap = new Map<string, number>();
            for (const bordereau of bordereaux as any[]) {
                const numero = bordereau.numeroBordereau;
                if (!numero) continue;
                countMap.set(numero, (countMap.get(numero) || 0) + 1);
            }
            return Array.from(countMap.values()).filter((c) => c > 1).length;
        } catch (error) {
            console.error('[getDoublonsNumerosBordereau]', error);
            return 0;
        }
    }

    /** Montant + nombre de bordereaux par « banque » (moyen de paiement bancaire). */
    private static async getBordereauxParBanque(): Promise<any[]> {
        const rows = await Bordereau.findAll({
            where: { moyenPaiement: { [Op.in]: ['virement', 'cheque', 'mobile_money', 'especes'] } },
            attributes: ['moyenPaiement', 'montant'],
            raw: true,
        });
        const map = new Map<string, { montant: number; nb: number }>();
        for (const r of rows as any[]) {
            const k = r.moyenPaiement || 'Autre';
            const cur = map.get(k) || { montant: 0, nb: 0 };
            cur.montant += Number(r.montant) || 0;
            cur.nb += 1;
            map.set(k, cur);
        }
        return Array.from(map.entries()).map(([mode, v]) => ({ banque: mode, montant: v.montant, nb: v.nb }));
    }

    /** Évolution mensuelle (montant) des bordereaux sur l'année courante. */
    private static async getBordereauxParMois(): Promise<number[]> {
        const annee = new Date().getFullYear();
        const debut = new Date(annee, 0, 1);
        const fin = new Date(annee, 11, 31, 23, 59, 59);
        const rows = await Bordereau.findAll({
            where: { dateSoumission: { [Op.between]: [debut, fin] } },
            attributes: ['dateSoumission', 'montant'],
            raw: true,
        });
        const parMois: number[] = Array(12).fill(0);
        for (const r of rows as any[]) {
            const d = new Date(r.dateSoumission);
            const m = d.getMonth();
            if (m >= 0 && m <= 11) parMois[m] += Number(r.montant) || 0;
        }
        return parMois;
    }

    /** Montants cumulés par moyen de paiement. */
    private static async getMontantsParMoyenPaiement(): Promise<any[]> {
        const rows = await Bordereau.findAll({
            where: { moyenPaiement: { [Op.ne]: null } },
            attributes: ['moyenPaiement', 'montant'],
            raw: true,
        });
        const map = new Map<string, number>();
        for (const r of rows as any[]) {
            const k = r.moyenPaiement || 'Autre';
            map.set(k, (map.get(k) || 0) + (Number(r.montant) || 0));
        }
        return Array.from(map.entries()).map(([mode, montant]) => ({ mode, montant }));
    }

    /**
     * Tableau de bord du COMITÉ D'ORIENTATION.
     *
     * ⚠️ Trois corrections successives, à lire ensemble :
     *
     * 1. Les compteurs doivent porter sur `DemandeInscription.statutPipeline`
     *    et non `PreInscription.statut` (table historique). Mélanger les deux
     *    rendait le total incohérent avec la somme des autres indicateurs.
     *
     * 2. La file « à traiter » du comité est strictement `transmis_comite`
     *    (cf. STATUTS_COMITE dans ComiteValidationController). Un dossier
     *    seulement audité (`authentifie`) n'a pas encore été saisi par le
     *    Service Recouvrement : il ne doit pas être proposé au comité.
     *
     * 3. Une décision d'instruction peut être portée par un VOTE
     *    (ComiteVote) avant que le statut ne bascule. Les rejets et les
     *    corrections demandées sont donc comptés sur l'union du statut ET des
     *    votes, comme le fait `estRejete` dans ComiteValidationController.
     *
     * Seuls les dossiers engagés dans le pipeline sont comptés : les lignes
     * legacies (statutPipeline IS NULL) n'appartiennent pas au périmètre du
     * comité et gonflaient artificiellement le total.
     */
    private static async getOrientationDashboard() {
        const parStatut = (statut: any) =>
            DemandeInscription.count({ where: { statutPipeline: statut } });

        /**
         * Nombre de dossiers du pipeline ayant reçu au moins un vote de cette
         * décision. On raisonne sur les DEMANDES et non sur les votes (un
         * dossier peut cumuler plusieurs votes), et on ne garde que les
         * dossiers engagés dans le pipeline, afin de rester comparable aux
         * compteurs par statut.
         */
        const dossiersAvecVote = async (decision: 'valide' | 'correction_demandee' | 'rejete') => {
            const ids = await ComiteVote.findAll({
                where: { decision },
                attributes: ['demandeInscriptionId'],
                group: ['demandeInscriptionId'],
            });
            const liste = [...new Set(ids.map(v => Number((v as any).demandeInscriptionId)))];
            if (!liste.length) return 0;
            return DemandeInscription.count({
                where: { id: { [Op.in]: liste }, statutPipeline: { [Op.ne]: null } },
            });
        };

        const [totalDossiers, enAttente, validesStatut, valides, rejetesStatut, rejetees, correctionsStatut, correctionsDemandees, dossiersRecents, premiereInscription, reinscription] = await Promise.all([
            DemandeInscription.count({ where: { statutPipeline: { [Op.ne]: null } } }),
            DemandeInscription.count({ where: { statutPipeline: 'transmis_comite' } }),
            parStatut('valide'),
            dossiersAvecVote('valide'),
            parStatut('rejete'),
            dossiersAvecVote('rejete'),
            parStatut('correction_demandee'),
            dossiersAvecVote('correction_demandee'),
            DemandeInscription.findAll({
                where: { statutPipeline: { [Op.ne]: null } },
                order: [['dateDemande', 'DESC']],
                limit: 10,
                attributes: ['id', 'dateDemande', 'matricule', 'statutPipeline', 'typeDemande'],
            }),
            // Répartition 1ʳᵉ inscription / réinscription (alimentée le graphique
            // du bloc comité). NULL = legacy, compté comme 1ʳᵉ inscription.
            DemandeInscription.count({
                where: { statutPipeline: { [Op.ne]: null }, typeDemande: { [Op.ne]: 'reinscription' } },
            }),
            DemandeInscription.count({
                where: { statutPipeline: { [Op.ne]: null }, typeDemande: 'reinscription' },
            }),
        ]);

        // Le statut fait foi, le vote peut l'anticiper : on prend le max des deux
        // sources (un dossier rejeté reste compté une seule fois).
        const maxi = (a: number, b: number) => Math.max(a, b);

        return {
            success: true,
            role: 'orientation',
            data: {
                // `totalDemandes` conservé : le nom est consommé tel quel par le
                // dashboard Angular (`dashboardData.totalDemandes`).
                totalDemandes: totalDossiers,
                enAttente,
                validees: maxi(validesStatut, valides),
                rejetees: maxi(rejetesStatut, rejetees),
                correctionsDemandees: maxi(correctionsStatut, correctionsDemandees),
                parType: {
                    premiereInscription,
                    reinscription,
                },
                demandesRecentes: dossiersRecents.map(d => ({
                    id: d.id,
                    date: d.dateDemande,
                    matricule: d.matricule,
                    statutPipeline: d.statutPipeline,
                    typeDemande: d.typeDemande,
                })),
            }
        };
    }

    private static async getRHDashboard() {
        const todayName = DAYS[new Date().getDay()];

        const [plannings, totalEmployes] = await Promise.all([
            RhPlanningPersonnel.findAll({
                where: { jourSemaine: todayName },
                include: [{ association: 'employe', attributes: ['id', 'nom', 'prenoms'] }],
                order: [['heureDebut', 'ASC']],
                limit: 10,
            }),
            Utilisateur.count(),
        ]);

        return {
            success: true,
            role: 'rh',
            data: {
                totalEmployes,
                planning: plannings.map(p => ({
                    id: p.id,
                    tache: p.tache,
                    heureDebut: p.heureDebut,
                    heureFin: p.heureFin,
                })),
            }
        };
    }

    private static async getDefaultDashboard(utilisateurId: number, etablissementId?: number | null) {
        const today = new Date();
        const todayName = String(today.getUTCDay() || 7);
        const todayStr = today.toISOString().slice(0, 10);
        const siteId = Number.isSafeInteger(Number(etablissementId)) && Number(etablissementId) > 0
            ? Number(etablissementId)
            : undefined;

        const seances = await Seance.findAll({
            where: {
                jourSemaine: todayName,
                dateDebut: { [Op.lte]: todayStr },
                dateFin: { [Op.gte]: todayStr },
                ...(siteId === undefined ? {} : { etablissementId: siteId }),
            },
            include: [
                { association: 'cours', attributes: ['id', 'intitule'] },
                { association: 'salleDeClasse', attributes: ['id', 'libelle'] },
            ],
            order: [['heureDebut', 'ASC']],
            limit: 5,
        });

        const notifications = await Notification.findAll({
            where: { utilisateurId },
            order: [['date', 'DESC']],
            limit: 5,
        });

        return {
            success: true,
            role: 'default',
            data: {
                agenda: seances.map(s => ({
                    id: s.id,
                    titre: s.titre || s.cours?.intitule || 'Séance',
                    heureDebut: s.heureDebut,
                    heureFin: s.heureFin,
                    salle: s.salleDeClasse?.libelle || s.salle || '',
                })),
                notifications: notifications.map(n => ({
                    id: n.id,
                    message: n.message,
                    type: n.type,
                    lu: n.lu,
                    date: n.date,
                })),
            }
        };
    }
}

export default DashboardController;
