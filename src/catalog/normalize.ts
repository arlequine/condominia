// Text normalization and validation rules (R-02, R-04, R-08, R-09).

const UNICODE_SPACE = /\p{Zs}/gu;
const EDGE_UNICODE_SPACES = /^\p{Zs}+|\p{Zs}+$/gu;

/** R-04 a: Latin letters, digits 0-9, space, "-" and "/". Evaluated on the normalized form. */
// A Latin letter is a letter (\p{L}) whose script is Latin; the lookahead intersects both.
export const ALLOWED_CHARACTER = /(?=\p{Script=Latin})\p{L}|[0-9 \-\/]/u;
// Both are derived from ALLOWED_CHARACTER, so the allow list is written once (§5.4).
const ONLY_ALLOWED = new RegExp(`^(?:${ALLOWED_CHARACTER.source})*$`, "u");
const NOT_ALLOWED_ALL = new RegExp(`(?!${ALLOWED_CHARACTER.source})[\\s\\S]`, "gu");
const STARTS_WITH_LETTER_OR_DIGIT = /^[\p{L}0-9]/u;

/** R-09: the shown form. NFC, no Unicode spaces at either end, nothing else changed. */
export function displayText(raw: string): string {
  return raw.normalize("NFC").replace(EDGE_UNICODE_SPACES, "");
}

/** R-02 steps 1–4: NFC, Unicode spaces to plain space, trim and collapse spaces, uppercase. */
function normalizeBase(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(UNICODE_SPACE, " ")
    .replace(/^ +| +$/g, "")
    .replace(/ {2,}/g, " ")
    .toUpperCase();
}

/** R-08: subdivision names keep zeros and accents. */
export function normalizeName(raw: string): string {
  return normalizeBase(raw);
}

/** R-02: unit labels also drop leading zeros; all zeros becomes "0". */
export function normalizeLabel(raw: string): string {
  return normalizeBase(raw).replace(/^0+(?=.)/, "");
}

/** R-04 c, R-08: length in code points of the normalized form, not UTF-16 units. */
export function textLength(text: string): number {
  return [...text].length;
}

/** R-04 a, R-08: every character is on the allow list. */
export function hasOnlyAllowedCharacters(normalized: string): boolean {
  return ONLY_ALLOWED.test(normalized);
}

/** R-04 b: the normalized label starts with a letter or a digit. */
export function startsWithLetterOrDigit(normalized: string): boolean {
  return STARTS_WITH_LETTER_OR_DIGIT.test(normalized);
}

/** §5.5: the normalized text without the characters that are not allowed. */
export function visibleText(normalized: string): string {
  return normalized.replace(NOT_ALLOWED_ALL, "");
}
