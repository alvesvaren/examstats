import { useEffect, useEffectEvent, useState } from "react";

export interface SearchText {
  /** What the field shows. */
  text: string;
  /** The URL's search that the field last took account of. */
  seen: string;
  /** What the field has sent to the URL and not yet seen there, oldest first. */
  sent: readonly string[];
}

/** The field after the URL's search changes: as typed when the change is the field's own, else what the URL says. */
export function followUrl({ text, sent }: SearchText, url: string): SearchText {
  const own = sent.indexOf(url);
  return own === -1 ? { text: url, seen: url, sent: [] } : { text, seen: url, sent: sent.slice(own + 1) };
}

/**
 * The text of a search field that lives in the URL. Typing shows at once, and reaches the URL through `onSend` once it
 * pauses for `delay` ms, or when `send` is called, which resolves once it is there. The field follows the URL when Back or a link changes it.
 */
export function useSearchText(url: string, onSend: (text: string) => Promise<void>, delay: number) {
  const [field, setField] = useState<SearchText>({ text: url, seen: url, sent: [] });
  if (field.seen !== url) setField(followUrl(field, url));

  const { text } = field;
  const send = async () => {
    if (text === url) return;
    setField((previous) => ({ ...previous, sent: [...previous.sent, text] }));
    await onSend(text);
  };
  const sendAfterPause = useEffectEvent(() => void send());
  useEffect(() => {
    if (text === url) return;
    const timer = setTimeout(sendAfterPause, delay);
    return () => clearTimeout(timer);
  }, [text, url, delay]);

  return { text, setText: (next: string) => setField((previous) => ({ ...previous, text: next })), send };
}
