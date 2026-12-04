import { RolesUtilisateur } from "../../core/enums/RolesUtilisateur";
import { MenuPoleConfig } from "./menu.config";

const POLE_SANTE = "Santé";
const GROUPE_EVALUATION = "Evaluation & Suivi";

export function getInstitutionAdministrativeMenuGrants(menu: MenuPoleConfig[]): Set<string> {
    const keys = new Set<string>();

    for (const pole of menu) {
        if (pole.allowedRoles && !pole.allowedRoles.includes(RolesUtilisateur.INSTITUTION)) {
            continue;
        }

        for (const group of pole.groups) {
            if (pole.label !== POLE_SANTE && group.label !== GROUPE_EVALUATION) {
                continue;
            }
            if (group.allowedRoles && !group.allowedRoles.includes(RolesUtilisateur.INSTITUTION)) {
                continue;
            }

            for (const item of group.items) {
                if (!item.permissionKey || item.roleRestricted ||
                    (item.allowedRoles && !item.allowedRoles.includes(RolesUtilisateur.INSTITUTION))) {
                    continue;
                }
                keys.add(item.permissionKey);
            }
        }
    }

    return keys;
}
