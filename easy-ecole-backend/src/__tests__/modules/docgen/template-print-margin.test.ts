import { applyTemplatePrintBottomMargin } from "../../../modules/docgen/services/DocGenPrintMarginService";

describe("applyTemplatePrintBottomMargin", () => {
  it("adds a 5 cm print margin after the template styles", () => {
    const html = '<!DOCTYPE html><html><head><style>.doc-page { padding: 10mm; }</style></head><body><div class="doc-page"></div></body></html>';

    const result = applyTemplatePrintBottomMargin(html);

    expect(result).toContain("padding-bottom: 50mm !important;");
    expect(result).toContain(".document-wrapper");
    expect(result).toContain(".rcu-container");
    expect(result.indexOf("padding-bottom: 50mm")).toBeGreaterThan(result.indexOf("</style>"));
    expect(result).toContain('<div class="doc-page"></div>');
  });

  it("supports template fragments with a style element and no head", () => {
    const html = "<style>.doc-page { padding: 10mm; }</style><div class=\"doc-page\"></div>";

    const result = applyTemplatePrintBottomMargin(html);

    expect(result).toContain("padding-bottom: 50mm !important;");
    expect(result).toContain('<div class="doc-page"></div>');
  });
});
