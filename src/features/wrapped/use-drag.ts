import { useRef, type PointerEvent } from "react";

/** How far a finger moves, in pixels, before it is a drag and not a tap. */
const TAP_SLOP = 8;

/** Marks a part that a finger can grab and move in any direction. It needs the class `touch-none`. */
export const GRAB = { "data-grab": "" };

const isGrab = ({ target }: PointerEvent) => target instanceof Element && target.closest("[data-grab]") !== null;

/**
 * Follows a pointer over an answer that fills most of a phone's screen, and that the page must still scroll from. A
 * finger counts when it taps, moves sideways or starts on a `GRAB` part, so a swipe up or down changes nothing. A mouse
 * always counts. The element needs the class `touch-pan-y`, which lets the browser take the swipes that scroll.
 */
export function useDrag(onDrag: (event: PointerEvent<HTMLElement>, isStart: boolean) => void) {
  const pointer = useRef<{ x: number; y: number; follows: boolean } | null>(null);
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const follows = event.pointerType === "mouse" || isGrab(event);
      pointer.current = { x: event.clientX, y: event.clientY, follows };
      event.currentTarget.setPointerCapture(event.pointerId);
      if (follows) onDrag(event, true);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const from = pointer.current;
      if (!from) return;
      if (from.follows) return onDrag(event, false);
      const sideways = Math.abs(event.clientX - from.x);
      if (sideways < TAP_SLOP || sideways < Math.abs(event.clientY - from.y)) return;
      from.follows = true;
      onDrag(event, true);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const from = pointer.current;
      pointer.current = null;
      if (from && !from.follows && Math.hypot(event.clientX - from.x, event.clientY - from.y) < TAP_SLOP) onDrag(event, true);
    },
    onPointerCancel: () => {
      pointer.current = null;
    },
  };
}
