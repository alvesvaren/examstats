import type { CSSProperties } from "react";

/** CSS variables that say when a stroke is drawn, in seconds. */
export const writeAt = (after: number, during: number): CSSProperties & Record<"--write-after" | "--write-for", string> => ({
  "--write-after": `${after.toFixed(2)}s`,
  "--write-for": `${during.toFixed(2)}s`,
});
