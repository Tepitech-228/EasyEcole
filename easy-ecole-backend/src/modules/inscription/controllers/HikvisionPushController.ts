import { createHash } from "crypto";
import { Request, Response } from "express";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Apprenant } from "../../auth/models/Apprenant";
import { PersonnelAdministratif } from "../../auth/models/PersonnelAdministratif";
import { Enseignant } from "../../auth/models/Enseignant";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { DemandeInscription } from "../models/DemandeInscription";
import { PointageTerminal } from "../models/PointageTerminal";
import { PointageTerminalEvent } from "../models/PointageTerminalEvent";
import { Op } from "sequelize";
import PointageTerminalController from "./PointageTerminalController";
import PointageRealtimeService from "../services/PointageRealtimeService";
import PointageTerminalTokenService from "../services/PointageTerminalTokenService";
import { normalizeHikvisionEmployeeNo } from "../services/HikvisionIsapiService";
import {
  isHikvisionHeartbeat,
  parseHikvisionPushEventDetailed
} from "../services/HikvisionPushEventParser";
import { logHikvisionDiagnostic } from "../services/HikvisionDiagnosticLogger";
import LegacyStudentPhotoService from "../services/LegacyStudentPhotoService";

function normalizedIp(ip: string): string {
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

export async function resolveUtilisateur(employeeNo: string, etablissementId: number): Promise<Utilisateur | null> {
  const [dossiers, demandes, siteUsers] = await Promise.all([
    DossierEtudiant.findAll({
      where: { matricule: employeeNo, etablissementId },
      attributes: ["utilisateurId"]
    }),
    DemandeInscription.findAll({
      where: { matriculeEtudiant: employeeNo, etablissementId },
      attributes: ["utilisateurId"]
    }),
    SiteUtilisateur.findAll({ where: { etablissementId }, attributes: ["utilisateurId"] })
  ]);

  const siteUserIds = siteUsers.map(item => Number(item.utilisateurId));
  const [personnels, enseignants] = await Promise.all([
    PersonnelAdministratif.findAll({
      where: {
        matricule: employeeNo,
        [Op.or]: [
          { utilisateurId: { [Op.in]: siteUserIds } },
          { etablissementId }
        ]
      },
      attributes: ["utilisateurId"]
    }),
    Enseignant.findAll({
      where: { matricule: employeeNo, utilisateurId: { [Op.in]: siteUserIds } },
      attributes: ["utilisateurId"]
    })
  ]);
  const profileIds = new Set<number>([
    ...dossiers.map(item => Number(item.utilisateurId)),
    ...demandes.map(item => Number(item.utilisateurId)),
    ...personnels.map(item => Number(item.utilisateurId)),
    ...enseignants.map(item => Number(item.utilisateurId))
  ].filter(id => Number.isSafeInteger(id) && id > 0));

  if (profileIds.size > 1) return null;
  if (profileIds.size === 1) return Utilisateur.findByPk(Array.from(profileIds)[0]);

  const identifiants = await Utilisateur.findAll({
    where: { identifiant: employeeNo },
    attributes: ["id"]
  });
  const matchingIds = new Set<number>(
    identifiants.map(item => Number(item.id)).filter(id => Number.isSafeInteger(id) && id > 0)
  );
  if (matchingIds.size === 1) return Utilisateur.findByPk(Array.from(matchingIds)[0]);
  if (matchingIds.size > 1) return null;

  // Les terminaux recovent un employeeNo alphanumerique (sans - ni _).
  // On retrouve le profil en comparant les matricules normalises du site.
  const normalized = normalizeHikvisionEmployeeNo(employeeNo);
  if (normalized) {
    const [siteDossiers, siteDemandes, sitePersonnels, siteEnseignants, siteAdministrateurs] = await Promise.all([
      DossierEtudiant.findAll({
        where: { etablissementId },
        attributes: ["matricule", "utilisateurId"]
      }),
      DemandeInscription.findAll({
        where: { etablissementId },
        attributes: ["matriculeEtudiant", "utilisateurId"]
      }),
      PersonnelAdministratif.findAll({
        where: {
          [Op.or]: [
            { utilisateurId: { [Op.in]: siteUserIds } },
            { etablissementId }
          ]
        },
        attributes: ["matricule", "utilisateurId"]
      }),
      Enseignant.findAll({
        where: { utilisateurId: { [Op.in]: siteUserIds } },
        attributes: ["matricule", "utilisateurId"]
      }),
      Utilisateur.findAll({
        where: { id: { [Op.in]: siteUserIds }, role: RolesUtilisateur.ADMIN },
        attributes: ["identifiant", "id"]
      })
    ]);
    const normalizedIds = new Set<number>();
    for (const profil of [...siteDossiers, ...sitePersonnels, ...siteEnseignants]) {
      if (profil.matricule && normalizeHikvisionEmployeeNo(String(profil.matricule)) === normalized) {
        normalizedIds.add(Number(profil.utilisateurId));
      }
    }
    for (const demande of siteDemandes) {
      if (demande.matriculeEtudiant && normalizeHikvisionEmployeeNo(String(demande.matriculeEtudiant)) === normalized) {
        normalizedIds.add(Number(demande.utilisateurId));
      }
    }
    for (const administrateur of siteAdministrateurs) {
      if (administrateur.identifiant && normalizeHikvisionEmployeeNo(String(administrateur.identifiant)) === normalized) {
        normalizedIds.add(Number(administrateur.id));
      }
    }
    if (normalizedIds.size === 1) return Utilisateur.findByPk(Array.from(normalizedIds)[0]);
    if (normalizedIds.size > 1) return null;
  }

  if (/^\d+$/.test(employeeNo)) return Utilisateur.findByPk(Number(employeeNo));
  return null;
}

export async function resolveMatriculeAffichage(
  utilisateur: Utilisateur,
  etablissementId: number,
  terminalPin: string
): Promise<string> {
  if (utilisateur.role !== RolesUtilisateur.APPRENANT) return terminalPin;

  const dossier = await DossierEtudiant.findOne({
    where: { utilisateurId: utilisateur.id, etablissementId },
    attributes: ["matricule"],
    order: [["updatedAt", "DESC"]]
  });
  if (dossier?.matricule) return String(dossier.matricule);

  const demande = await DemandeInscription.findOne({
    where: {
      utilisateurId: utilisateur.id,
      etablissementId,
      matriculeEtudiant: { [Op.ne]: null }
    },
    attributes: ["matriculeEtudiant"],
    order: [["updatedAt", "DESC"]]
  });
  if (demande?.matriculeEtudiant) return String(demande.matriculeEtudiant);

  const apprenant = await Apprenant.findOne({
    where: { utilisateurId: utilisateur.id },
    attributes: ["matriculeEtudiant"]
  });
  return apprenant?.matriculeEtudiant
    ? String(apprenant.matriculeEtudiant)
    : "";
}

async function getUtilisateurPhoto(
  utilisateur: Utilisateur,
  etablissementId: number
): Promise<{ photo: string; photoType: "apprenant" | "enseignant" | "profile" | "legacy-apprenant" } | null> {
  try {
    if (utilisateur.role === RolesUtilisateur.APPRENANT) {
      const [dossier, apprenant] = await Promise.all([
        DossierEtudiant.findOne({
          where: { utilisateurId: utilisateur.id, etablissementId },
          attributes: ["photo"]
        }),
        Apprenant.findOne({
          where: { utilisateurId: utilisateur.id },
          attributes: ["photo"]
        })
      ]);
      const photo = dossier?.photo || apprenant?.photo;
      const legacyPhoto = await LegacyStudentPhotoService.resolvePhotoReference(photo);
      if (legacyPhoto) return { photo: legacyPhoto, photoType: "legacy-apprenant" };
      return photo
        ? { photo, photoType: "apprenant" }
        : await LegacyStudentPhotoService.findByStudentName(utilisateur.nom, utilisateur.prenoms)
          .then(legacyPhoto => legacyPhoto
            ? { photo: legacyPhoto, photoType: "legacy-apprenant" }
            : utilisateur.photoDeProfil
              ? { photo: utilisateur.photoDeProfil, photoType: "profile" }
              : null)
    }

    if (utilisateur.role === RolesUtilisateur.ENSEIGNANT) {
      const enseignant = await Enseignant.findOne({
        where: { utilisateurId: utilisateur.id },
        attributes: ["photo"]
      });
      return enseignant?.photo
        ? { photo: enseignant.photo, photoType: "enseignant" }
        : utilisateur.photoDeProfil
          ? { photo: utilisateur.photoDeProfil, photoType: "profile" }
          : null;
    }

    return utilisateur.photoDeProfil
      ? { photo: utilisateur.photoDeProfil, photoType: "profile" }
      : null;
  } catch (error) {
    logHikvisionDiagnostic("error", {
      phase: "photo_pointage_indisponible",
      utilisateurId: Number(utilisateur.id),
      message: error instanceof Error ? error.message : "Erreur inconnue"
    });
    return null;
  }
}

async function traiterEvenement(terminal: PointageTerminal, eventId: number): Promise<void> {
  try {
    const pendingEvent = await PointageTerminalEvent.findOne({
      where: { id: eventId, terminalId: terminal.id, statut: "en_attente" }
    });
    if (!pendingEvent) return;
    await terminal.update({ lastSeenAt: new Date() });
    const utilisateur = await resolveUtilisateur(pendingEvent.pin, Number(terminal.etablissementId));
    const log = {
      pin: pendingEvent.pin,
      date: pendingEvent.date,
      time: pendingEvent.heure,
      statusCode: pendingEvent.statusCode,
      verifyType: pendingEvent.verifyType,
      utilisateurId: utilisateur ? Number(utilisateur.id) : undefined,
      eventId: Number(pendingEvent.id)
    };
    const recorded = await PointageTerminalController.processAttendanceEvent(terminal, log);
    if (!utilisateur) {
      logHikvisionDiagnostic("warn", {
        phase: "evenement_terminal_traite",
        sens: "terminal_vers_serveur",
        transport: "alertStream_ou_callback",
        terminalId: Number(terminal.id),
        eventId: Number(pendingEvent.id),
        resultat: "utilisateur_non_resolu",
        statutPointage: "refuse_ou_non_identifie",
        codesEvenement: { major: pendingEvent.statusCode, minor: pendingEvent.verifyType }
      });
      return;
    }
    const photo = await getUtilisateurPhoto(utilisateur, Number(terminal.etablissementId));
    const matriculeAffichage = recorded.matricule || await resolveMatriculeAffichage(
      utilisateur,
      Number(terminal.etablissementId),
      pendingEvent.pin
    );

    if (!recorded.recorded) {
      // Refus (paiement non à jour, compte non autorisé, déjà traité…) : on
      // notifie tout de même l’application pour qu’elle annonce le refus.
      if (recorded.mode === "refuse") {
        const motifRefus = recorded.motifRefus || null;
        const motifNormalise = motifRefus?.replace(/[’‘]/g, "'").toLowerCase() || "";
        const nomComplet = [utilisateur.prenoms, utilisateur.nom]
          .filter((partie): partie is string => Boolean(partie?.trim()))
          .join(" ")
          .trim();
        const messageRefus = utilisateur.role === RolesUtilisateur.APPRENANT &&
          motifNormalise.includes("aucun dossier d'inscription actif") &&
          nomComplet
          ? `Votre dossier est en cours de traitement, ${nomComplet}.`
          : motifRefus;
        const broadcast = PointageRealtimeService.emitTerminalAttendance({
          utilisateurId: Number(utilisateur.id),
          nom: utilisateur.nom,
          prenoms: utilisateur.prenoms,
          role: utilisateur.role,
          employeeNoString: matriculeAffichage,
          matricule: matriculeAffichage,
          date: pendingEvent.date,
          time: pendingEvent.heure,
          mode: "refuse",
          etablissementId: Number(terminal.etablissementId),
          motifRefus: messageRefus,
          enseignantNonProgramme: recorded.enseignantNonProgramme,
          situationFinanciere: recorded.situationFinanciere,
          ...photo
        });
        logHikvisionDiagnostic("warn", {
          phase: "evenement_terminal_traite",
          sens: "terminal_vers_serveur",
          transport: "alertStream_ou_callback",
          terminalId: Number(terminal.id),
          eventId: Number(pendingEvent.id),
          resultat: "pointage_refuse",
          motif: recorded.motifRefus || null,
          socketIoDisponible: broadcast.socketIoAvailable,
          destinatairesEcran: {
            site: broadcast.siteRecipients,
            administrateurs: broadcast.adminRecipients
          },
          codesEvenement: { major: pendingEvent.statusCode, minor: pendingEvent.verifyType }
        });
      }
      if (recorded.mode !== "refuse") {
        logHikvisionDiagnostic("info", {
          phase: "evenement_terminal_traite",
          sens: "terminal_vers_serveur",
          transport: "alertStream_ou_callback",
          terminalId: Number(terminal.id),
          eventId: Number(pendingEvent.id),
          resultat: "non_enregistre",
          codesEvenement: { major: pendingEvent.statusCode, minor: pendingEvent.verifyType }
        });
      }
      return;
    }

    const broadcast = PointageRealtimeService.emitTerminalAttendance({
      utilisateurId: Number(utilisateur.id),
      nom: utilisateur.nom,
      prenoms: utilisateur.prenoms,
      role: utilisateur.role,
      employeeNoString: matriculeAffichage,
      matricule: matriculeAffichage,
      date: pendingEvent.date,
      time: pendingEvent.heure,
      mode: recorded.mode,
      etablissementId: Number(terminal.etablissementId),
      avertissementPaiement: recorded.avertissementPaiement,
      avertissementRetard: recorded.avertissementRetard,
      situationFinanciere: recorded.situationFinanciere,
      messagePointage: recorded.messagePointage,
      diffusionId: recorded.diffusionId,
      erreurDiffusion: recorded.erreurDiffusion,
      heureArrivee: recorded.heureArrivee,
      heureDepart: recorded.heureDepart,
      seancePointage: recorded.seancePointage,
      ...photo
    });
    logHikvisionDiagnostic("info", {
      phase: "evenement_terminal_traite",
      sens: "terminal_vers_serveur",
      transport: "alertStream_ou_callback",
      terminalId: Number(terminal.id),
      eventId: Number(pendingEvent.id),
      resultat: "pointage_enregistre_et_evenement_diffuse",
      mode: recorded.mode,
      siteId: Number(terminal.etablissementId),
      socketIoDisponible: broadcast.socketIoAvailable,
      destinatairesEcran: {
        site: broadcast.siteRecipients,
        administrateurs: broadcast.adminRecipients
      },
      codesEvenement: { major: pendingEvent.statusCode, minor: pendingEvent.verifyType },
      configuration: !broadcast.socketIoAvailable
        ? "flux_terminal_serveur_ok_socket_io_indisponible"
        : broadcast.siteRecipients + broadcast.adminRecipients === 0
          ? "flux_terminal_serveur_ok_aucun_ecran_connecte"
          : "flux_bien_configure"
    });
  } catch (error) {
    logHikvisionDiagnostic("error", {
      phase: "evenement_terminal_traitement_echec",
      sens: "terminal_vers_serveur",
      transport: "alertStream_ou_callback",
      terminalId: Number(terminal.id),
      eventId,
      message: error instanceof Error ? error.message : "Erreur inconnue"
    });
  }
}

export default class HikvisionPushController {
  static async receiveFromStream(
    terminal: PointageTerminal,
    body: unknown
  ): Promise<{ type: "heartbeat" | "event" | "ignored"; eventId?: number; created?: boolean }> {
    if (isHikvisionHeartbeat(body)) {
      await terminal.update({ lastSeenAt: new Date() });
      return { type: "heartbeat" };
    }

    const parsed = parseHikvisionPushEventDetailed(body);
    if (!parsed.event) {
      logHikvisionDiagnostic(parsed.failure === "employee_number_missing" ? "info" : "warn", {
        phase: "message_stream_recu",
        sens: "terminal_vers_serveur",
        transport: "ISAPI_alertStream",
        terminalId: Number(terminal.id),
        resultat: parsed.failure === "employee_number_missing"
          ? "evenement_systeme_ignore_sans_pointage"
          : "message_ignore_format_invalide",
        diagnostic: {
          format: parsed.format,
          motif: parsed.failure,
          structure: parsed.shape
        }
      });
      return { type: "ignored" };
    }
    const event = parsed.event;

    const fingerprint = createHash("sha256")
      .update([terminal.serialNumber, event.employeeNoString, event.date, event.time, event.major, event.minor].join("|"))
      .digest("hex");
    const [received, created] = await PointageTerminalEvent.findOrCreate({
      where: { fingerprint },
      defaults: {
        terminalId: Number(terminal.id),
        utilisateurId: null,
        etablissementId: Number(terminal.etablissementId),
        pointageId: null,
        pin: event.employeeNoString,
        date: event.date,
        heure: event.time,
        statusCode: event.major,
        verifyType: event.minor,
        statut: "en_attente",
        motifRefus: null,
        fingerprint
      }
    });
    await terminal.update({ lastSeenAt: new Date() });
    logHikvisionDiagnostic("info", {
      phase: "evenement_stream_recu",
      sens: "terminal_vers_serveur",
      transport: "ISAPI_alertStream",
      terminalId: Number(terminal.id),
      siteId: Number(terminal.etablissementId),
      evenement: {
        date: event.date,
        heure: event.time,
        major: event.major,
        minor: event.minor
      },
      reponseServeur: {
        statut: "evenement_accepte",
        eventId: Number(received.id),
        nouveau: created
      },
      configuration: "flux_retour_evenement_confirme_traitement_en_attente"
    });
    if (received.statut === "en_attente") {
      void traiterEvenement(terminal, Number(received.id));
    }
    return { type: "event", eventId: Number(received.id), created };
  }

  static async resumePendingEvents(): Promise<void> {
    let lastEventId = 0;
    while (true) {
      const pendingEvents = await PointageTerminalEvent.findAll({
        where: { statut: "en_attente", id: { [Op.gt]: lastEventId } },
        order: [["id", "ASC"]],
        limit: 100
      });
      if (pendingEvents.length === 0) return;
      for (const event of pendingEvents) {
        lastEventId = Number(event.id);
        const terminal = await PointageTerminal.findOne({
          where: { id: event.terminalId, protocol: "hikvision_isapi", actif: true }
        });
        if (!terminal) {
          logHikvisionDiagnostic("warn", {
            phase: "evenement_en_attente_sans_terminal_actif",
            eventId: Number(event.id),
            terminalId: Number(event.terminalId),
            resultat: "traitement_impossible"
          });
          continue;
        }
        await traiterEvenement(terminal, Number(event.id));
      }
    }
  }

  static async receive(req: Request, res: Response): Promise<Response> {
    const sourceIp = normalizedIp(req.socket.remoteAddress || "");
    const logExchange = (
      statusHttp: number,
      resultat: string,
      extra: Record<string, unknown> = {}
    ): void => {
      logHikvisionDiagnostic(statusHttp >= 500 ? "error" : statusHttp >= 400 ? "warn" : "info", {
        phase: "callback_requete_reponse",
        sens: "terminal_vers_serveur_puis_reponse_serveur_vers_terminal",
        transport: "HTTP_callback",
        requete: {
          methode: req.method,
          chemin: "/api/hikvision/event",
          jetonDansChemin: req.params.deviceToken !== undefined,
          adresseSource: sourceIp || null
        },
        reponseServeur: { statutHttp: statusHttp, resultat },
        ...extra
      });
    };

    // Le heartbeat emprunte le meme canal que les evenements : il faut
    // l'acquitter avant le parsing, sinon le terminal desactive le push.
    if (isHikvisionHeartbeat(req.body)) {
      return res.status(200).type("text/plain").send("OK");
    }

    const parsed = parseHikvisionPushEventDetailed(req.body);
    const event = parsed.event;
    if (!event) {
      // Le terminal envoie aussi des evenements système (ouverture/fermeture
      // de porte, minor 21/22) sans employeeNoString. Les refuser le bloque :
      // il rejoue la même file en boucle et les vrais pointages n'arrivent plus.
      const body = req.body as Record<string, unknown> | undefined;
      const rawEvent = body && typeof body === "object" && typeof body.AccessControllerEvent === "string"
        ? body.AccessControllerEvent
        : "";
      if (!/"employeeNoString"\s*:\s*"[^"]+"/.test(rawEvent)) {
        logExchange(200, "evenement_systeme_acquitte_sans_pointage", {
          diagnostic: {
            format: parsed.format,
            motif: parsed.failure,
            structure: parsed.shape
          }
        });
        return res.status(200).type("text/plain").send("OK");
      }
      logExchange(400, "format_evenement_invalide", {
        diagnostic: {
          format: parsed.format,
          motif: parsed.failure,
          structure: parsed.shape
        }
      });
      return res.status(400).type("text/plain").send("INVALID EVENT");
    }

    try {
      // Jeton du terminal (recommandé dès que le push transite par un tunnel) :
      // il identifie le terminal même si toutes les requêtes viennent de Cloudflare.
      // Sans jeton, on retombe sur l'ancienne authentification par IP source.
      const token = PointageTerminalTokenService.extract(req);
      let terminals: PointageTerminal[];
      if (token) {
        const hashedToken = PointageTerminalTokenService.hash(token);
        terminals = await PointageTerminal.findAll({
          where: { protocol: "hikvision_isapi", deviceTokenHash: hashedToken, actif: true }
        });
        if (terminals.length === 1 && !PointageTerminalTokenService.matches(token, terminals[0].deviceTokenHash)) {
          terminals = [];
        }
      } else {
        const remoteIp = sourceIp;
        if (!remoteIp) {
          logExchange(403, "adresse_source_absente");
          return res.status(403).type("text/plain").send("FORBIDDEN");
        }
        terminals = await PointageTerminal.findAll({
          where: { protocol: "hikvision_isapi", sourceIp: remoteIp, actif: true }
        });
      }
      if (terminals.length !== 1) {
        logExchange(403, "terminal_non_autorise", {
          terminauxCorrespondants: terminals.length,
          methodeAuthentification: token ? "jeton_terminal" : "adresse_ip_source",
          diagnosticConfiguration: terminals.length === 0
            ? token
              ? "aucun_terminal_actif_ne_correspond_au_jeton"
              : "aucun_terminal_actif_associe_a_cette_adresse_source"
            : "plusieurs_terminaux_actifs_correspondent"
        });
        return res.status(403).type("text/plain").send("TERMINAL NOT AUTHORIZED");
      }
      const terminal = terminals[0];
      const fingerprint = createHash("sha256")
        .update([terminal.serialNumber, event.employeeNoString, event.date, event.time, event.major, event.minor].join("|"))
        .digest("hex");
      const [received, created] = await PointageTerminalEvent.findOrCreate({
        where: { fingerprint },
        defaults: {
          terminalId: Number(terminal.id),
          utilisateurId: null,
          etablissementId: Number(terminal.etablissementId),
          pointageId: null,
          pin: event.employeeNoString,
          date: event.date,
          heure: event.time,
          statusCode: event.major,
          verifyType: event.minor,
          statut: "en_attente",
          motifRefus: null,
          fingerprint
        }
      });
      if (Number(received.terminalId) !== Number(terminal.id)) {
        logExchange(409, "conflit_identifiant_evenement", { terminalId: Number(terminal.id) });
        return res.status(409).type("text/plain").send("EVENT CONFLICT");
      }
      logExchange(200, "evenement_accepte_et_persiste", {
        terminalId: Number(terminal.id),
        siteId: Number(terminal.etablissementId),
        eventId: Number(received.id),
        nouveau: created,
        evenement: {
          date: event.date,
          heure: event.time,
          major: event.major,
          minor: event.minor
        },
        configuration: "flux_callback_reception_confirmee_traitement_en_attente"
      });
      res.status(200).type("text/plain").send("OK");
      if (created || received.statut === "en_attente") {
        void traiterEvenement(terminal, Number(received.id));
      }
      return res;
    } catch (error) {
      logExchange(503, "erreur_serveur_reception_evenement", {
        message: error instanceof Error ? error.message : "Erreur inconnue"
      });
      return res.status(503).type("text/plain").send("RETRY");
    }
  }
}
