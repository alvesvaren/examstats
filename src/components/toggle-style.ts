/**
 * Fills a picked toggle with the primary colour, since the generated toggles only shade it, which hardly shows. The line
 * on the right keeps picked neighbours in a group apart.
 */
export const PICKED_TOGGLE =
  "data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/85 data-[state=on]:not-last:border-r-primary-foreground/30";
