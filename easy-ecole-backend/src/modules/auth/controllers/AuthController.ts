import { Request, Response } from "express";
import { Utilisateur } from "../models/Utilisateur";
import * as bcrypt from 'bcrypt';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { FindOptions, InferAttributes, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { EmailSender } from "../../../core/helpers/EmailSender";
import { Enseignant } from "../models/Enseignant";
import { IDGenerator } from "../../../core/helpers/IDGenerator";
import { JWT_SECRET } from "../../../core/config/jwt";
import { OtpService } from "../../../core/services/OtpService";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { EnseignantBadgeService } from "../services/EnseignantBadgeService";
import { PersonnelMatriculeService } from "../services/PersonnelMatriculeService";
import { SiteUtilisateur } from "../models/SiteUtilisateur";
import { PasskeyService } from "../services/PasskeyService";

function masquerEmail(email: string): string {
  const [local, domaine] = email.split('@')
  if (local.length <= 2) return `${local[0]}***@${domaine}`
  return `${local[0]}***${local[local.length - 1]}@${domaine}`
}

function normaliserIdentifiantPartie(valeur: string): string {
  return valeur
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '')
}

function construireBaseIdentifiant(nom: string, prenoms: string): string {
  const premierPrenom = prenoms.trim().split(/\s+/)[0] || ''
  const prenomNormalise = normaliserIdentifiantPartie(premierPrenom).slice(0, 30)
  const nomNormalise = normaliserIdentifiantPartie(nom).slice(0, 30)
  return prenomNormalise && nomNormalise ? `${prenomNormalise}.${nomNormalise}` : ''
}

function signToken(utilisateur: Utilisateur): string {
  return jwt.sign(
    {
      exp: Math.floor(Date.now() / 1000) + (10 * 60 * 60),
      id: utilisateur.id,
      email: utilisateur.email,
      identifiant: utilisateur.identifiant,
      role: utilisateur.role,
      tokenVersion: utilisateur.tokenVersion,
      etablissementId: (utilisateur as any).etablissementId || null,
    },
    JWT_SECRET
  )
}

export default class AuthController {

  constructor() { }

  static getEmailConfirmationToken(id: number | string, email: string): string {
    return jwt.sign(
      {
        exp: Math.floor(Date.now() / 1000) + (60 * 60),
        data: {
          id: String(id),
          email: email
        }
      },
      JWT_SECRET
    );
  }

  static async login(req: Request, res: Response): Promise<Response> {
    try {
      const utilisateur = await Utilisateur.findOne({ where: { [Op.or]: [{ email: req.body.email ?? null }, { identifiant: req.body.identifiant ?? null }] } });

      if (!utilisateur) {
        return res.status(404).json({ message: 'Utilisateur non trouvé' });
      }

      if (utilisateur.compteActif === false) {
        return res.status(403).json({ message: 'Ce compte est désactivé. Contactez l’administration.' });
      }

      if (bcrypt.compareSync(req.body.motDePasse, utilisateur.motDePasse)) {
        return res.status(200).json({
          otpRequired: false,
          token: signToken(utilisateur)
        })
      }
      else {
        return res.status(400).json({ message: 'Identifiants incorrects' });
      }
    } catch (error) {
      return res.status(500).json({ message: 'Erreur interne du serveur' });
    }
  }

  static async optionsEnregistrementPasskey(req: Request, res: Response): Promise<Response> {
    const utilisateurId = Number((req as any).utilisateurId);
    const motDePasse = typeof req.body?.motDePasse === "string" ? req.body.motDePasse : "";
    if (!motDePasse) {
      return res.status(400).json({ message: "Saisissez votre mot de passe pour confirmer l'opération." });
    }

    try {
      const utilisateur = await Utilisateur.findByPk(utilisateurId);
      if (!utilisateur || !bcrypt.compareSync(motDePasse, utilisateur.motDePasse)) {
        return res.status(401).json({ message: "Mot de passe incorrect." });
      }
      const result = await PasskeyService.optionsRegistration(utilisateur, req.get("origin") || "");
      return res.status(200).json(result);
    } catch (error) {
      console.error("[PASSKEY][ENREGISTREMENT][OPTIONS]", error);
      return res.status(500).json({ message: "Impossible de préparer l'enregistrement de la passkey." });
    }
  }

  static async verifierEnregistrementPasskey(req: Request, res: Response): Promise<Response> {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId : "";
    const response = req.body?.response;
    if (!challengeId || !response) {
      return res.status(400).json({ message: "Réponse d'enregistrement de passkey incomplète." });
    }

    try {
      await PasskeyService.verifierEnregistrement(
        challengeId,
        Number((req as any).utilisateurId),
        response,
        req.get("origin") || "",
      );
      return res.status(201).json({ success: true });
    } catch (error) {
      console.warn("[PASSKEY][ENREGISTREMENT][VERIFICATION]", error);
      return res.status(400).json({
        message: error instanceof Error ? error.message : "La passkey n'a pas pu être vérifiée.",
      });
    }
  }

  static async optionsAuthentificationPasskey(req: Request, res: Response): Promise<Response> {
    try {
      const result = await PasskeyService.optionsAuthentification(req.get("origin") || "");
      return res.status(200).json(result);
    } catch (error) {
      console.error("[PASSKEY][CONNEXION][OPTIONS]", error);
      return res.status(500).json({ message: "Impossible de préparer la connexion par passkey." });
    }
  }

  static async verifierAuthentificationPasskey(req: Request, res: Response): Promise<Response> {
    const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId : "";
    const response = req.body?.response;
    if (!challengeId || !response) {
      return res.status(400).json({ message: "Réponse de connexion par passkey incomplète." });
    }

    try {
      const result = await PasskeyService.verifierAuthentification(
        challengeId,
        response,
        req.get("origin") || "",
      );
      if (result.utilisateur.compteActif === false) {
        return res.status(403).json({ message: "Ce compte est désactivé. Contactez l’administration." });
      }
      return res.status(200).json({ token: signToken(result.utilisateur) });
    } catch (error) {
      console.warn("[PASSKEY][CONNEXION][VERIFICATION]", error);
      return res.status(401).json({ message: "Passkey non reconnue ou vérification échouée." });
    }
  }

  static async listerPasskeys(req: Request, res: Response): Promise<Response> {
    try {
      const passkeys = await PasskeyService.lister(Number((req as any).utilisateurId));
      return res.status(200).json({ data: passkeys });
    } catch (error) {
      console.error("[PASSKEY][LISTE]", error);
      return res.status(500).json({ message: "Impossible de charger vos passkeys." });
    }
  }

  static async supprimerPasskey(req: Request, res: Response): Promise<Response> {
    const utilisateurId = Number((req as any).utilisateurId);
    const passkeyId = Number(req.params.id);
    const motDePasse = typeof req.body?.motDePasse === "string" ? req.body.motDePasse : "";
    if (!Number.isSafeInteger(passkeyId) || passkeyId <= 0 || !motDePasse) {
      return res.status(400).json({ message: "Passkey ou mot de passe manquant." });
    }

    try {
      const utilisateur = await Utilisateur.findByPk(utilisateurId);
      if (!utilisateur || !bcrypt.compareSync(motDePasse, utilisateur.motDePasse)) {
        return res.status(401).json({ message: "Mot de passe incorrect." });
      }
      const deleted = await PasskeyService.supprimer(utilisateurId, passkeyId);
      return deleted
        ? res.status(200).json({ success: true })
        : res.status(404).json({ message: "Passkey introuvable." });
    } catch (error) {
      console.error("[PASSKEY][SUPPRESSION]", error);
      return res.status(500).json({ message: "Impossible de supprimer cette passkey." });
    }
  }

  static async getIdentifiantSuggestions(req: Request, res: Response): Promise<Response> {
    const nom = typeof req.body?.nom === 'string' ? req.body.nom.trim() : ''
    const prenoms = typeof req.body?.prenoms === 'string' ? req.body.prenoms.trim() : ''
    const base = construireBaseIdentifiant(nom, prenoms)

    if (!nom || !prenoms || !base) {
      return res.status(400).json({ message: 'Le nom et le prénom sont requis pour proposer un identifiant' })
    }

    try {
      const suggestions = await AuthController.getPropositionsDisponibles(base)
      return res.status(200).json({ suggestions })
    } catch (error) {
      console.error('Erreur lors de la génération des identifiants proposés:', error)
      return res.status(500).json({ message: 'Impossible de proposer un nom d’utilisateur pour le moment' })
    }
  }

  static async register(req: Request, res: Response): Promise<Response | null> {
    const nom = typeof req.body?.nom === 'string' ? req.body.nom.trim() : ''
    const prenoms = typeof req.body?.prenoms === 'string' ? req.body.prenoms.trim() : ''
    const identifiant = typeof req.body?.identifiant === 'string' ? req.body.identifiant.trim() : ''

    if (!nom || !prenoms || !identifiant || !req.body.email || !req.body.motDePasse) {
      return res.status(400).json({ emptyField: true });
    }

    const baseIdentifiant = construireBaseIdentifiant(nom, prenoms)
    let propositions: string[]
    let emailAlreadyUsed: boolean
    let identifiantAlreadyUsed: boolean
    try {
      propositions = await AuthController.getPropositionsDisponibles(baseIdentifiant)
      emailAlreadyUsed = await Utilisateur.findOne({ where: { email: req.body.email } }) != null
      identifiantAlreadyUsed = await Utilisateur.findOne({ where: { identifiant } }) != null
    } catch (error) {
      console.error('Erreur lors de la vérification des informations d’inscription:', error)
      return res.status(500).json({ message: 'Impossible de vérifier les informations d’inscription' })
    }

    if (emailAlreadyUsed || identifiantAlreadyUsed) {
      return res.status(400).json({
        emailAlreadyUsed,
        identifiantAlreadyUsed,
        identifiantSuggestions: propositions
      });
    }

    if (!propositions.includes(identifiant)) {
      return res.status(400).json({
        identifiantSuggestionRequired: true,
        identifiantSuggestions: propositions
      });
    }

    let utilisateur: Utilisateur = new Utilisateur();
    utilisateur.nom = nom;
    utilisateur.prenoms = prenoms;
    utilisateur.identifiant = identifiant;
    utilisateur.email = req.body.email;
    utilisateur.motDePasse = await bcrypt.hash(req.body.motDePasse, 12);
    utilisateur.contact = req.body.contact;

    await utilisateur.save()
      .then(async (utilisateur) => {
        return res.status(201).json({
          otpRequired: false,
          token: signToken(utilisateur)
        })
      })
      .catch((error) => {
        return res.status(400).json({ success: false, message: "Erreur lors de l'inscription" });
      });

    return null
  }

  private static async getPropositionsDisponibles(base: string): Promise<string[]> {
    if (!base) return []

    const suggestions: string[] = []
    let suffix = 0

    while (suggestions.length < 3 && suffix < 10000) {
      const candidats = Array.from({ length: 100 }, (_, index) => {
        const numero = suffix + index
        return numero === 0 ? base : `${base}${numero}`
      })
      const comptesExistants = await Utilisateur.findAll({
        attributes: ['identifiant'],
        where: { identifiant: { [Op.in]: candidats } },
        raw: true
      })
      const identifiantsOccupes = new Set(
        comptesExistants.map((compte) => compte.identifiant.toLowerCase())
      )

      for (const candidat of candidats) {
        if (!identifiantsOccupes.has(candidat.toLowerCase())) {
          suggestions.push(candidat)
          if (suggestions.length === 3) break
        }
      }

      suffix += candidats.length
    }

    return suggestions
  }

  static async verifyOtp(req: Request, res: Response): Promise<Response> {
    const { email, code } = req.body

    if (!email || !code) {
      return res.status(400).json({ error: 'missing_fields', message: 'Email et code requis' })
    }

    const result = OtpService.verify(email, code)

    if (!result.success) {
      switch (result.reason) {
        case 'blocked':
          return res.status(423).json({
            error: 'account_blocked',
            message: `Compte bloqué pour ${result.remainingMinutes} minute(s)`,
            blockedUntil: result.blockedUntil
          })
        case 'expired':
          return res.status(400).json({ error: 'code_expired', message: 'Code expiré, demandez-en un nouveau' })
        case 'incorrect':
          const msg = result.attemptsLeft === 1
            ? 'DERNIÈRE TENTATIVE — Votre compte sera bloqué 10 minutes si le code est incorrect'
            : `Code incorrect — ${result.attemptsLeft} tentatives restantes`
          return res.status(400).json({ error: 'code_incorrect', message: msg, attemptsLeft: result.attemptsLeft })
        case 'not_found':
          return res.status(400).json({ error: 'no_otp', message: 'Aucun code actif, veuillez vous reconnecter' })
      }
    }

    const utilisateur = await Utilisateur.findOne({ where: { email } })
    if (!utilisateur) {
      return res.status(404).json({ error: 'user_not_found', message: 'Utilisateur non trouvé' })
    }

    if (!utilisateur.dateVerificationEmail) {
      await utilisateur.update({ dateVerificationEmail: new Date() })
    }

    const token = signToken(utilisateur)

    return res.status(200).json({
      token,
      utilisateur: {
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenoms: utilisateur.prenoms,
        email: utilisateur.email,
        identifiant: utilisateur.identifiant,
        role: utilisateur.role
      }
    })
  }

  static async resendOtp(req: Request, res: Response): Promise<Response> {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({ error: 'missing_email', message: 'Email requis' })
    }

    const canResend = OtpService.canResend(email)
    if (!canResend.allowed) {
      if (canResend.retryAfter) {
        return res.status(429).json({
          error: 'resend_cooldown',
          message: `Attendez ${Math.ceil(canResend.retryAfter / 1000)}s avant de renvoyer`,
          retryAfter: canResend.retryAfter
        })
      }
      return res.status(423).json({ error: 'account_blocked', message: 'Compte bloqué' })
    }

    try {
      const code = OtpService.resend(email)
      if (process.env.NODE_ENV !== 'production') {
        console.log(`[DEV OTP] Code pour ${email}: ${code}`)
      }
      await EmailSender.getInstance().sendOtpCode(email, code)
    } catch (err: any) {
      return res.status(423).json({ error: 'account_blocked', message: err.message })
    }

    const info = OtpService.getAttemptsInfo(email)
    return res.status(200).json({
      success: true,
      message: 'Nouveau code envoyé',
      attemptsLeft: info.maxAttempts - info.attempts
    })
  }

  static async registerEnseignant(req: Request, res: Response): Promise<Response | null> {
    if (!req.body?.utilisateur || req.body.utilisateur.identifiant == undefined || req.body.utilisateur.email == undefined) {
      return res.status(400).json({ emptyField: true });
    }
    const requestedSiteId = req.body.etablissementId !== undefined
      ? Number(req.body.etablissementId)
      : Number((req as any).etablissementId);
    const etablissementId = requestedSiteId;
    if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) {
      return res.status(400).json({ success: false, message: "Sélectionnez le site de rattachement de l’enseignant." });
    }
    const site = await Etablissement.findOne({
      where: { id: etablissementId, actif: true },
      attributes: ["id"]
    });
    if (!site) {
      return res.status(400).json({ success: false, message: "Le site sélectionné n’existe pas ou est inactif." });
    }
    const activeSiteId = Number((req as any).etablissementId);
    if (
      (req as any).utilisateurRole !== RolesUtilisateur.ADMIN &&
      activeSiteId !== etablissementId
    ) {
      const affectation = await SiteUtilisateur.findOne({
        where: { utilisateurId: (req as any).utilisateurId, etablissementId },
        attributes: ["id"]
      });
      if (!affectation) {
        return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté au site sélectionné." });
      }
    }

    let emailAlreadyUsed: boolean = await Utilisateur.findOne({ where: { email: req.body.utilisateur.email } }) != null
    let identifiantAlreadyUsed: boolean = await Utilisateur.findOne({ where: { identifiant: req.body.utilisateur.identifiant } }) != null
    let nomPrenomsAlreadyUsed: boolean = await Utilisateur.findOne({ where: { [Op.and]: [{ nom: req.body.utilisateur.nom }, { prenoms: req.body.utilisateur.prenoms }] } }) != null

    if (emailAlreadyUsed || identifiantAlreadyUsed || nomPrenomsAlreadyUsed) {
      return res.status(400).json({ emailAlreadyUsed, identifiantAlreadyUsed, nomPrenomsAlreadyUsed });
    }

    const tempPassword = IDGenerator.getInstance().generateMotDePasseUtilisateur()
    let utilisateur: Utilisateur = new Utilisateur();
    utilisateur.nom = req.body.utilisateur.nom;
    utilisateur.prenoms = req.body.utilisateur.prenoms;
    utilisateur.identifiant = req.body.utilisateur.identifiant;
    utilisateur.email = req.body.utilisateur.email;
    utilisateur.motDePasse = bcrypt.hashSync(tempPassword, 12);
    utilisateur.contact = req.body.utilisateur.contact;
    utilisateur.role = RolesUtilisateur.ENSEIGNANT

await utilisateur.save()
        .then(async (utilisateur) => {
    const matriculeSaisi = String(req.body.matricule || '').trim()
    let matricule = matriculeSaisi || null

          if (!matricule) {
      const etabId = etablissementId
            let etablissement: Etablissement | null = null
            if (etabId) {
              etablissement = await Etablissement.findByPk(etabId)
            }
            const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
            const siteCode = IDGenerator.deriveSiteCode(etablissement)
            const matiereCode = IDGenerator.deriveMatiereCode(req.body.specialite)
      matricule = await PersonnelMatriculeService.generer(
        etabCode,
        matiereCode,
        siteCode,
        Number(utilisateur.id),
        "enseignant",
      )
    } else {
      await PersonnelMatriculeService.reserver(
        matricule,
        Number(utilisateur.id),
        "enseignant",
      )
          }

          const MAX_RETRIES = 5
          let enseignant: Enseignant | null = null
          for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
              enseignant = await Enseignant.create({
                utilisateurId: utilisateur.id,
                cni: req.body.cni,
                matricule: matricule,
                sexe: ['M', 'F', 'Autre'].includes(req.body.sexe) ? req.body.sexe : 'M',
                dateNaissance: req.body.dateNaissance,
                nationalite: req.body.nationalite,
                plusHautDiplome: req.body.plusHautDiplome,
                gradeAcademique: req.body.gradeAcademique,
                statut: req.body.statut,
                specialite: req.body.specialite,
                heureTheoriqueAnnuelle: req.body.heureTheoriqueAnnuelle,
                heureReelleAnnuelle: req.body.heureReelleAnnuelle,
                fonctionAdministrative: req.body.fonctionAdministrative,
                statutHandicap: req.body.statutHandicap,
                natureHandicap: req.body.natureHandicap,
                anneeExperience: req.body.anneeExperience,
                nifOtr: req.body.nifOtr,
                numeroCompteBancaire: req.body.numeroCompteBancaire,
                contact: req.body.utilisateur.contact
              })
              break
            } catch (createErr: any) {
              const code = createErr?.parent?.code || createErr?.original?.code || ''
              const name = createErr?.name || ''
              if (
                !matriculeSaisi
                && (code === 'ER_DUP_ENTRY' || name === 'SequelizeUniqueConstraintError')
                && attempt < MAX_RETRIES - 1
              ) {
                const etabId = etablissementId
                let etablissement: Etablissement | null = null
                if (etabId) {
                  etablissement = await Etablissement.findByPk(etabId)
                }
                const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
                const siteCode = IDGenerator.deriveSiteCode(etablissement)
                const matiereCode = IDGenerator.deriveMatiereCode(req.body.specialite)
                matricule = await PersonnelMatriculeService.generer(
                  etabCode,
                  matiereCode,
                  siteCode,
                  Number(utilisateur.id),
                  "enseignant",
                )
                continue
              }
              throw createErr
            }
          }

          if (!enseignant) {
            throw new Error("Le profil de l'enseignant n'a pas été créé.");
          }
          await SiteUtilisateur.findOrCreate({
            where: { utilisateurId: utilisateur.id, etablissementId },
            defaults: { utilisateurId: utilisateur.id, etablissementId }
          });
          const badge = await EnseignantBadgeService.ensureIdentity(
            enseignant,
            etablissementId,
          );

          EmailSender.getInstance().sendMessageInscriptionEnseignant(utilisateur.identifiant, tempPassword, utilisateur.email)
          return res.status(201).send({
            success: true,
            enseignantId: enseignant.id,
            utilisateurId: utilisateur.id,
            matricule: badge.matricule,
            qrCode: badge.qrCode,
          });
        })
      .catch((error) => {
        console.error("Erreur inscription enseignant:", error);
        return res.status(400).json({ success: false, message: "Erreur lors de l'inscription de l'enseignant" });
      });

    return null
  }

  static async updateProfile(req: Request, res: Response): Promise<Response | null> {
    if ((req as any).utilisateurRole == RolesUtilisateur.ADMIN) {
      return res.status(403).json({ success: false })
    }

    let options: FindOptions<InferAttributes<Utilisateur>> = { where: { id: (req as any).utilisateurId } }

    let files: any = req.files
    if (files && files['profile']) {
      let profile: Express.Multer.File | undefined = (files['profile'])[0] as Express.Multer.File | undefined

      if (profile) {
        let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
        if (utilisateur != null) {
          let renamedPhoto: {
            filename: string;
            previousFilename: string;
            previousPath: string;
          } | null = null;
          let photoCopyWarning: string | undefined;
          let storageService: typeof import("../../inscription/services/EtudiantUploadStorageService").EtudiantUploadStorageService | undefined;

          if (utilisateur.role === RolesUtilisateur.APPRENANT) {
            const { EtudiantUploadStorageService } = await import(
              "../../inscription/services/EtudiantUploadStorageService"
            );
            storageService = EtudiantUploadStorageService;
            renamedPhoto = storageService.renameUploadedStudentPhoto(profile, {
              id: Number(utilisateur.id),
              nom: utilisateur.nom,
              prenoms: utilisateur.prenoms,
              matricule: utilisateur.identifiant,
            });
          }

          try {
            await utilisateur.update({ photoDeProfil: profile.filename });
          } catch (error) {
            if (renamedPhoto && storageService) {
              storageService.restoreUploadedStudentPhoto(profile, renamedPhoto);
            }
            console.error("Erreur lors de la mise à jour du profil :", error);
            return res.status(400).json({
              success: false,
              message: "Erreur lors de la mise à jour du profil",
            });
          }

          if (renamedPhoto && storageService) {
            try {
              const treeFolders = await storageService.resolveTreeFolders({
                utilisateurId: utilisateur.id,
                etablissementId: utilisateur.etablissementId,
              });
              const storedPath = storageService.copyLegacyStudentPhoto(
                profile.path,
                {
                  id: Number(utilisateur.id),
                  nom: utilisateur.nom,
                  prenoms: utilisateur.prenoms,
                  matricule: utilisateur.identifiant,
                },
                treeFolders,
              );
              console.info(`[APPRENANT_PHOTO][COPIE][OK] utilisateur=${utilisateur.id} fichier=${storedPath}`);
            } catch (copyError) {
              photoCopyWarning = "La photo a été enregistrée, mais sa copie dans le dossier étudiant a échoué.";
              console.error(
                `[APPRENANT_PHOTO][COPIE][ÉCHEC] utilisateur=${utilisateur.id}:`,
                copyError,
              );
            }
          }

          return res.status(200).json({
            success: true,
            ...(photoCopyWarning ? { photoCopyWarning } : {}),
          });
        }
        else {
          return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
        }
      }
      else {
        return res.status(400).json({ success: false });
      }
    }
    else {
      return res.status(400).json({ success: false });
    }
  }

  static async sendEmailConfirmLink(req: Request, res: Response): Promise<Response | null> {
    let options: FindOptions<InferAttributes<Utilisateur>> = {}
    if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
      options = { where: { id: (req as any).utilisateurId } }
    }
    else {
      return res.status(403).json({ success: false })
    }

    let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
    if (utilisateur) {
      if (utilisateur.dateVerificationEmail == undefined) {
        const redirectTo: string = req.query.redirectTo as string
        const token = AuthController.getEmailConfirmationToken(utilisateur.id, utilisateur.email)

        await EmailSender.getInstance().sendEmailConfirmLink(utilisateur.identifiant, utilisateur.email, redirectTo, token)
          .then(async () => {
            return res.sendStatus(200);
          })
          .catch((error) => {
            return res.status(400).json({ success: false, message: "Erreur lors de l'envoi du lien" });
          });
      }
      else {
        return res.status(300).json({ success: false, message: "Email déjà vérifié" });
      }
    }
    else {
      return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
    }

    return null
  }

  static async emailConfirm(req: Request, res: Response): Promise<Response | null> {
    const token: string = req.query.token as string
    let decoded: any

    try {
      decoded = jwt.verify(token, JWT_SECRET)
    } catch (error) {
      return res.status(400).json({ success: false, message: "Token invalide ou expiré" })
    }

    let options: FindOptions<InferAttributes<Utilisateur>> = {}
    options = { where: { id: decoded.data.id, email: decoded.data.email } }

    let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
    if (utilisateur != null) {
      if (utilisateur.dateVerificationEmail == undefined) {
        await utilisateur.update({ dateVerificationEmail: new Date() })
          .then(async (utilisateur) => {
            return res.sendStatus(200);
          })
          .catch((error) => {
            return res.status(400).json({ success: false, message: "Erreur lors de la confirmation" });
          });
      }
      else {
        return res.status(300).json({ success: false, message: "Email déjà vérifié" });
      }
    }
    else {
      return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
    }

    return null
  }

  static async sendPasswordResetLink(req: Request, res: Response): Promise<Response | null> {
    if (req.query.email && req.query.redirectTo) {
      let options: FindOptions<InferAttributes<Utilisateur>> = {}
      options = { where: { email: req.query.email as string } }

      let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
      if (utilisateur) {
        if (utilisateur.dateVerificationEmail != undefined) {
          const redirectTo: string = req.query.redirectTo as string
          const token = jwt.sign(
            {
              exp: Math.floor(Date.now() / 1000) + (15 * 60),
              data: { email: utilisateur.email }
            },
            JWT_SECRET
          );

          await EmailSender.getInstance().sendPasswordResetLink(utilisateur.identifiant, utilisateur.email, redirectTo, token)
            .then(async () => {
              return res.sendStatus(200);
            })
            .catch((error) => {
              return res.status(400).json({ success: false, message: "Erreur lors de l'envoi du lien de réinitialisation" });
            });
        }
        else {
          return res.status(400).json({ success: false, message: "Email non vérifié" });
        }
      }
      else {
        return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
      }
    }
    else {
      return res.status(400).json({ success: false });
    }

    return null
  }

  static async passwordReset(req: Request, res: Response): Promise<Response | null> {
    let options: FindOptions<InferAttributes<Utilisateur>> = {}
    options = { where: { id: (req as any).utilisateurId } }

    let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
    if (utilisateur != null) {
      if (bcrypt.compareSync(req.body.oldPassword, utilisateur.motDePasse)) {
        await utilisateur.update({ motDePasse: bcrypt.hashSync(req.body.password, 12) })
          .then(async (utilisateur) => {
            return res.status(200).json({ success: true })
          })
          .catch((error) => {
            return res.status(400).json({ success: false, message: "Erreur lors de la réinitialisation" });
          });
      }
      else {
        return res.status(400).json({ passwordWrong: true });
      }
    }
    else {
      return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
    }

    return null
  }

  static async passwordResetWithToken(req: Request, res: Response): Promise<Response | null> {
    const { token, motDePasse } = req.body
    if (!token || !motDePasse) {
      return res.status(400).json({ success: false, message: "Token et mot de passe requis" })
    }

    let decoded: any
    try {
      decoded = jwt.verify(token, JWT_SECRET)
    } catch (error) {
      return res.status(400).json({ success: false, message: "Token invalide ou expiré" })
    }

    const utilisateur = await Utilisateur.findOne({ where: { email: decoded.data.email } })
    if (!utilisateur) {
      return res.status(404).json({ success: false, message: "Utilisateur non trouvé" })
    }

    await utilisateur.update({ motDePasse: bcrypt.hashSync(motDePasse, 12) })

    return res.status(200).json({ success: true, message: "Mot de passe réinitialisé" })
  }

  static async logout(req: Request, res: Response): Promise<Response> {
    try {
      const utilisateurId = (req as any).utilisateurId;
      await Utilisateur.increment('tokenVersion', { where: { id: utilisateurId } });
      return res.status(200).json({ success: true, message: "Déconnexion réussie" });
    } catch (error) {
      return res.status(500).json({ success: false, message: "Erreur lors de la déconnexion" });
    }
  }

}
