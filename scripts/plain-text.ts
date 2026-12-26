const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  aring: "å",
  auml: "ä",
  ouml: "ö",
  Aring: "Å",
  Auml: "Ä",
  Ouml: "Ö",
  eacute: "é",
  ndash: "–",
};
/** Windows-1252 punctuation that chalmers.se passes on as the C1 control characters of the same codes. */
const WINDOWS_1252: Record<string, string> = {
  "\u0091": "‘",
  "\u0092": "’",
  "\u0093": "“",
  "\u0094": "”",
  "\u0096": "–",
  "\u0097": "—",
};
const WINDOWS_1252_CHARS = new RegExp(`[${Object.keys(WINDOWS_1252).join("")}]`, "g");

/** Decodes named, decimal, and hex HTML entities in `html`. */
export const decodeHtml = (html: string) =>
  html.replace(/&(#x?[\da-f]+|\w+);/gi, (match, entity: string) => {
    if (entity[0] !== "#") return ENTITIES[entity] ?? ENTITIES[entity.toLowerCase()] ?? match;
    const hex = entity[1]?.toLowerCase() === "x";
    return String.fromCodePoint(Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
  });

/** The paragraphs of a text that may hold HTML, one per line or block, with tags dropped and spaces collapsed. */
export function paragraphsOf(text: string): string[] {
  return decodeHtml(text.replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, "\n").replace(/<[^>]*>/g, ""))
    .replace(WINDOWS_1252_CHARS, (char) => WINDOWS_1252[char] ?? char)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Plain text of an HTML fragment with tags removed and spaces collapsed. */
export const textOf = (html: string) => paragraphsOf(html).join(" ");
