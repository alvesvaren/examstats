/**
 * Handwriting for the wrapped page's red pen, as strokes on a 40 by 60 grid with the baseline at 58. The page draws them
 * one by one, and `api/og.tsx` draws them in the link preview image, so this file uses no imports.
 */
export const GLYPH_WIDTH = 40;
export const GLYPH_HEIGHT = 60;

/** Each string is one stroke of the pen. */
export const PEN_GLYPHS = {
  "0": ["M23 5C9 4 4 21 5 35c1 15 15 27 25 13 9-13 8-41-8-44"],
  "1": ["M9 17c6-3 11-8 14-14-1 18-3 36-3 54"],
  "2": ["M7 17C9 3 31 0 32 14 33 28 14 40 4 55c11-4 22-2 33-3"],
  "3": ["M8 8c10-7 26-3 22 9-3 9-11 11-17 11 13-2 23 5 20 17C29 58 12 59 4 50"],
  "4": ["M23 3C17 15 10 26 3 37c12-2 23-1 35-2", "M27 19c0 13-1 26-2 39"],
  "5": ["M12 6c-1 7-2 13-4 20 12-6 27-1 26 14C32 57 13 60 4 51", "M12 6c7 0 14 0 22-2"],
  "6": ["M29 3C14 11 5 27 6 42c1 15 20 18 26 4 4-13-13-20-25-6"],
  "7": ["M5 8c10 0 20-1 31-3C28 22 20 39 15 58", "M12 32c6-1 12-1 19-2"],
  "8": ["M31 12C27 1 8 3 9 15c2 13 26 14 24 30-2 15-27 14-26-1C8 31 30 27 31 12"],
  "9": ["M31 15C27 2 7 5 7 19c1 14 20 12 24-3 1 15-3 29-9 42"],
  U: ["M6 4C4 21 3 39 10 49c8 10 21 5 23-9 2-12 1-24 1-37"],
  p: ["M11 27c0 13-1 26-2 41", "M10 35c7-13 23-11 22 2-1 12-15 14-22 6"],
  "+": ["M20 20c0 10-1 20-1 30", "M5 36c10-1 20-1 30-2"],
  "?": ["M8 14C10 1 32 1 31 15 30 26 18 27 19 42", "M19 54c0 1 0 2 1 3"],
} as const satisfies Record<string, readonly string[]>;

export type PenGlyph = keyof typeof PEN_GLYPHS;

export const isPenGlyph = (character: string): character is PenGlyph => character in PEN_GLYPHS;

/** Loops drawn in one go, whose end runs past its start: a round one on a 100 by 100 grid, and one for a few words. */
export const PEN_LOOPS = {
  round: { width: 100, height: 100, path: "M66 8C38-1 6 18 4 48c-2 28 22 48 50 47 26-1 45-21 43-47C95 22 74 3 44 6" },
  wide: { width: 200, height: 60, path: "M150 6C90-3 8 4 4 30c-3 22 60 28 108 26 50-2 86-12 84-30C194 8 130 1 70 6" },
} as const;
