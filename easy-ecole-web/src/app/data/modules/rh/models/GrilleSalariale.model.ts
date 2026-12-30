export class GrilleSalariale {
    declare id?: number
    declare categorieId?: number
    declare posteId?: number | null
    declare echelon?: string
    declare salaireMin?: number
    declare salaireMax?: number
    declare anneeVigueur?: number
    declare readonly createdAt?: Date
    declare readonly updatedAt?: Date
}
