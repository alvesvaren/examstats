import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "cn";

const BUTTON_VARIANTS = {
  default: "bg-primary text-primary-foreground hover:bg-primary/80",
  outline:
    "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
  ghost: "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
};

const BUTTON_SIZES = {
  default: "h-8 gap-1.5 px-2.5",
  sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5",
  icon: "size-8",
  "icon-lg": "size-9",
};

export function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTON_VARIANTS; size?: keyof typeof BUTTON_SIZES; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

const BADGE_VARIANTS = {
  secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
  outline: "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
};

export function Badge({
  className,
  variant = "outline",
  asChild = false,
  ...props
}: ComponentProps<"span"> & { variant?: keyof typeof BADGE_VARIANTS; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";
  return (
    <Comp
      className={cn(
        "inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:size-3!",
        BADGE_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

const FIELD_BASE =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-transparent py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed md:text-sm dark:bg-input/30";

/** Native select sized with 16px text on phones, because iOS zooms into focused fields with smaller text. */
export function NativeSelect({ className, ...props }: Omit<ComponentProps<"select">, "size">) {
  return (
    <div className={cn("relative w-fit has-[select:disabled]:opacity-50", className)}>
      <select className={cn(FIELD_BASE, "appearance-none pr-8 pl-2.5 select-none dark:hover:bg-input/50")} {...props} />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground select-none"
        aria-hidden
      />
    </div>
  );
}

export function NativeSelectOption({ className, ...props }: ComponentProps<"option">) {
  return <option className={cn("bg-[Canvas] text-[CanvasText]", className)} {...props} />;
}

export function NativeSelectOptGroup({ className, ...props }: ComponentProps<"optgroup">) {
  return <optgroup className={cn("bg-[Canvas] text-[CanvasText]", className)} {...props} />;
}

/** A search input with a leading icon and 16px text on phones so iOS does not zoom on focus. */
export function SearchField({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <div className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        autoComplete="off"
        spellCheck={false}
        className={cn(FIELD_BASE, "pr-2.5 pl-9 placeholder:text-muted-foreground")}
        {...props}
      />
    </div>
  );
}
