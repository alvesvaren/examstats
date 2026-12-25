import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger, Tip } from "@/components/ui/overlays";
import { useCanHover } from "@/hooks/use-dom";
import { useMessages } from "@/hooks/use-preferences";
import type { Messages } from "@/lib/i18n/messages";

export type Metric = keyof Messages["metrics"]["help"];

/** The hit area reaches past the small icon, less so to the left, where the label can be a button. */
const TRIGGER =
  "relative rounded-full text-muted-foreground hover:text-foreground aria-expanded:text-foreground after:absolute after:-inset-y-3 after:-right-3 after:-left-1";

/** An info icon that explains a metric on hover and focus, and on tap where nothing can hover. */
export function MetricInfo({ metric, name }: { metric: Metric; name: string }) {
  const t = useMessages();
  const canHover = useCanHover();
  const help = t.metrics.help[metric];
  const trigger = (
    <button type="button" className={TRIGGER} aria-label={t.metrics.about(name)}>
      <InfoIcon className="size-3.5" aria-hidden />
    </button>
  );
  if (!canHover) {
    return (
      <Popover>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent collisionPadding={8}>{help}</PopoverContent>
      </Popover>
    );
  }
  return (
    <Tip content={help} className="max-w-64">
      {trigger}
    </Tip>
  );
}

export function MetricLabel({ metric, children }: { metric: Metric; children: ReactNode & string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <MetricInfo metric={metric} name={children.toLowerCase()} />
    </span>
  );
}
