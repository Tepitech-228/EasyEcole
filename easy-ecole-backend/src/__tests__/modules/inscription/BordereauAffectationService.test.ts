import { Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";

jest.mock("../../../core/helpers/DatabaseConnection", () => ({
    DatabaseConnection: { getInstance: jest.fn() },
}));
jest.mock("../../../modules/inscription/models/Bordereau", () => ({
    Bordereau: { findAll: jest.fn() },
}));
jest.mock("../../../modules/auth/models/Utilisateur", () => ({
    Utilisateur: { findOne: jest.fn(), findAll: jest.fn() },
}));

import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { BordereauAffectationService, repartirBordereauxEquitablement } from "../../../modules/inscription/services/BordereauAffectationService";

const { Bordereau } = require("../../../modules/inscription/models/Bordereau");
const { Utilisateur } = require("../../../modules/auth/models/Utilisateur");

describe("repartirBordereauxEquitablement", () => {
    it("distributes nine bordereaux into three distinct and balanced queues", () => {
        const bordereaux = Array.from({ length: 9 }, (_, index) => ({
            id: index + 1,
            etablissementId: 1,
        }));
        const agents = [1, 2, 3].map(utilisateurId => ({
            utilisateurId,
            etablissementId: null,
        }));

        const repartition = repartirBordereauxEquitablement(bordereaux, agents);
        const charges = new Map<number, number>();
        for (const affectation of repartition) {
            charges.set(
                affectation.utilisateurId,
                (charges.get(affectation.utilisateurId) ?? 0) + 1,
            );
        }

        expect(repartition).toHaveLength(9);
        expect(new Set(repartition.map(item => item.bordereauId)).size).toBe(9);
        expect([...charges.values()].sort()).toEqual([3, 3, 3]);
    });

    describe("BordereauAffectationService role boundaries", () => {
        beforeEach(() => {
            jest.clearAllMocks();
        });

        it("rejects a user whose account is not eligible for audit assignments", async () => {
            Utilisateur.findOne.mockResolvedValue(null);
            const transaction = jest.fn();
            (DatabaseConnection.getInstance as jest.Mock).mockReturnValue({
                sequelize: { transaction },
            });

            await expect(BordereauAffectationService.actualiserPresenceEtRepartir("audit", 10))
                .rejects.toMatchObject({ statusCode: 403 });

            expect(transaction).not.toHaveBeenCalled();
        });

        it("allocates an audit bordereau only to active audit-role accounts", async () => {
            const transaction = {
                LOCK: { UPDATE: "UPDATE" },
                commit: jest.fn().mockResolvedValue(undefined),
                rollback: jest.fn().mockResolvedValue(undefined),
            };
            const sequelize = {
                transaction: jest.fn().mockResolvedValue(transaction),
                query: jest.fn(async (sql: string) => {
                    if (sql.includes("SELECT `utilisateurId`, `etablissementId`, `derniereActivite`")) {
                        if (sql.includes("FOR UPDATE")) return [];
                        return [
                            { utilisateurId: 10, etablissementId: 3, derniereActivite: new Date() },
                            { utilisateurId: 11, etablissementId: 3, derniereActivite: new Date() },
                        ];
                    }
                    return [];
                }),
            };
            const bordereau = {
                id: 25,
                etablissementId: 3,
                statut: "en_attente",
                auditAssigneAId: null,
                auditAssigneLe: null,
                auditPrisEnChargeLe: null,
                save: jest.fn().mockResolvedValue(undefined),
            };
            (DatabaseConnection.getInstance as jest.Mock).mockReturnValue({ sequelize });
            Utilisateur.findOne.mockResolvedValue({ id: 11 });
            Utilisateur.findAll.mockResolvedValue([{ id: 11 }]);
            Bordereau.findAll.mockResolvedValue([bordereau]);

            await BordereauAffectationService.actualiserPresenceEtRepartir("audit", 11, 3);

            expect(Utilisateur.findAll).toHaveBeenCalledWith(expect.objectContaining({
                where: {
                    id: { [Op.in]: [10, 11] },
                    role: {
                        [Op.in]: [
                            RolesUtilisateur.CABINET_COMPTABLE,
                            RolesUtilisateur.ESA_COMPTA,
                            RolesUtilisateur.ADMIN,
                        ],
                    },
                },
            }));
            expect(bordereau.auditAssigneAId).toBe(11);
            expect(bordereau.save).toHaveBeenCalledWith({ transaction });
            expect(transaction.commit).toHaveBeenCalled();
        });
    });

    it("does not assign a site-specific bordereau to an agent from another site", () => {
        const bordereaux = [
            { id: 1, etablissementId: 10 },
            { id: 2, etablissementId: 20 },
        ];
        const agents = [
            { utilisateurId: 1, etablissementId: 10 },
            { utilisateurId: 2, etablissementId: 20 },
        ];

        expect(repartirBordereauxEquitablement(bordereaux, agents)).toEqual([
            { bordereauId: 1, utilisateurId: 1 },
            { bordereauId: 2, utilisateurId: 2 },
        ]);
    });
});
