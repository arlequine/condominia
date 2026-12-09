// Divides the text of an article into the parts that are searched separately (R-06).
import { textLength } from "../catalog/normalize.ts";
import { MAX_CHUNK_LENGTH } from "./limits.ts";

/** What separates paragraphs, sentences and words: from the cut that best keeps the meaning to the worst. */
const SEPARATORS = [/\n\s*\n/g, /(?<=[.!?…])\s+/g, /\s+/g];

const fits = (text: string): boolean => textLength(text) <= MAX_CHUNK_LENGTH;

/** The body has no spaces at either end (R-01). */
export function splitIntoChunks(body: string, separators = SEPARATORS): string[] {
  if (fits(body)) return [body];
  const [separator, ...finer] = separators;
  if (separator === undefined) return cutByLength(body);

  // Each group is a slice of the body, so it keeps what separates its pieces.
  const groups: { start: number; end: number }[] = [];
  for (const piece of piecesOf(body, separator)) {
    const last = groups.at(-1);
    if (last !== undefined && fits(body.slice(last.start, piece.end))) last.end = piece.end;
    else groups.push({ ...piece });
  }
  // A group that does not fit is a single piece, which needs a finer cut.
  return groups.flatMap(({ start, end }) => splitIntoChunks(body.slice(start, end), finer));
}

function piecesOf(text: string, separator: RegExp): { start: number; end: number }[] {
  const gaps = [...text.matchAll(separator)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
  const starts = [0, ...gaps.map((gap) => gap.end)];
  const ends = [...gaps.map((gap) => gap.start), text.length];
  return starts.map((start, i) => ({ start, end: ends[i]! }));
}

function cutByLength(text: string): string[] {
  const characters = [...text];
  const count = Math.ceil(characters.length / MAX_CHUNK_LENGTH);
  return Array.from({ length: count }, (_, i) => characters.slice(i * MAX_CHUNK_LENGTH, (i + 1) * MAX_CHUNK_LENGTH).join(""));
}
