// The form in which texts are measured and saved (R-01).

/** Control characters other than tab and line break. Postgres cannot even store the null one. */
const CONTROL = /[^\P{Cc}\t\n]/gu;

/**
 * What is not drawn, or changes the order in which the text is read. A model does read it, so it could carry an order that
 * nobody sees. Only what is part of an emoji stays: its style (FE0F), and what joins it to the next one (200D).
 */
const INVISIBLE =
  /(?!(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}])\uFE0F|(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D(?=\p{Extended_Pictographic}))[\p{Default_Ignorable_Code_Point}\uFFF9-\uFFFB]/gu;

export function withoutInvisible(text: string): string {
  return text.replace(INVISIBLE, "");
}

export function cleanBody(raw: string): string {
  // Browsers send the line breaks of a form as \r\n.
  return withoutInvisible(raw.replace(/\r\n?/g, "\n").replace(CONTROL, "")).normalize("NFC").trim();
}

export function cleanTitle(raw: string): string {
  return cleanBody(raw).replace(/\s+/g, " ");
}
