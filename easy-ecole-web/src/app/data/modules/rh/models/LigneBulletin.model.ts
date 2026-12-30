import { RubriquePaie } from './RubriquePaie.model'

export class LigneBulletin {
    declare id?: string
    declare bulletinId?: string
    declare rubriqueId?: string
    declare rubrique?: RubriquePaie
    declare libelle?: string
    declare base?: number
    declare taux?: number
    declare montant?: number
    declare source?: 'base' | 'hs' | 'prestation' | 'retrait' | null
    declare niveauEtudeLibelle?: string
    declare siteId?: number | null
    declare siteNom?: string | null
    declare readonly createdAt?: Date
    declare readonly updatedAt?: Date
}
