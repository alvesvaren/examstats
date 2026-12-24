import type { ComponentProps } from "react";
import { cn } from "cn";
import { PICKED_TOGGLE } from "@/components/toggle-style";
import { ToggleGroupItem } from "@/components/ui/toggle-group";

/** A `ToggleGroupItem` that shows clearly when it is picked. */
export function ToggleItem({ className, ...props }: ComponentProps<typeof ToggleGroupItem>) {
  return <ToggleGroupItem className={cn(PICKED_TOGGLE, className)} {...props} />;
}

/** A quieter word or number inside a toggle, readable on a picked one too. */
export function ToggleDetail({ children }: { children: string }) {
  return <span className="text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-primary-foreground/70">{children}</span>;
}
