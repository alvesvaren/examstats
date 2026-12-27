/** Moves focus to a heading as it appears, so keyboards and screen readers follow the exam to its next sheet. */
export const focusHeading = (heading: HTMLHeadingElement | null) => heading?.focus({ preventScroll: true });
