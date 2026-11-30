const PRINT_BOTTOM_MARGIN_STYLE = `<style media="print">
.doc-page,
.document-wrapper,
.rcu-container {
  padding-bottom: 50mm !important;
}
</style>
`;

export function applyTemplatePrintBottomMargin(html: string): string {
  const lowerHtml = html.toLowerCase();
  const closingHeadIndex = lowerHtml.lastIndexOf("</head>");

  if (closingHeadIndex !== -1) {
    return `${html.slice(0, closingHeadIndex)}${PRINT_BOTTOM_MARGIN_STYLE}${html.slice(closingHeadIndex)}`;
  }

  const closingStyleIndex = lowerHtml.lastIndexOf("</style>");
  if (closingStyleIndex !== -1) {
    const insertionIndex = closingStyleIndex + "</style>".length;
    return `${html.slice(0, insertionIndex)}${PRINT_BOTTOM_MARGIN_STYLE}${html.slice(insertionIndex)}`;
  }

  const closingBodyIndex = lowerHtml.lastIndexOf("</body>");
  if (closingBodyIndex !== -1) {
    return `${html.slice(0, closingBodyIndex)}${PRINT_BOTTOM_MARGIN_STYLE}${html.slice(closingBodyIndex)}`;
  }

  return `${html}${PRINT_BOTTOM_MARGIN_STYLE}`;
}
