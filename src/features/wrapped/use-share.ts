import { useRef, useState } from "react";

const COPIED_MS = 2500;

/** What came of sharing. `refused` means that the browser neither shared nor copied, so the page has to show the link. */
export type ShareOutcome = "copied" | "refused" | null;

const isCancel = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/** Shares through the device's share sheet, or copies the text and link where there is none or it fails. */
export function useShare() {
  const [outcome, setOutcome] = useState<ShareOutcome>(null);
  const reset = useRef<ReturnType<typeof setTimeout>>(undefined);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setOutcome("copied");
      reset.current = setTimeout(() => setOutcome(null), COPIED_MS);
    } catch {
      setOutcome("refused");
    }
  };
  const share = async (text: string, url: string) => {
    clearTimeout(reset.current);
    // Typed as always there, but desktop browsers often lack it.
    const canShare = "share" in (navigator as object);
    if (!canShare) return copy(`${text} ${url}`);
    try {
      await navigator.share({ text, url });
      setOutcome(null);
    } catch (error) {
      // Closing the share sheet is an answer too.
      if (!isCancel(error)) await copy(`${text} ${url}`);
    }
  };
  return { share, outcome };
}
