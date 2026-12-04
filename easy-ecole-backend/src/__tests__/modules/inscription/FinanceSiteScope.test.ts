import {
  canAccessFinanceWithoutSite,
  canSelectFinanceSite,
  getFinanceBordereauAccessSiteScopeId,
  getFinanceSiteScopeId,
} from "../../../modules/inscription/services/FinanceSiteScope";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";

describe("FinanceSiteScope", () => {
  it("uses the active site for ESA accounting requests instead of a bordereau's site", () => {
    const request = {
      utilisateurRole: RolesUtilisateur.ESA_COMPTA,
      etablissementId: 10,
    };

    expect(getFinanceSiteScopeId(request, 20)).toBe(10);
    expect(canSelectFinanceSite(request, 10)).toBe(true);
    expect(canSelectFinanceSite(request, 20)).toBe(false);
  });

  it("does not allow ESA accounting to access finance without an active site", () => {
    const request = { utilisateurRole: RolesUtilisateur.ESA_COMPTA };

    expect(getFinanceSiteScopeId(request, 20)).toBeUndefined();
    expect(canAccessFinanceWithoutSite(request)).toBe(false);
    expect(canSelectFinanceSite(request, 20)).toBe(false);
  });

  it("allows administrators to access finance without a site and scopes bordereau details to their site", () => {
    const request = { utilisateurRole: RolesUtilisateur.ADMIN };

    expect(canAccessFinanceWithoutSite(request)).toBe(true);
    expect(getFinanceSiteScopeId(request, 20)).toBe(20);
  });

  it("allows administrators to access bordereaux across sites unless a site is selected", () => {
    expect(getFinanceBordereauAccessSiteScopeId({
      utilisateurRole: RolesUtilisateur.ADMIN,
      etablissementId: 10,
    })).toBeUndefined();
    expect(getFinanceBordereauAccessSiteScopeId({
      utilisateurRole: RolesUtilisateur.ESA_COMPTA,
      etablissementId: 10,
    })).toBe(10);
  });

  it("uses a bordereau's site for administrator processing even when another site is active", () => {
    expect(getFinanceSiteScopeId({
      utilisateurRole: RolesUtilisateur.ADMIN,
      etablissementId: 10,
    }, 20)).toBe(20);
  });
});
