import { cn } from "cn";
import { GLYPH_HEIGHT, GLYPH_WIDTH, isPenGlyph, PEN_GLYPHS, PEN_LOOPS } from "@/lib/pen-strokes";
import { writeAt } from "./write-at";

const SECONDS_PER_STROKE = 0.16;

interface PenTextProps {
  /** Digits, grades and the other characters of `PEN_GLYPHS`. A space leaves a gap. */
  text: string;
  /** Seconds before the pen starts. */
  after?: number;
  className?: string;
}

/** Text in the marker's handwriting, written one stroke at a time. Decorative, so the text needs a readable copy nearby. */
export function PenText({ text, after = 0, className }: PenTextProps) {
  const strokes = text
    .split("")
    .flatMap((character, column) => (isPenGlyph(character) ? PEN_GLYPHS[character].map((path) => ({ path, column })) : []));
  return (
    <svg
      aria-hidden
      viewBox={`-3 -3 ${text.length * GLYPH_WIDTH + 6} ${GLYPH_HEIGHT + 12}`}
      className={cn("h-8 w-auto overflow-visible text-(--pen)", className)}
    >
      {strokes.map(({ path, column }, i) => (
        <path
          key={i}
          d={path}
          pathLength={1}
          strokeWidth={5}
          transform={`translate(${column * GLYPH_WIDTH} 0)`}
          className="wrapped-stroke"
          style={writeAt(after + i * SECONDS_PER_STROKE, SECONDS_PER_STROKE)}
        />
      ))}
    </svg>
  );
}

interface PenLoopProps {
  shape?: keyof typeof PEN_LOOPS;
  after?: number;
  /** Width of the stroke on the loop's own grid. A small loop needs a wide one. */
  strokeWidth?: number;
  className?: string;
}

/** A loop in red pen around the nearest positioned parent. */
export function PenLoop({ shape = "round", after = 0, strokeWidth = 3, className }: PenLoopProps) {
  const { width, height, path } = PEN_LOOPS[shape];
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute -inset-1 z-10 size-[calc(100%+0.5rem)] overflow-visible text-(--pen)", className)}
    >
      <path d={path} pathLength={1} strokeWidth={strokeWidth} className="wrapped-stroke" style={writeAt(after, 0.45)} />
    </svg>
  );
}
