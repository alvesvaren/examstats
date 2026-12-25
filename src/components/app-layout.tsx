import { useSyncExternalStore, type ReactNode } from "react";
import { getRouteApi, HeadContent, Link, Outlet, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowUpIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import { GradeChip } from "@/components/grade";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Button } from "@/components/ui/primitives";
import { ToggleGroup, ToggleItem } from "@/components/ui/toggle";
import { LANGUAGES, languageSchema } from "@/domain/names";
import { isTheme, setLanguage, THEMES, useLanguage, useMessages, usePlannerMemory, useTheme } from "@/hooks/use-preferences";

const LOGO_GRADES = ["U", "3", "4", "5"] as const;
const SCROLL_TOP_OFFSET = 600;
const THEME_ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon };
const plannerRoute = getRouteApi("/planner");

const subscribeScroll = (onChange: () => void) => {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
};

const scrollUp = () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });

function ThemePicker() {
  const { theme, choose } = useTheme();
  const t = useMessages();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t.layout.theme}>
          <SunIcon className="dark:hidden" />
          <MoonIcon className="hidden dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={theme} onValueChange={(next) => isTheme(next) && choose(next)}>
          {THEMES.map((option) => {
            const Icon = THEME_ICONS[option];
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon aria-hidden />
                {t.layout.themes[option]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LanguageSwitcher() {
  const language = useLanguage();
  const t = useMessages();
  const router = useRouter();
  const choose = (value: string) => {
    const next = languageSchema.safeParse(value);
    // Radix sends an empty value when the picked language is clicked again.
    if (!next.success) return;
    setLanguage(next.data);
    // Route loaders and heads write the page titles, so they run again in the new language.
    void router.invalidate();
  };
  return (
    <ToggleGroup type="single" size="sm" joined value={language} onValueChange={choose} aria-label={t.layout.language}>
      {LANGUAGES.map((l) => (
        <ToggleItem key={l} value={l} className="min-w-0 px-1.5 text-xs text-muted-foreground uppercase data-[state=on]:text-foreground">
          {l}
        </ToggleItem>
      ))}
    </ToggleGroup>
  );
}

/** Shows once the page has scrolled a way down. Hidden, it stays in place but out of sight and out of the tab order. */
function ScrollToTop() {
  const visible = useSyncExternalStore(subscribeScroll, () => window.scrollY > SCROLL_TOP_OFFSET);
  const t = useMessages();
  return (
    <Button
      variant="outline"
      size="icon-lg"
      onClick={scrollUp}
      aria-label={t.layout.backToTop}
      inert={!visible}
      className={cn(
        "fixed right-4 bottom-4 z-40 rounded-full shadow-md transition-opacity md:right-6 md:bottom-6",
        !visible && "opacity-0",
      )}
    >
      <ArrowUpIcon />
    </Button>
  );
}

const FooterLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="underline underline-offset-4 hover:text-foreground">
    {children}
  </a>
);

export function AppLayout() {
  // The planner link goes back to the programme and year last planned on this device.
  const { memory } = usePlannerMemory();
  const t = useMessages();
  return (
    <div className="mx-auto flex min-h-svh max-w-6xl flex-col px-4">
      <HeadContent />
      <header className="flex items-center justify-between py-4">
        <Link to="/" className="flex items-center gap-2.5 font-medium">
          <span className="flex gap-0.5" aria-hidden>
            {LOGO_GRADES.map((grade) => (
              <GradeChip key={grade} grade={grade} />
            ))}
          </span>
          {/* Phones have room for the logo alone. The name still labels the link. */}
          <span className="sr-only sm:not-sr-only">{t.layout.siteHeading}</span>
        </Link>
        <nav className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/planner" search={memory.last ?? {}} activeOptions={{ includeSearch: false }} activeProps={{ className: "bg-muted" }}>
              <span className="sm:hidden">{t.layout.planner}</span>
              <span className="hidden sm:inline">{t.layout.plannerHeading}</span>
            </Link>
          </Button>
          <LanguageSwitcher />
          <ThemePicker />
        </nav>
      </header>
      <main className="flex-1 pb-16">
        <Outlet />
      </main>
      <footer className="flex flex-col gap-2 border-t py-6 text-sm text-muted-foreground">
        <p>
          {t.layout.dataFrom} <FooterLink href="https://stats.ftek.se">stats.ftek.se</FooterLink>,{" "}
          <FooterLink href="https://www.chalmers.se">chalmers.se</FooterLink> {t.layout.and}{" "}
          <FooterLink href={t.chalmers.surveys}>{t.layout.surveys}</FooterLink>
        </p>
        <p>
          <FooterLink href="https://github.com/alvesvaren/examstats">GitHub</FooterLink>
        </p>
      </footer>
      <ScrollToTop />
    </div>
  );
}

const Skeleton = ({ className }: { className: string }) => <div className={cn("animate-pulse rounded-md bg-muted", className)} />;
const bars = (count: number, className: string) => Array.from({ length: count }, (_, i) => <Skeleton key={i} className={className} />);

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3 pt-2">
      <Skeleton className="h-9 w-full" />
      {bars(12, "h-11 w-full")}
    </div>
  );
}

/** Stands in for the planner while it loads: the programme search without a programme in the URL, else the programme's plan. */
export function PlannerSkeleton() {
  if (plannerRoute.useSearch().programme) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-72 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-2">{bars(5, "h-10 w-20")}</div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{bars(4, "h-24 rounded-xl")}</div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-6 w-72 max-w-full" />
      </div>
      <Skeleton className="h-9 w-full" />
      <div className="grid gap-1 sm:grid-cols-2">{bars(6, "h-14")}</div>
    </div>
  );
}

function StatusPage({ title, detail, action }: { title: string; detail?: string; action: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-16">
      <h1 className="text-xl font-semibold">{title}</h1>
      {detail && <p className="text-muted-foreground">{detail}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, reset }: ErrorComponentProps) {
  const t = useMessages();
  return (
    <StatusPage
      title={t.layout.loadError}
      detail={error instanceof Error ? error.message : t.layout.somethingWrong}
      action={
        <Button variant="outline" onClick={reset}>
          {t.layout.tryAgain}
        </Button>
      }
    />
  );
}

const NotFound = ({ message }: { message: string }) => (
  <StatusPage
    title={message}
    action={
      <Button variant="outline" asChild>
        <Link to="/">{useMessages().allCourses}</Link>
      </Button>
    }
  />
);

export const PageNotFound = () => <NotFound message={useMessages().layout.noSuchPage} />;
export const CourseNotFound = () => <NotFound message={useMessages().layout.noSuchCourse} />;
