// Email normalization (spec R-05, normalization steps only; validity comes with scenarios 13 to 21).

const EDGE_UNICODE_SPACES = /^\p{Zs}+|\p{Zs}+$/gu;

/** R-05 (1)–(3): NFC, no Unicode spaces at either end, lowercase. Pure. */
export function normalizeEmail(raw: string): string {
  return raw.normalize("NFC").replace(EDGE_UNICODE_SPACES, "").toLowerCase();
}
