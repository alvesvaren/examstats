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
/** Windows-1252 punctuation that chalmers.se passes on as C1 control characters. */
const WINDOWS_1252: Record<string, string> = { "\u0091": "‘", "\u0092": "’", "\u0093": "“", "\u0094": "”", "\u0096": "–", "\u0097": "—" };
const WINDOWS_1252_CHARS = new RegExp(`[${Object.keys(WINDOWS_1252).join("")}]`, "g");

export const decodeHtml = (html: string) =>
  html
    .replace(/&(#x?[\da-f]+|\w+);/gi, (match, name: string) => {
      if (name[0] !== "#") return ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? match;
      const hex = name[1]?.toLowerCase() === "x";
      return String.fromCodePoint(Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10));
    })
    .replace(WINDOWS_1252_CHARS, (char) => WINDOWS_1252[char] ?? char);

/** Paragraphs of HTML or plain text, one per line or block, with tags dropped and spaces collapsed. */
export const paragraphsOf = (text: string): string[] =>
  decodeHtml(text.replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, "\n").replace(/<[^>]*>/g, ""))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

export const textOf = (html: string) => paragraphsOf(html).join(" ");
