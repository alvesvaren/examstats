import { useRef, type MouseEvent } from "react";

/**
 * For a row whose link or button covers it. Cells with a tooltip sit above the link, so the row's `onClick` passes their
 * clicks on to it, with the keys held. Links and buttons of their own keep theirs.
 */
export function useRowLink<T extends HTMLElement>() {
  const linkRef = useRef<T>(null);
  const onClick = ({ currentTarget, target, nativeEvent }: MouseEvent) => {
    // A click in a tooltip also gets here, since React sends events through portals.
    const isOnCell = target instanceof Element && currentTarget.contains(target) && !target.closest("a, button");
    if (isOnCell) linkRef.current?.dispatchEvent(new window.MouseEvent("click", nativeEvent));
  };
  return { linkRef, onClick };
}
