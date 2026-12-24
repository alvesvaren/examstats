import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCanHover } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import type { Messages } from "@/lib/i18n/en";

export type Metric = keyof Messages["metrics"]["help"];

/** The hit area reaches past the small icon, less so to the left, where the label can be a button. */
const TRIGGER =
  "relative rounded-full text-muted-foreground hover:text-foreground aria-expanded:text-foreground after:absolute after:-inset-y-3 after:-right-3 after:-left-1";

/** An info icon that explains a metric on hover and focus, and on tap where nothing can hover. */
export function MetricInfo({ metric, name }: { metric: Metric; name: string }) {
  const t = useMessages();
  const canHover = useCanHover();
  const icon = <InfoIcon className="size-3.5" aria-hidden />;
  const help = t.metrics.help[metric];
  if (!canHover) {
    return (
      <Popover>
        <PopoverTrigger className={TRIGGER} aria-label={t.metrics.about(name)}>
          {icon}
        </PopoverTrigger>
        <PopoverContent collisionPadding={8}>{help}</PopoverContent>
      </Popover>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger className={TRIGGER} aria-label={t.metrics.about(name)}>
        {icon}
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{help}</TooltipContent>
    </Tooltip>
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
