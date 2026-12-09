// The form in which texts are measured and saved (R-01).

/** Control characters other than tab and line break. Postgres cannot even store the null one. */
const CONTROL = /[^\P{Cc}\t\n]/gu;

export function cleanBody(raw: string): string {
  // Browsers send the line breaks of a form as \r\n.
  return raw.replace(/\r\n?/g, "\n").replace(CONTROL, "").normalize("NFC").trim();
}

export function cleanTitle(raw: string): string {
  return cleanBody(raw).replace(/\s+/g, " ");
}
