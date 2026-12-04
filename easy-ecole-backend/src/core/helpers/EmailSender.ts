import { createTransport, SendMailOptions, Transporter } from "nodemailer"
import * as https from "https"
import * as fs from "fs"
import { SmsSender } from "./SmsSender"

const env = process.env.NODE_ENV || 'development';
export const EMAIL_SENDER_NAME = 'ESA ECOLE';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://easyecole.esaecole.com'

/** Expéditeur déjà vérifié dans le compte Brevo (repli si MAIL_FROM/BREVO_FROM absents). */
const BREVO_DEFAULT_SENDER = 'tepitechbuild@gmail.com'

/**
 * Transport nodemailer personnalisé : envoi via l'API REST Brevo
 * (POST /v3/smtp/email) — aucun SMTP requis, une simple clé API suffit.
 * Activé dès que BREVO_API_KEY est défini (prioritaire sur le SMTP).
 */
function brevoApiSend(mail: any, callback: (err: Error | null, info?: any) => void): void {
    try {
        const addresses = mail.message.getAddresses()
        const from = addresses && addresses.from && addresses.from[0]
        const nomParDefaut = (a: any) => a.name || String(a.address || '').split('@')[0] || 'Destinataire'
        const to = (addresses.to || []).map((a: any) => ({ email: a.address, name: nomParDefaut(a) }))
        const cc = (addresses.cc || []).map((a: any) => ({ email: a.address, name: nomParDefaut(a) }))
        const bcc = (addresses.bcc || []).map((a: any) => ({ email: a.address, name: nomParDefaut(a) }))

        const payload: any = {
            sender: {
                name: EMAIL_SENDER_NAME,
                email: (from && from.address) || process.env.MAIL_FROM || process.env.BREVO_FROM || BREVO_DEFAULT_SENDER,
            },
            to: to.length ? to : [{ email: String(mail.data.to || '') }],
            subject: mail.subject || mail.data.subject || '',
        }
        if (mail.data.html) payload.htmlContent = mail.data.html
        if (mail.data.text) payload.textContent = mail.data.text
        if (cc.length) payload.cc = cc
        if (bcc.length) payload.bcc = bcc

        const attachments = Array.isArray(mail.data.attachments)
            ? mail.data.attachments.filter((a: any) => a && a.filename)
            : []
        if (attachments.length > 0) {
            payload.attachments = attachments.map((a: any) => {
                let content: string | undefined
                if (a.content) {
                    content = Buffer.isBuffer(a.content)
                        ? a.content.toString('base64')
                        : Buffer.from(String(a.content), 'utf8').toString('base64')
                } else if (a.path && typeof a.path === 'string') {
                    content = fs.readFileSync(a.path).toString('base64')
                }
                return { name: a.filename, content }
            })
        }

        const body = JSON.stringify(payload)
        const req = https.request({
            host: 'api.brevo.com',
            path: '/v3/smtp/email',
            method: 'POST',
            headers: {
                'api-key': process.env.BREVO_API_KEY || '',
                'accept': 'application/json',
                'content-type': 'application/json',
                'content-length': Buffer.byteLength(body),
            },
        }, res => {
            let d = ''
            res.on('data', c => d += c)
            res.on('end', () => {
                if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                    let parsed: any = {}
                    try { parsed = JSON.parse(d) } catch { /* corps non-JSON : on ignore */ }
                    callback(null, { messageId: parsed.messageId || `brevo-${Date.now()}`, response: d.slice(0, 200) })
                } else {
                    callback(new Error(`Brevo API ${res.statusCode}: ${d.slice(0, 300)}`))
                }
            })
        })
        req.setTimeout(20000, () => req.destroy(new Error('Brevo API timeout')))
        req.on('error', callback)
        req.write(body)
        req.end()
    } catch (err: any) {
        callback(err instanceof Error ? err : new Error(String(err)))
    }
}

function getMailConfig() {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        return {
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT || '465', 10),
            username: process.env.SMTP_USER,
            password: process.env.SMTP_PASS
        }
    }
    if (env === 'development') {
        try {
            const config = require('../config/mail.json')[env];
            if (config.host && config.username && config.password) {
                console.warn('WARNING: mail.json contains credentials. Move them to .env for security.')
                return config
            }
        } catch (err: any) {
            // Fichier absent = cas nominal (config par .env) — silence justifié.
            // Toute autre anomalie (JSON corrompu...) doit être visible.
            if (err?.code !== 'MODULE_NOT_FOUND') {
                console.warn('[MAIL] lecture de config/mail.json impossible:', err?.message || err)
            }
        }
    }
    return null
}

type EmailTemplateType = {
    title: string,
    fullname: string,
    paragraph1: string,
    buttonLink: string,
    button: string,
    paragraph2: string,
    link: string
}
export class EmailSender {
    private static instance: EmailSender
    private transporter: Transporter | null = null

    constructor() {
        if (process.env.BREVO_API_KEY) {
            // Mode API Brevo : prioritaire sur le SMTP (pas de login SMTP a gerer)
            this.transporter = createTransport({
                name: 'brevo-api',
                version: '1.0.0',
                send: brevoApiSend,
            })
            return
        }
        const config = getMailConfig()
        if (config) {
            this.transporter = createTransport({
                pool: true,
                host: config.host,
                port: config.port,
                secure: config.port === 465,
                auth: {
                    user: config.username,
                    pass: config.password,
                }
            })
        }
    }

    public static getInstance(): EmailSender {
        if (!EmailSender.instance) {
            EmailSender.instance = new EmailSender()
        }
        return EmailSender.instance
    }

    public isConfigured(): boolean {
        return this.transporter !== null
    }

    private getUsername(): string {
        if (process.env.SMTP_USER) return process.env.SMTP_USER
        try {
            const config = require('../config/mail.json')[env];
            return config.username || ''
        } catch { return '' }
    }

    /**
     * Adresse d'expéditeur (From).
     * MAIL_FROM prime : avec un relais transactionnel (Brevo, Resend…),
     * SMTP_USER est une clé API (ex. Xsmtpsib-…), pas une adresse email —
     * le From serait invalide. MAIL_FROM doit être une adresse vérifiée
     * dans le relais. À défaut, repli sur SMTP_USER (comportement historique).
     */
    private getFromAddress(): string {
        const expediteur = process.env.BREVO_API_KEY
            ? (process.env.MAIL_FROM || process.env.BREVO_FROM || BREVO_DEFAULT_SENDER)
            : (process.env.MAIL_FROM || this.getUsername())
        return `${EMAIL_SENDER_NAME} <${expediteur}>`
    }

    public test(): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: "easy.ecole@technologybusiness-tb.com",
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Mail test`,
            html: this.getEmailTemplate()
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    console.log(err)
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendServerStartingMessage(email: string = 'easy.ecole@technologybusiness-tb.com'): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Démarrage de l'API`,
            html: `<p>Le serveur API de l'application ${EMAIL_SENDER_NAME} vient d'être (re)démarré.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendConfirmationDemandeOrientation(username: string, email: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre demande d'orientation a bien ete recue.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre demande d'orientation a été bien reçue`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre demande a été bien reçue. <br> Un mail vous sera envoyé à la fin du traitement.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendReponseOrientation(username: string, email: string, message: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Reponse a votre demande d'orientation. Consultez la plateforme.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Réponse d'orientation`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre demande a été traitée. <br>Veuillez vous connecter à la plateforme pour voir les résultats de la demande.</p>
            <p>Message de l'institution :</b>${message}</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendConfirmationDemandeInscription(username: string, email: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre demande d'inscription a bien ete recue.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre demande d'inscription a été bien reçue`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre demande a été bien reçue. <br> Veuillez suivre les instructions pour la suite du processus. Pour plus d'informations, vous pouvez nous joindre à l'adresse ci-dessous: </p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendReponseInscription(username: string, email: string, message: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Reponse a votre demande d'inscription. Consultez la plateforme.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Réponse d'inscription`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre demande a été traitée. <br>Veuillez vous connecter à la plateforme pour voir les résultats de la demande.</p>
            <p>Message de l'institution :</b>${message}</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendMail(mailOptions: SendMailOptions, retries: number = 2): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        return new Promise((resolve, reject) => {
            const attempt = (remaining: number) => {
                this.transporter!.sendMail(mailOptions, function (err, data) {
                    if (err) {
                        const isTransient = /4\d\d/.test((err as any)?.responseCode ?? '')
                        if (remaining > 0 && isTransient) {
                            setTimeout(() => attempt(remaining - 1), 2000 * (3 - remaining))
                            return
                        }
                        reject(err)
                    }
                    else {
                        resolve()
                    }
                })
            }
            attempt(retries)
        })
    }

    public sendValidationDemandeInscription(username: string, email: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre demande d'inscription a ete validee.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Validation de votre demande d'inscription`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre demande a été validée. <br>Veuillez vous connecter à la plateforme pour voir les détails de la demande.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendValidationPremiereEtape(email: string, username: string, demandeId: number): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const link = `${FRONTEND_URL}/inscription/demandes/${demandeId}`
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - La première étape de votre inscription est validée. Complétez votre dossier pour finaliser votre demande.`)
        const template: EmailTemplateType = {
            title: 'Première étape validée',
            fullname: username,
            paragraph1: 'La première étape de votre inscription a été validée avec succès. Pour finaliser votre demande, veuillez soumettre votre demande d’autorisation provisoire d’inscription et déposer les documents complémentaires requis.',
            buttonLink: link,
            button: 'Continuer mon inscription',
            paragraph2: 'Si le bouton ne fonctionne pas, veuillez copier et coller le lien ci-dessous dans votre navigateur :',
            link
        }
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Première étape de votre inscription validée, veuillez s'il vous plait contibuez en soumettant votre demande d'autorisation provisoire d'inscription et les documents complémentaires requis`,
            html: this.getEmailTemplate(template)
        }
        return this.sendMail(mailOptions)
    }

    public sendDocumentsComplementairesTransmis(email: string, username: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const link = `${FRONTEND_URL}/inscription/mon-dossier`
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Vos documents ont été reçus. Votre dossier est en cours d'examen.`)
        const template: EmailTemplateType = {
            title: "Dossier en cours d'examen",
            fullname: username,
            paragraph1: "Vos documents complémentaires ont bien été reçus. Votre dossier est maintenant en cours d'examen par le comité de validation.",
            buttonLink: link,
            button: 'Suivre mon dossier',
            paragraph2: 'Si le bouton ne fonctionne pas, veuillez copier et coller le lien ci-dessous dans votre navigateur :',
            link
        }
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre dossier est en cours d'examen`,
            html: this.getEmailTemplate(template)
        }
        return this.sendMail(mailOptions)
    }

    public sendMessageInscriptionEnseignant(username: string, tempPassword: string, email: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Création de votre compte Enseignant`,
            html: `<p>Bonjour <b>${username},</b></p> <p>Votre compte a été créé avec succès. Vous pouvez vous connecter avec les identifiants suivants: <br> Nom d'utilisateur: <strong>${username}</strong> <br> Mot de passe: <strong>${tempPassword}</strong> <br><em>Pour des raisons de sécurité, veuillez changer votre mot de passe après vous être connecté à votre compte.</em></p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendPreInscriptionValidee(username: string, email: string, attachmentPath?: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre preinscription a ete validee.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre préinscription a été validée`,
            html: `<p>Bonjour <b>${username},</b></p>
            <p>Votre dossier d'inscription a été validé par le comité d'orientation.</p>
            <p>Une autorisation provisoire d'inscription est disponible dans votre espace. Connectez-vous à la plateforme pour la télécharger.</p>
            <p>Vous pouvez maintenant procéder au paiement des frais d'inscription auprès de la banque muni de cette autorisation.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        if (attachmentPath) {
            mailOptions.attachments = [
                {
                    filename: `autorisation_provisoire_${username}.pdf`,
                    path: attachmentPath,
                }
            ];
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) reject(err)
                else resolve()
            })
        })
    }

    public sendPreInscriptionRejetee(username: string, email: string, motif: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre preinscription a ete rejetee. Motif: ${motif}`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre préinscription a été rejetée`,
            html: `<p>Bonjour <b>${username},</b></p>
            <p>Votre dossier de préinscription a été rejeté par le comité d'orientation.</p>
            <p>Motif: <b>${motif}</b></p>
            <p>Pour plus d'informations, veuillez contacter l'établissement.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) reject(err)
                else resolve()
            })
        })
    }

    /**
     * Notification de rejet d'un bordereau de paiement (flux inscription/scolarité).
     * L'étudiant est invité à re-téléverser une pièce valide puis à soumettre à nouveau
     * son dossier — les étapes déjà validées (filière, documents, informations) sont conservées.
     */
    public sendBordereauRejete(username: string, email: string, motif: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Bordereau de paiement refuse. Motif: ${motif}. Re-soumettez votre dossier.`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre bordereau de paiement a été refusé`,
            html: `<p>Bonjour <b>${username},</b></p>
            <p>Le bordereau de paiement que vous avez téléversé a été <b>refusé</b> lors de son authentification.</p>
            <p>Motif : <b>${motif}</b></p>
            <p>Veuillez vous connecter à la plateforme, téléverser un nouveau bordereau valide puis
            soumettre à nouveau votre dossier. Les autres étapes de votre demande sont conservées :
            vous n'avez pas à les refaire.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) reject(err)
                else resolve()
            })
        })
    }

    public sendParentWelcome(email: string, identifiant: string, motDePasse: string, nomParent: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Bienvenue sur l'Espace Parents`,
            html: `<p>Bonjour <b>${nomParent},</b></p>
            <p>Votre compte parent a été créé avec succès pour le suivi de la scolarité de votre enfant.</p>
            <p>Vous pouvez vous connecter à l'Espace Parents avec les identifiants suivants:</p>
            <p>URL de connexion: <a href="${FRONTEND_URL}/auth/login">${FRONTEND_URL}/auth/login</a></p>
            <p>Identifiant: <strong>${identifiant}</strong></p>
            <p>Mot de passe: <strong>${motDePasse}</strong></p>
            <p><em>Pour des raisons de sécurité, veuillez changer votre mot de passe après votre première connexion.</em></p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) reject(err)
                else resolve()
            })
        })
    }

    public sendQuitusEtMatricule(username: string, email: string, matricule: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre dossier etudiant est pret. Matricule: ${matricule}`)
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Votre dossier étudiant est prêt`,
            html: `<p>Bonjour <b>${username},</b></p>
            <p>Votre dossier étudiant a été créé avec succès.</p>
            <p>Votre numéro matricule est: <strong>${matricule}</strong></p>
            <p>Vous pouvez désormais utiliser ce matricule pour toutes vos démarches au sein de l'établissement.</p>
            <p>Cordialement, <br> ${EMAIL_SENDER_NAME}</p>`
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) reject(err)
                else resolve()
            })
        })
    }

    public sendEmailConfirmLink(username: string, email: string, redirectTo: string, token: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Confirmez votre email via le lien recu par email.`)
        const template: EmailTemplateType = {
            title: 'Confirmer votre email',
            fullname: username,
            paragraph1: 'Pour confirmer votre email, veuillez cliquer sur le button ci-dessous :',
            buttonLink: redirectTo + '?token=' + token,
            button: 'Confirmer',
            paragraph2: 'Si cela ne marche pas, <br>veuillez copier et coller le lien ci-dessous dans votre navigateur:',
            link: redirectTo + '?token=' + token
        }

        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Confirmer votre email`,
            html: this.getEmailTemplate(template)
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendPasswordResetLink(username: string, email: string, redirectTo: string, token: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Reinitialisation de mot de passe demandee. Suivez le lien recu par email.`)
        const template: EmailTemplateType = {
            title: `${EMAIL_SENDER_NAME}: Réinitialiser le mot de passe`,
            fullname: username,
            paragraph1: 'Pour réinitialiser le mot de passe de votre compte, veuillez cliquer sur le bouton ci-dessous :',
            buttonLink: redirectTo + '?token=' + token,
            button: 'Confirmer',
            paragraph2: 'Si cela ne marche pas, <br>veuillez copier et coller le lien ci-dessous dans votre navigateur :',
            link: redirectTo + '?token=' + token
        }

        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: Réinitialiser le mot de passe`,
            html: this.getEmailTemplate(template)
        }

        return new Promise((resolve, reject) => {
            this.transporter!.sendMail(mailOptions, function (err, data) {
                if (err) {
                    reject(err)
                }
                else {
                    resolve()
                }
            })
        })
    }

    public sendOtpCode(email: string, code: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        void SmsSender.envoyerParEmail(email, `${EMAIL_SENDER_NAME} - Votre code de connexion: ${code} (valable 5 minutes)`)

        const formattedCode = code

        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME} - Votre code de connexion`,
            html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 20px;">
                <div style="text-align: center; padding: 20px 0;">
                    <h1 style="color: #1F4E79; margin: 0;">${EMAIL_SENDER_NAME}</h1>
                </div>
                <div style="background: #f5f7fa; border-radius: 12px; padding: 30px; text-align: center;">
                    <p style="font-size: 16px; color: #333; margin: 0 0 20px 0;">Bonjour,<br>Utilisez le code ci-dessous pour vous connecter :</p>
                    <div style="background: #1F4E79; border-radius: 8px; padding: 20px; margin: 20px 0;">
                        <span style="font-family: 'Courier New', monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #fff;">${formattedCode}</span>
                    </div>
                    <p style="font-size: 14px; color: #666; margin: 0;">Ce code expire dans <strong>5 minutes</strong>.</p>
                    <p style="font-size: 13px; color: #999; margin: 15px 0 0 0;">Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
                </div>
                <div style="text-align: center; padding: 15px; color: #999; font-size: 12px;">${EMAIL_SENDER_NAME} - Gestion Scolaire &copy; ${new Date().getFullYear()}</div>
            </div>`
        }

        return this.sendMail(mailOptions)
    }

    public sendPdf(email: string, username: string, subject: string, messageHtml: string, pdfPath: string, pdfFilename: string): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject,
            html: messageHtml,
            attachments: [{ filename: pdfFilename, path: pdfPath }]
        }
        return this.sendMail(mailOptions)
    }

    public sendQrCodeEtudiant(email: string, nomComplet: string, qrCode: Buffer): Promise<void> {
        if (!this.transporter) return Promise.reject(new Error('SMTP non configuré'))
        if (!email.trim()) return Promise.reject(new Error("Adresse email de l'étudiant manquante"))

        const caracteresHtml: Record<string, string> = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
        }
        const nomSecurise = nomComplet.replace(/[&<>"']/g, caractere => caracteresHtml[caractere])
        const mailOptions: SendMailOptions = {
            from: this.getFromAddress(),
            to: email,
            encoding: 'UTF-8',
            subject: `${EMAIL_SENDER_NAME}: votre code QR étudiant`,
            html: `<p>Bonjour ${nomSecurise || 'étudiant(e)'},</p>
                <p>Votre première étape d'inscription a été validée. Votre code QR étudiant est joint à ce message.</p>
                <p>Présentez-le à la pointeuse pour enregistrer vos passages.</p>
                <p>Cordialement,<br>${EMAIL_SENDER_NAME}</p>`,
            attachments: [{
                filename: 'code-qr-etudiant.png',
                content: qrCode,
                contentType: 'image/png',
            }],
        }
        return this.sendMail(mailOptions)
    }

    private getEmailTemplate(template?: EmailTemplateType): string {
        const content = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd"><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Email template</title><meta name="viewport" content="width=device-width, initial-scale=1.0" /><meta http-equiv="Content-Type" content="text/html; charset=UTF-8" /><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><style>body, body *:not(html):not(style):not(br):not(tr):not(code){ box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol'; position: relative;} body{ -webkit-text-size-adjust: none; background-color: #ffffff; color: #718096; height: 100%; line-height: 1.4; margin: 0; padding: 0; width: 100% !important;} p, ul, ol, blockquote{ line-height: 1.4; text-align: left;} a{ color: #3869d4;} a img{ border: none;} h1{ color: #3d4852; font-size: 18px; font-weight: bold; margin-top: 0; text-align: left;} h2{ font-size: 16px; font-weight: bold; margin-top: 0; text-align: left;} h3{ font-size: 14px; font-weight: bold; margin-top: 0; text-align: left;} p{ font-size: 16px; line-height: 1.5em; margin-top: 0; text-align: left;} p.sub{ font-size: 12px;} img{ max-width: 100%;} .wrapper{ -premailer-cellpadding: 0; -premailer-cellspacing: 0; -premailer-width: 100%; background-color: #edf2f7; margin: 0; padding: 0; width: 100%;} .content{ -premailer-cellpadding: 0; -premailer-cellspacing: 0; -premailer-width: 100%; margin: 0; padding: 0; width: 100%;} .header{ padding: 25px 0; text-align: center;} .header a{ color: #3d4852; font-size: 19px; font-weight: bold; text-decoration: none;} .logo{ height: 80px; max-height: 80px; width: auto;} .body{ -premailer-cellpadding: 0; -premailer-cellspacing: 0; -premailer-width: 100%; background-color: #edf2f7; border-bottom: 1px solid #edf2f7; border-top: 1px solid #edf2f7; margin: 0; padding: 0; width: 100%;} .inner-body{ background-color: #ffffff; border-color: #e8e5ef; border-radius: 2px; border-width: 1px; box-shadow: 0 2px 0 rgba(0,0,150,0.025), 2px 4px 0 rgba(0,0,150,0.015); margin: 0 auto; padding: 0; width: 570px;} .body-copy{ font-size: 14px;} .content-cell{ padding: 32px;} .footer{ color: #b0adc5; font-size: 12px; line-height: 1.5; margin-top: 0; text-align: center;} .footer a{ color: #b0adc5; text-decoration: underline;} .btn{ box-sizing: border-box; width: 100%;} .btn>tbody>tr>td{ padding-bottom: 16px;} .btn table{ width: auto;} .btn table td{ background-color: #ffffff; border-radius: 5px; text-align: center;} .btn a{ background-color: #3869d4; border: solid 1px #3869d4; border-radius: 5px; box-sizing: border-box; color: #ffffff; cursor: pointer; display: inline-block; font-size: 14px; font-weight: bold; margin: 0; padding: 12px 24px; text-decoration: none; text-transform: capitalize;}</style></head><body><table class="wrapper" width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center"><table class="content" width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td class="header"><a href="https://easyecole.com" style="color: #3d4852; font-size: 19px; font-weight: bold; text-decoration: none;">Easy Ecole</a></td></tr><tr><td class="body" width="100%" cellpadding="0" cellspacing="0"><table class="inner-body" align="center" width="570" cellpadding="0" cellspacing="0" role="presentation"><tr><td class="content-cell"><div class="body-copy"><p style="font-size: 14px;">Bonjour <b>${template?.fullname || ''}</b>,</p>${template ? `<p>${template.paragraph1}</p><table class="btn" align="center" width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center"><table width="auto" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color: #3869d4; border-radius: 5px; text-align: center;"><a href="${template.buttonLink}" style="background-color: #3869d4; border: solid 1px #3869d4; border-radius: 5px; box-sizing: border-box; color: #ffffff; cursor: pointer; display: inline-block; font-size: 14px; font-weight: bold; margin: 0; padding: 12px 24px; text-decoration: none; text-transform: capitalize;">${template.button}</a></td></tr></table></td></tr></table><p>${template.paragraph2}</p><p><a href="${template.link}">${template.link}</a></p>` : ''}<p>Coridialement,<br>L'équipe Easy Ecole</p></div></td></tr></table></td></tr><tr><td class="footer"><p>&copy; ${new Date().getFullYear()} Easy Ecole. Tous droits r&eacute;serv&eacute;s.</p></td></tr></table></td></tr></table></body></html>`
        return content
    }
}