import { useSyncExternalStore } from "react";

/** Whether a CSS media query matches, updated when it changes. */
export function useMediaQuery(query: string) {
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

/** Whether the screen is at least as wide as Tailwind's `lg`. */
export const useIsWide = () => useMediaQuery("(width >= 64rem)");
