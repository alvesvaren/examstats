import { Toggle as TogglePrimitive, ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import { createContext, use, type ComponentProps } from "react";
import { cn } from "cn";

/** Fills a picked outline toggle with the primary colour. The border on the right keeps picked neighbours apart. */
const TOGGLE_VARIANTS = {
  default: "bg-transparent",
  outline:
    "border border-input bg-transparent hover:bg-muted data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/85 data-[state=on]:not-last:border-r-primary-foreground/30",
};

const TOGGLE_SIZES = {
  default: "h-8 min-w-8 px-2.5",
  sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5",
};

const TOGGLE_BASE =
  "group/toggle inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-all outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-muted data-[state=on]:bg-muted [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

type Variant = keyof typeof TOGGLE_VARIANTS;
type Size = keyof typeof TOGGLE_SIZES;

const ToggleGroupContext = createContext<{ variant: Variant; size: Size; joined: boolean }>({
  variant: "default",
  size: "default",
  joined: false,
});

export function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<typeof TogglePrimitive.Root> & { variant?: Variant; size?: Size }) {
  return <TogglePrimitive.Root className={cn(TOGGLE_BASE, TOGGLE_VARIANTS[variant], TOGGLE_SIZES[size], className)} {...props} />;
}

export function ToggleGroup({
  className,
  variant = "default",
  size = "default",
  joined = false,
  children,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Root> & { variant?: Variant; size?: Size; joined?: boolean }) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn("flex w-fit items-center rounded-lg", joined ? "gap-0" : "gap-2", className)}
      {...props}
    >
      <ToggleGroupContext value={{ variant, size, joined }}>{children}</ToggleGroupContext>
    </ToggleGroupPrimitive.Root>
  );
}

export function ToggleItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const { variant, size, joined } = use(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        TOGGLE_BASE,
        TOGGLE_VARIANTS[variant],
        TOGGLE_SIZES[size],
        "shrink-0 focus:z-10 focus-visible:z-10",
        joined && "rounded-none px-2 first:rounded-l-lg last:rounded-r-lg",
        joined && variant === "outline" && "border-l-0 first:border-l",
        className,
      )}
      {...props}
    />
  );
}

/** A quieter word or number inside a toggle, readable on a picked one too. */
export function ToggleDetail({ children }: { children: string }) {
  return <span className="text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-primary-foreground/70">{children}</span>;
}
