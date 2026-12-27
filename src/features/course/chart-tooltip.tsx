import type { ReactNode } from "react";
import { cn } from "cn";

/** Near an edge the tooltip anchors to that edge instead of centring on its mark. */
const EDGE_SHARE = 0.2;

interface ChartTooltipProps {
  title: string;
  /** The centre of the mark, relative to the visible part of the chart. */
  center: number;
  viewportWidth: number;
  children: ReactNode;
}

/** What a mark of a chart stands for, above the chart. The chart around it is `relative`. */
export function ChartTooltip({ title, center, viewportWidth, children }: ChartTooltipProps) {
  const share = viewportWidth ? center / viewportWidth : 0;
  const align = share < EDGE_SHARE ? "translate-x-0" : share > 1 - EDGE_SHARE ? "-translate-x-full" : "-translate-x-1/2";
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-full z-30 mb-2 rounded-md border bg-popover px-3 py-2 text-sm whitespace-nowrap text-popover-foreground shadow-md",
        align,
      )}
      style={{ left: center }}
    >
      <div className="font-medium">{title}</div>
      {children}
    </div>
  );
}
