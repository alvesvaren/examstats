import { useEffect, useRef } from "react";

/**
 * Scrolls an element just into view once it shows `shown`, when `bringIntoView` asked for that. Without the call, such
 * as when a shared link opens, the page stays where it is.
 */
export function useBringIntoView<T extends HTMLElement>(shown: string | undefined) {
  const ref = useRef<T>(null);
  const asked = useRef<string>(undefined);
  useEffect(() => {
    if (!shown || asked.current !== shown) return;
    asked.current = undefined;
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);
  const bringIntoView = (next: string) => {
    asked.current = next;
  };
  return { ref, bringIntoView };
}
