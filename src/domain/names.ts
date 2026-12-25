import { z } from "zod";

/** Names in English and Swedish. Each falls back to the other when Chalmers names only one. */
export const namedSchema = z.object({ name: z.string(), swedishName: z.string() });
export type Named = z.infer<typeof namedSchema>;

const namesSchema = z.object({ en: z.string(), sv: z.string() });
export type Names = z.infer<typeof namesSchema>;

export const namesFileSchema = z.object({
  programmes: z.record(z.string(), namesSchema),
  courses: z.array(namesSchema.extend({ code: z.string(), lastOffered: z.string().nullable() })),
});
export type NamesFile = z.infer<typeof namesFileSchema>;

export const nameOf = (names: Names | undefined, fallback: string): Named => ({
  name: names?.en || fallback,
  swedishName: names?.sv || fallback,
});

export const LANGUAGES = ["en", "sv"] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = (typeof LANGUAGES)[number];

export interface InLanguage {
  name: string;
  otherName: string;
}

/** Lowercase without diacritics, for matching names across accents and case. */
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const words = (query: string) => normalize(query).split(/\s+/).filter(Boolean);
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "sv");

/** The programme's name in the other language, or undefined when both names match. */
export function otherNameOf(names: Readonly<Record<string, InLanguage>>, code: string) {
  const named = names[code];
  return named && normalize(named.otherName) !== normalize(named.name) ? named.otherName : undefined;
}

/** `named` with `name` in `language` and `otherName` in the other. `swedishName` stays Swedish. */
export const inLanguage = <T extends Named>(named: T, language: Language): T & InLanguage =>
  language === "sv" ? { ...named, name: named.swedishName, otherName: named.name } : { ...named, otherName: named.swedishName };
