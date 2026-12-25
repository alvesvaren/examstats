import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from "react";

/** The element's size in whole CSS pixels, kept current as it resizes. 0 until the first measurement. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize({ width: Math.floor(width), height: Math.ceil(height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

/** Measures the survey column header so `--survey-column` is at least as wide as its label (minimum 3rem). */
export function useSurveyColumn() {
  const { ref, width } = useElementSize<HTMLDivElement>();
  const style: CSSProperties & Record<"--survey-column", string> = { "--survey-column": `max(3rem, ${width}px)` };
  return { ref, style };
}

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => matchMedia(query).matches,
  );
}

/** False on touch screens, where a tooltip never opens and one inside a row link would swallow taps. */
export const useCanHover = () => useMediaQuery("(hover: hover)");

/** Whether the screen is narrower than Tailwind's `sm`. */
export const useIsPhone = () => useMediaQuery("(width < 40rem)");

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
