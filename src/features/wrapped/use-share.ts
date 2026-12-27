import { useState } from "react";

/** Shares through the device's share sheet, or copies the text and link where there is none. */
export function useShare() {
  const [copied, setCopied] = useState(false);
  const share = async (text: string, url: string) => {
    try {
      // Typed as always there, but desktop browsers often lack it.
      const canShare = "share" in (navigator as object);
      if (canShare) return await navigator.share({ text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
    } catch {
      // The visitor closed the share sheet, or the browser refused the clipboard. Either way there is nothing to undo.
    }
  };
  return { share, copied };
}
