import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { RolesUtilisateur } from '../enums/RolesUtilisateur'
import { JWT_SECRET } from '../config/jwt'
import { Utilisateur } from '../../modules/auth/models/Utilisateur'
import { Etablissement } from '../../modules/etablissement/models/Etablissement'
import { SiteUtilisateur } from '../../modules/auth/models/SiteUtilisateur'
import { getAuthCookie, isTrustedCookieRequest } from '../helpers/AuthCookie'

export function createAuthenticate(options: { ignoreActiveSite?: boolean } = {}) {
    return async (req: Request, res: Response, next: Function) => {
        if (req.method === 'OPTIONS') {
            return next()
        }
        let accessToken: string | null = null;
        let cookieAuthenticated = false
        if (req.headers['authorization']) {
            accessToken = req.headers.authorization.split(' ')[1];
        } else {
            accessToken = getAuthCookie(req)
            cookieAuthenticated = accessToken !== null
        }
        if (cookieAuthenticated && !isTrustedCookieRequest(req)) {
            return res.status(403).json({ success: false, message: 'Origine non autorisée pour cette session' })
        }
        if (!accessToken) {
            return res.status(401).json({ success: false, message: 'No access token provided' })
        }

        try {
            const decoded = jwt.verify(accessToken, JWT_SECRET) as unknown as EncodePayload
            if ((decoded as any).kind === 'external_application') {
                return res.status(403).json({ success: false, message: 'Un jeton partenaire ne peut pas accéder aux routes utilisateurs' })
            }
            const user = await Utilisateur.findByPk(decoded.id, { attributes: ['tokenVersion', 'compteActif'] })
            if (!user || user.tokenVersion !== decoded.tokenVersion) {
                return res.status(401).json({ success: false, message: 'Token invalide (session expirée)' })
            }
            if (user.compteActif === false) {
                return res.status(403).json({ success: false, message: 'Ce compte est désactivé' })
            }
            req.utilisateurId = decoded.id;
            req.utilisateurIdentifiant = decoded.identifiant;
            req.utilisateurEmail = decoded.email;
            req.utilisateurRole = decoded.role;
            req.etablissementId = options.ignoreActiveSite ? null : (decoded as any).etablissementId || null;
            if (req.etablissementId) {
                const site = await Etablissement.findOne({
                    where: { id: req.etablissementId, actif: true },
                    attributes: ['id']
                })
                if (!site) {
                    return res.status(403).json({ success: false, message: "Le site actif est inexistant ou désactivé" })
                }
                if (decoded.role !== RolesUtilisateur.ADMIN) {
                    const affectation = await SiteUtilisateur.findOne({
                        where: { utilisateurId: decoded.id, etablissementId: req.etablissementId },
                        attributes: ['id']
                    })
                    if (!affectation && decoded.role !== RolesUtilisateur.APPRENANT) {
                        return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté au site actif" })
                    }
                    if (!affectation && decoded.role === RolesUtilisateur.APPRENANT) {
                        const autreAffectation = await SiteUtilisateur.findOne({
                            where: { utilisateurId: decoded.id },
                            attributes: ['id']
                        })
                        if (autreAffectation) {
                            return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté au site actif" })
                        }
                    }
                }
            }

            return next()
        } catch (error: any) {
            return res.status(401).json({ success: false, message: error.message })
        }
    }
}

const Authenticate = createAuthenticate()
export const AuthenticateComite = createAuthenticate({ ignoreActiveSite: true })
export default Authenticate

export interface EncodePayload {
    id: number,
    identifiant: string,
    email: string
    role: RolesUtilisateur
    tokenVersion: number
    etablissementId?: number | null
}
