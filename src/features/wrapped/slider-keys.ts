import type { KeyboardEvent } from "react";

interface SliderRange {
  value: number;
  min?: number;
  max: number;
  step?: number;
  /** How far the page keys move. */
  page: number;
}

/** Moves a slider with the arrow, page, Home and End keys. Other keys keep what they do. */
export function moveSlider(event: KeyboardEvent, { value, min = 0, max, step = 1, page }: SliderRange, onMove: (value: number) => void) {
  const targets: Partial<Record<string, number>> = {
    ArrowUp: value + step,
    ArrowRight: value + step,
    ArrowDown: value - step,
    ArrowLeft: value - step,
    PageUp: value + page,
    PageDown: value - page,
    Home: min,
    End: max,
  };
  const target = targets[event.key];
  if (target === undefined) return;
  event.preventDefault();
  onMove(Math.min(Math.max(target, min), max));
}
