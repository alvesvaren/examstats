import { useLayoutEffect, useState, type RefObject } from "react";

function showX(box: HTMLElement | null, x: number) {
  if (!box) return;
  const isShown = x >= box.scrollLeft && x <= box.scrollLeft + box.clientWidth;
  if (!isShown) box.scrollLeft = x - box.clientWidth / 2;
}

/** Scrolls a box sideways until it shows `initialX` when it first renders. The returned function does the same for another x. */
export function useScrollToX(ref: RefObject<HTMLElement | null>, initialX: number) {
  const [firstX] = useState(initialX);
  useLayoutEffect(() => showX(ref.current, firstX), [ref, firstX]);
  return (x: number) => showX(ref.current, x);
}
