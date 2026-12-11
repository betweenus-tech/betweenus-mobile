// Covered stack entries keep their DOM and state during navigation.
exports.activeText = (page, text, options) =>
  page.getByText(text, options).and(page.locator(":not([inert] *)"));
