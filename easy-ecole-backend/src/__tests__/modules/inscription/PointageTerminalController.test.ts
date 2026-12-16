import { mockRequest, mockResponse } from "../../helpers/express-mocks";

jest.mock("../../../core/helpers/DatabaseConnection", () => {
  const sequelize = { transaction: jest.fn() };
  return { DatabaseConnection: { getInstance: jest.fn(() => ({ sequelize })) } };
});
jest.mock("../../../modules/inscription/models/PointageTerminal", () => ({
  PointageTerminal: { findOne: jest.fn(), findByPk: jest.fn(), findAll: jest.fn(), create: jest.fn() }
}));
jest.mock("../../../modules/inscription/models/PointageTerminalEvent", () => ({
  PointageTerminalEvent: { create: jest.fn(), findOne: jest.fn(), findByPk: jest.fn() }
}));
jest.mock("../../../modules/auth/models/Utilisateur", () => ({
  Utilisateur: { findByPk: jest.fn() }
}));
jest.mock("../../../modules/auth/models/SiteUtilisateur", () => ({
  SiteUtilisateur: { findOne: jest.fn() }
}));
jest.mock("../../../modules/auth/models/Enseignant", () => ({
  Enseignant: { findOne: jest.fn() }
}));
jest.mock("../../../modules/auth/models/Apprenant", () => ({
  Apprenant: { findOne: jest.fn() }
}));
jest.mock("../../../modules/etablissement/models/Etablissement", () => ({
  Etablissement: { findOne: jest.fn() }
}));
jest.mock("../../../modules/inscription/models/Pointage", () => ({
  Pointage: { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() }
}));
jest.mock("../../../modules/inscription/models/PointageScan", () => ({
  PointageScan: { create: jest.fn(), count: jest.fn() }
}));
jest.mock("../../../modules/inscription/models/Echeance", () => ({
  Echeance: { associations: { echeancierAffectation: "echeancierAffectation" } }
}));
jest.mock("../../../modules/inscription/models/Seance", () => ({
  Seance: { findOne: jest.fn(), findAll: jest.fn(), associations: { cours: "cours" } }
}));
jest.mock("../../../modules/inscription/models/SeancePointage", () => ({
  SeancePointage: { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() }
}));
jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({
  DossierEtudiant: { findOne: jest.fn(), associations: { echeances: "echeances" } }
}));
jest.mock("../../../modules/inscription/models/CursusApprenant", () => ({
  CursusApprenant: {
    findOne: jest.fn(),
    associations: { niveauEtude: "niveauEtude" }
  }
}));
jest.mock("../../../modules/inscription/services/VerificationPaiementService", () => ({
  VerificationPaiementService: {
    verifierDossier: jest.fn(),
    verifierDossierAvecRecouvrement: jest.fn(),
  }
}));
jest.mock("../../../modules/inscription/services/MessageVocalService", () => ({
  MessageVocalService: {
    selectionnerEtRendre: jest.fn(async () => ({
      message: "Message de pointage formaté",
      diffusionId: 1,
      categorie: "normal",
      situation: "a_jour"
    }))
  }
}));
jest.mock("../../../modules/inscription/services/PointageRealtimeService", () => ({
  __esModule: true,
  default: { emitTerminalAttendance: jest.fn() }
}));

import PointageTerminalController from "../../../modules/inscription/controllers/PointageTerminalController";
import PointageTerminalTokenService from "../../../modules/inscription/services/PointageTerminalTokenService";
import SeancePointageConfirmationService from "../../../modules/inscription/services/SeancePointageConfirmationService";

const { DatabaseConnection } = require("../../../core/helpers/DatabaseConnection");
const { PointageTerminal } = require("../../../modules/inscription/models/PointageTerminal");
const { PointageTerminalEvent } = require("../../../modules/inscription/models/PointageTerminalEvent");
const { Utilisateur } = require("../../../modules/auth/models/Utilisateur");
const { SiteUtilisateur } = require("../../../modules/auth/models/SiteUtilisateur");
const { Enseignant } = require("../../../modules/auth/models/Enseignant");
const { Apprenant } = require("../../../modules/auth/models/Apprenant");
const { Etablissement } = require("../../../modules/etablissement/models/Etablissement");
const { Pointage } = require("../../../modules/inscription/models/Pointage");
const { PointageScan } = require("../../../modules/inscription/models/PointageScan");
const { Seance } = require("../../../modules/inscription/models/Seance");
const { SeancePointage } = require("../../../modules/inscription/models/SeancePointage");
const { DossierEtudiant } = require("../../../modules/inscription/models/DossierEtudiant");
const { CursusApprenant } = require("../../../modules/inscription/models/CursusApprenant");
const { VerificationPaiementService } = require("../../../modules/inscription/services/VerificationPaiementService");
const PointageRealtimeService = require("../../../modules/inscription/services/PointageRealtimeService").default;

const sequelize = DatabaseConnection.getInstance().sequelize;
const transaction = {
  LOCK: { UPDATE: "UPDATE" },
  commit: jest.fn().mockResolvedValue(undefined),
  rollback: jest.fn().mockResolvedValue(undefined)
};

function protocolResponse(): any {
  const res: any = mockResponse();
  res.type = jest.fn().mockReturnValue(res);
  return res;
}

function admsRequest(query: Record<string, string>, body = ""): any {
  return mockRequest({ query, body, ip: "192.168.1.12", method: body ? "POST" : "GET" } as any);
}

beforeEach(() => {
  jest.clearAllMocks();
  sequelize.transaction.mockResolvedValue(transaction);
  PointageTerminal.findOne.mockResolvedValue({
    id: 5,
    serialNumber: "ZK12345",
    etablissementId: 3,
    sourceIp: "192.168.1.12",
    attStamp: 4,
    update: jest.fn().mockResolvedValue(undefined)
  });
  PointageTerminalEvent.create.mockResolvedValue({ update: jest.fn().mockResolvedValue(undefined) });
  PointageTerminalEvent.findOne.mockResolvedValue(null);
  PointageTerminalEvent.findByPk.mockResolvedValue(null);
  Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "personnel_administratif", etablissementId: 3 });
  SiteUtilisateur.findOne.mockResolvedValue({ utilisateurId: 42, etablissementId: 3 });
  Pointage.findOne.mockResolvedValue(null);
  Pointage.findAll.mockResolvedValue([]);
  Pointage.create.mockResolvedValue({ id: 77 });
  PointageScan.create.mockResolvedValue({ id: 1 });
  PointageScan.count.mockResolvedValue(1);
  Enseignant.findOne.mockResolvedValue(null);
  Apprenant.findOne.mockResolvedValue({ periode: "matin" });
  Seance.findOne.mockResolvedValue(null);
  Seance.findAll.mockResolvedValue([]);
  SeancePointage.findOne.mockResolvedValue(null);
  SeancePointage.findAll.mockResolvedValue([]);
  SeancePointage.create.mockResolvedValue({ id: 9 });
  DossierEtudiant.findOne.mockResolvedValue({ utilisateurId: 42 });
  CursusApprenant.findOne.mockResolvedValue({ niveauEtude: { libelle: "2ème année" } });
  VerificationPaiementService.verifierDossierAvecRecouvrement.mockReturnValue({ statut: "vert", message: "" });
});

describe("PointageTerminalController ADMS", () => {
  it("returns only attendance log options for an authorized serial and source IP", async () => {
    const res = protocolResponse();

    await PointageTerminalController.optionsAdms(admsRequest({ SN: "ZK12345" }), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.type).toHaveBeenCalledWith("text/plain");
    expect(res.send).toHaveBeenCalledWith(expect.stringContaining("TransFlag=TransData AttLog"));
    expect(res.send).toHaveBeenCalledWith(expect.not.stringContaining("AttPhoto"));
  });

  it("rejects ADMS traffic from an IP not allowlisted for the device", async () => {
    const res = protocolResponse();
    const req = admsRequest({ SN: "ZK12345" });
    req.ip = "192.168.1.99";

    await PointageTerminalController.optionsAdms(req, res);

    expect(res.send).toHaveBeenCalledWith("ERROR");
    expect(PointageTerminalEvent.create).not.toHaveBeenCalled();
  });

  it("records a staff member's first biometric log as arrival and advances the device stamp", async () => {
    const res = protocolResponse();
    const req = admsRequest(
      { SN: "ZK12345", table: "ATTLOG", Stamp: "10" },
      "42\t2026-10-17 08:15:30\t0\t15\t0"
    );

    await PointageTerminalController.recevoirDonneesAdms(req, res);

    expect(Pointage.create).toHaveBeenCalledWith(expect.objectContaining({
      utilisateurId: 42,
      date: "2026-10-17",
      heureArrivee: "08:15:30"
    }), expect.objectContaining({ transaction }));
    expect(PointageTerminalEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      terminalId: 5,
      utilisateurId: 42,
      statut: "enregistre",
      verifyType: 15
    }), expect.objectContaining({ transaction }));
    expect(res.send).toHaveBeenCalledWith("OK");
  });

  it("records a student attendance event as a passage without touching departure", async () => {
    const update = jest.fn().mockResolvedValue(undefined);
    Pointage.findOne.mockResolvedValue({ id: 77, heureArrivee: "08:00:00", heureDepart: "12:00:00", update });
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "apprenant", etablissementId: 3 });
    const res = protocolResponse();
    const req = admsRequest(
      { SN: "ZK12345", table: "ATTLOG" },
      "42\t2026-10-17 17:02:15\t0\t15\t0"
    );

    await PointageTerminalController.recevoirDonneesAdms(req, res);

    expect(update).not.toHaveBeenCalled();
    expect(PointageScan.create).toHaveBeenCalledWith({ pointageId: 77, heure: "17:02:15" }, { transaction });
    expect(res.send).toHaveBeenCalledWith("OK");
  });

  it("announces the sixth consecutive student lateness through the ZKTeco socket event", async () => {
    Utilisateur.findByPk.mockResolvedValue({
      id: 42,
      nom: "Test",
      prenoms: "Etudiant",
      role: "apprenant",
      etablissementId: 3
    });
    Pointage.findAll.mockResolvedValue([
      { date: "2026-10-18", heureArrivee: "08:05:00" },
      { date: "2026-10-17", heureArrivee: "08:05:00" },
      { date: "2026-10-16", heureArrivee: "08:05:00" },
      { date: "2026-10-15", heureArrivee: "08:05:00" },
      { date: "2026-10-14", heureArrivee: "08:05:00" }
    ]);

    const result = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", protocol: "zkteco_adms", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-19",
        time: "08:05:00",
        statusCode: 0,
        verifyType: 15
      }
    );

    expect(result.avertissementRetard).toContain("sixième retard d'affilée");
    expect(PointageRealtimeService.emitTerminalAttendance).toHaveBeenCalledWith(
      expect.objectContaining({ avertissementRetard: result.avertissementRetard })
    );
  });

  it("does not count a staff member's second biometric scan as a departure", async () => {
    const update = jest.fn().mockResolvedValue(undefined);
    Pointage.findOne.mockResolvedValue({
      id: 77,
      heureArrivee: "08:00:00",
      heureDepart: null,
      update
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "17:02:15",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(true);
    expect(recorded.mode).toBe("passage");
    expect(update).not.toHaveBeenCalled();
    expect(Pointage.create).not.toHaveBeenCalled();
  });

  it("refuses a teacher's scan when no published course is scheduled at that time", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "enseignant", etablissementId: 3 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "07:59:59",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded).toMatchObject({
      recorded: false,
      mode: "refuse",
      enseignantNonProgramme: true
    });
    expect(Pointage.create).not.toHaveBeenCalled();
    expect(SeancePointage.create).not.toHaveBeenCalled();
  });

  it("records a late start after the scheduled course end", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "enseignant", etablissementId: 3 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    Seance.findAll.mockResolvedValue([{
      id: 81,
      jourSemaine: "6",
      dateDebut: "2026-10-17",
      dateFin: "2026-10-17",
      heureDebut: "08:00:00",
      heureFin: "09:00:00",
      titre: "Cours de mathématiques",
      cours: { intitule: "Mathématiques" }
    }]);
    Pointage.create.mockResolvedValue({ id: 77, heureArrivee: "08:15:30", heureDepart: null });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "10:30:00",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded).toMatchObject({
      recorded: true,
      mode: "arrivee",
      seancePointage: {
        action: "debut",
        seanceId: 81,
        cours: "Mathématiques",
        heureReelle: "10:30:00"
      }
    });
    expect(SeancePointage.create).toHaveBeenCalledWith(expect.objectContaining({
      seanceId: 81,
      utilisateurId: 42,
      enseignantId: "9",
      heureDebutReelle: "10:30:00",
      heureFinReelle: null
    }), expect.objectContaining({ transaction }));
    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ etablissementId: 3 }),
    }));
  });

  it("uses the scheduled start when a teacher scans 9 minutes early", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "enseignant", etablissementId: 3 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    Seance.findAll.mockResolvedValue([{
      id: 81,
      jourSemaine: "6",
      dateDebut: "2026-10-17",
      dateFin: "2026-10-17",
      heureDebut: "10:40:00",
      heureFin: "11:40:00",
      titre: "Cours de mathématiques",
      cours: { intitule: "Mathématiques" }
    }]);

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "10:31:00",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded).toMatchObject({
      recorded: true,
      mode: "arrivee",
      seancePointage: {
        action: "debut",
        heureDebutReelle: "10:31:00",
        heureDebutEffective: "10:40:00",
        heureReelle: "10:31:00"
      }
    });
    expect(SeancePointage.create).toHaveBeenCalledWith(expect.objectContaining({
      heureDebutReelle: "10:31:00"
    }), expect.objectContaining({ transaction }));
  });

  it("requires confirmation before recording a teacher's active course end", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "enseignant", etablissementId: 3 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    const sessionUpdate = jest.fn().mockResolvedValue(undefined);
    SeancePointage.findAll.mockResolvedValue([{
      id: 12,
      seanceId: 81,
      heureDebutReelle: "08:15:30",
      update: sessionUpdate
    }]);
    Seance.findOne.mockResolvedValue({
      id: 81,
      heureDebut: "08:00:00",
      heureFin: "09:00:00",
      cours: { intitule: "Mathématiques" }
    });

    const dailyUpdate = jest.fn().mockResolvedValue(undefined);
    Pointage.findOne.mockResolvedValue({
      id: 77,
      heureArrivee: "08:15:30",
      heureDepart: null,
      update: dailyUpdate
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:55:00",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded).toMatchObject({
      recorded: true,
      mode: "passage",
      seancePointage: {
        action: "fin",
        cours: "Mathématiques",
        heureDebutReelle: "08:15:30",
        heureFinReelle: null,
        heureReelle: "08:55:00",
        confirmationToken: expect.any(String)
      }
    });
    expect(SeancePointageConfirmationService.verifier(recorded.seancePointage?.confirmationToken)).toMatchObject({
      seancePointageId: 12,
      utilisateurId: 42,
      etablissementId: 3,
      date: "2026-10-17",
      heureFin: "08:55:00"
    });
    expect(sessionUpdate).not.toHaveBeenCalled();
    expect(dailyUpdate).not.toHaveBeenCalled();
  });

  it("refuses a teacher departure after the 15-minute grace period with an explicit reason", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "enseignant", etablissementId: 3 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    SeancePointage.findAll.mockResolvedValue([{
      id: 12,
      seanceId: 81,
      heureDebutReelle: "08:15:30"
    }]);
    Seance.findOne.mockResolvedValue({
      id: 81,
      heureDebut: "08:00:00",
      heureFin: "09:00:00",
      cours: { intitule: "Mathématiques" }
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "09:15:01",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded).toMatchObject({
      recorded: false,
      mode: "refuse",
      motifRefus: "Le délai de 15 minutes après la fin prévue du cours est dépassé. Aucun départ n’a été enregistré."
    });
    expect(SeancePointage.findAll).toHaveBeenCalled();
    expect(SeancePointage.create).not.toHaveBeenCalled();
  });

  it("processes a durable Hikvision receipt without inserting a second event", async () => {
    const { createHash } = require("crypto");
    const fingerprint = createHash("sha256")
      .update(["ZK12345", "42", "2026-10-17", "08:15:30", 5, 38].join("|"))
      .digest("hex");
    const update = jest.fn().mockResolvedValue(undefined);
    PointageTerminalEvent.findByPk.mockResolvedValue({
      id: 9,
      terminalId: 5,
      fingerprint,
      statut: "en_attente",
      update
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:15:30",
        statusCode: 5,
        verifyType: 38,
        utilisateurId: 42,
        eventId: 9
      }
    );

    expect(recorded.recorded).toBe(true);
    expect(recorded.mode).toBe("arrivee");
    expect(PointageTerminalEvent.create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      utilisateurId: 42,
      statut: "enregistre",
      pointageId: 77
    }), { transaction });
    expect(transaction.commit).toHaveBeenCalled();
  });

  it("accepts a successful Hikvision face authentication (minor 75)", async () => {
    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:15:30",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(true);
    expect(recorded.mode).toBe("arrivee");
    expect(Pointage.create).toHaveBeenCalledWith(expect.objectContaining({
      utilisateurId: 42,
      heureArrivee: "08:15:30"
    }), expect.objectContaining({ transaction }));
  });

  it("records student attendance and returns a warning for a partially paid installment", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "apprenant", etablissementId: 3 });
    VerificationPaiementService.verifierDossierAvecRecouvrement.mockReturnValue({
      statut: "vert",
      message: "Accès autorisé",
      avertissementPaiement: "Échéance mois 2 partiellement payée."
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:15:30",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(true);
    expect(recorded.avertissementPaiement).toBe("Échéance mois 2 partiellement payée.");
    expect(Pointage.create).toHaveBeenCalled();
  });

  it("records an overdue student's facial scan after 18:00 without a passage cutoff", async () => {
    Utilisateur.findByPk.mockResolvedValue({
      id: 42,
      role: "apprenant",
      etablissementId: 3,
      prenoms: "Jane",
      nom: "Doe"
    });
    DossierEtudiant.findOne.mockResolvedValue({
      utilisateurId: 42,
      matricule: "2026-L1-J-26-ESA",
      statut: "actif",
      demarrageParcours: "2026-09-26",
      fraisScolarite: 449999,
      echeances: [
        {
          type: "inscription",
          numeroEcheance: 1,
          montant: 40000,
          montantPaye: 40000,
          dateLimite: "2026-10-05",
          devise: "XAF",
          statut: "paye"
        },
        {
          type: "scolarite",
          numeroEcheance: 1,
          montant: 45000,
          montantPaye: 0,
          dateLimite: "2026-10-05",
          devise: "XAF",
          statut: "impaye"
        }
      ]
    });
    VerificationPaiementService.verifierDossierAvecRecouvrement.mockReturnValue({
      statut: "rouge",
      message: "Jane Doe. Vous n’êtes pas à jour.",
      avertissementPaiement: null
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "23:59:30",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(true);
    expect(recorded.mode).toBe("passage");
    expect(recorded.matricule).toBe("2026-L1-J-26-ESA");
    expect(recorded.avertissementPaiement).toBe("Jane Doe. Vous n’êtes pas à jour.");
    expect(recorded.messagePointage).toContain("Message de pointage formaté");
    expect(recorded.messagePointage).toContain("\n⚠️ Vous êtes en retard pour cette journée de cours.");
    expect(Pointage.create).toHaveBeenCalled();
  });

  it("continues to refuse facial scans for suspended or archived student dossiers", async () => {
    Utilisateur.findByPk.mockResolvedValue({ id: 42, role: "apprenant", etablissementId: 3 });
    DossierEtudiant.findOne.mockResolvedValue({ utilisateurId: 42, statut: "suspendu", echeances: [] });
    VerificationPaiementService.verifierDossierAvecRecouvrement.mockReturnValue({
      statut: "rouge",
      message: "Dossier suspendu",
      avertissementPaiement: null
    });

    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:15:30",
        statusCode: 5,
        verifyType: 75,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(false);
    expect(recorded.mode).toBe("refuse");
    expect(recorded.motifRefus).toBe("Dossier suspendu");
    expect(Pointage.create).not.toHaveBeenCalled();
  });

  it.each([6, 76])("refuses a denied Hikvision face event (minor %i)", async (verifyType) => {
    const recorded = await PointageTerminalController.processAttendanceEvent(
      { id: 5, serialNumber: "ZK12345", etablissementId: 3 } as any,
      {
        pin: "42",
        date: "2026-10-17",
        time: "08:15:30",
        statusCode: 5,
        verifyType,
        utilisateurId: 42
      }
    );

    expect(recorded.recorded).toBe(false);
    expect(recorded.mode).toBe("refuse");
    expect(Pointage.create).not.toHaveBeenCalled();
  });

  it("does not import face or fingerprint operation logs", async () => {
    const res = protocolResponse();
    const req = admsRequest(
      { SN: "ZK12345", table: "OPERLOG" },
      "FACE PIN=42 FID=0 TMP=biometric-template"
    );

    await PointageTerminalController.recevoirDonneesAdms(req, res);

    expect(PointageTerminalEvent.create).not.toHaveBeenCalled();
    expect(Pointage.create).not.toHaveBeenCalled();
    expect(res.send).toHaveBeenCalledWith("OK");
  });

  it("accepts ADMS traffic authenticated by the terminal token behind a tunnel", async () => {
    const token = `ptk_${"a".repeat(43)}`;
    PointageTerminal.findOne.mockResolvedValue({
      id: 5,
      serialNumber: "ZK12345",
      etablissementId: 3,
      sourceIp: null,
      deviceTokenHash: PointageTerminalTokenService.hash(token),
      attStamp: 4,
      update: jest.fn().mockResolvedValue(undefined)
    });
    const res = protocolResponse();
    const req = admsRequest({ SN: "ZK12345", token });
    req.ip = "203.0.113.50";

    await PointageTerminalController.optionsAdms(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.send).toHaveBeenCalledWith(expect.stringContaining("TransFlag=TransData AttLog"));
  });

  it("rejects a wrong token even when the request comes from the allowlisted IP", async () => {
    PointageTerminal.findOne.mockResolvedValue({
      id: 5,
      serialNumber: "ZK12345",
      etablissementId: 3,
      sourceIp: "192.168.1.12",
      deviceTokenHash: PointageTerminalTokenService.hash(`ptk_${"a".repeat(43)}`),
      attStamp: 4,
      update: jest.fn().mockResolvedValue(undefined)
    });
    const res = protocolResponse();
    const req = admsRequest({ SN: "ZK12345", token: `ptk_${"b".repeat(43)}` });

    await PointageTerminalController.optionsAdms(req, res);

    expect(res.send).toHaveBeenCalledWith("ERROR");
  });

  it("returns the device token once at creation and stores only its hash", async () => {
    Etablissement.findOne.mockResolvedValue({ id: 3 });
    PointageTerminal.create.mockImplementation((payload: any) => Promise.resolve({
      id: 12,
      protocol: "zkteco_adms",
      actif: true,
      lastSeenAt: null,
      ...payload
    }));
    const req = mockRequest({
      utilisateurRole: "admin",
      body: { serialNumber: "ZK99999", nom: "Portail", sourceIp: "", etablissementId: 3 }
    } as any);
    const res: any = mockResponse();

    await PointageTerminalController.creerTerminal(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    const payload = PointageTerminal.create.mock.calls[0][0];
    expect(payload.sourceIp).toBeNull();
    expect(payload.deviceTokenHash).toMatch(/^[a-f0-9]{64}$/);
    const body = res.json.mock.calls[0][0];
    expect(body.deviceToken).toMatch(/^ptk_[A-Za-z0-9_-]{43}$/);
    expect(PointageTerminalTokenService.hash(body.deviceToken)).toBe(payload.deviceTokenHash);
    expect(body.deviceTokenHash).toBeUndefined();
  });

  it("rotates the token and invalidates the previous one", async () => {
    const update = jest.fn().mockResolvedValue(undefined);
    PointageTerminal.findOne.mockResolvedValue({ id: 5, protocol: "zkteco_adms", update });
    const req = mockRequest({ utilisateurRole: "admin", params: { id: "5" } } as any);
    const res: any = mockResponse();

    await PointageTerminalController.regenererToken(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const body = res.json.mock.calls[0][0];
    expect(body.deviceToken).toMatch(/^ptk_[A-Za-z0-9_-]{43}$/);
    expect(update).toHaveBeenCalledWith({
      deviceTokenHash: PointageTerminalTokenService.hash(body.deviceToken)
    });
  });
});
