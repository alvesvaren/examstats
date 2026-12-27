import type { ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { HeadContent, Link, Outlet, useLocation, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowUpIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import { GradeChip } from "@/components/grade";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { catalogQuery } from "@/data/queries";
import { LANGUAGES, languageSchema } from "@/domain/names";
import { WRAPPED_YEAR } from "@/domain/wrapped";
import { setLanguage, useLanguage } from "@/hooks/use-language";
import { useMessages } from "@/hooks/use-messages";
import { usePlannerMemory } from "@/hooks/use-planner-memory";
import { useScrolledPast } from "@/hooks/use-scrolled-past";
import { useTheme } from "@/hooks/use-theme";
import { isTheme, THEMES } from "@/lib/theme";

const LOGO_GRADES = ["U", "3", "4", "5"] as const;
const SKELETON_ROWS = 12;
/** How far down the page, in pixels, the button back to the top appears. */
const SCROLL_TOP_OFFSET = 600;

const THEME_ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon };

/** Picks light, dark or the device's theme. The button shows the theme in use. */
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

/** Picks the language of the whole site, course and programme names included. */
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
    <ToggleGroup type="single" size="sm" spacing={0} value={language} onValueChange={choose} aria-label={t.layout.language}>
      {LANGUAGES.map((l) => (
        <ToggleGroupItem
          key={l}
          value={l}
          className="min-w-0 px-1.5 text-xs text-muted-foreground uppercase data-[state=on]:text-foreground"
        >
          {l}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const scrollUp = () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });

/** Shows once the page has scrolled a way down. Hidden, it stays in place but out of sight and out of the tab order. */
function ScrollToTop() {
  const visible = useScrolledPast(SCROLL_TOP_OFFSET);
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

/** A link to a part of the site in the header, shaded while the reader is in that part. */
const sectionClass = (active: boolean) => cn("px-1.5 sm:px-2.5", active ? "bg-muted" : "text-muted-foreground");

export function AppLayout() {
  // The planner link goes back to the programme and year last planned on this device.
  const { memory } = usePlannerMemory();
  // Every other page belongs to the courses.
  const onPlanner = useLocation({ select: ({ pathname }) => pathname.startsWith("/planner") });
  const language = useLanguage();
  const { data: catalog } = useQuery(catalogQuery(language));
  const t = useMessages();
  const surveysFetched = catalog ? t.layout.fetchedOn(t.format.day(catalog.evaluationsFetchedAt)) : undefined;
  return (
    <div className="mx-auto flex min-h-svh max-w-6xl flex-col px-4">
      <HeadContent />
      {/* The narrowest screens have no room for all of it on one line. */}
      <header className="flex flex-wrap items-center justify-between gap-2 py-4">
        <div className="flex items-center gap-2 sm:gap-6">
          <Link to="/" className="flex items-center gap-2.5 font-medium">
            <span className="flex gap-0.5" aria-hidden>
              {LOGO_GRADES.map((grade) => (
                <GradeChip key={grade} grade={grade} />
              ))}
            </span>
            {/* Narrow screens have room for the logo alone. The name still labels the link. */}
            <span className="sr-only md:not-sr-only">{t.layout.siteHeading}</span>
          </Link>
          <nav className="flex items-center sm:gap-1">
            <Button variant="ghost" size="sm" className={sectionClass(!onPlanner)} asChild>
              <Link to="/" activeOptions={{ exact: true, includeSearch: false }}>
                {t.layout.courses}
              </Link>
            </Button>
            <Button variant="ghost" size="sm" className={sectionClass(onPlanner)} asChild>
              <Link to="/planner" search={memory.last ?? {}} activeOptions={{ includeSearch: false }}>
                <span className="sm:hidden">{t.layout.planner}</span>
                <span className="hidden sm:inline">{t.layout.plannerHeading}</span>
              </Link>
            </Button>
          </nav>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <LanguageSwitcher />
          <ThemePicker />
        </div>
      </header>
      <main className="flex-1 pb-16">
        <Outlet />
      </main>
      <footer className="flex flex-col gap-2 border-t py-6 text-sm text-muted-foreground">
        <p>
          {t.layout.dataFrom} <FooterLink href="https://stats.ftek.se">stats.ftek.se</FooterLink>,{" "}
          <FooterLink href="https://www.chalmers.se">chalmers.se</FooterLink> {t.layout.and}{" "}
          {surveysFetched ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <FooterLink href={t.chalmers.surveys}>{t.layout.surveys}</FooterLink>
              </TooltipTrigger>
              <TooltipContent>{surveysFetched}</TooltipContent>
            </Tooltip>
          ) : (
            <FooterLink href={t.chalmers.surveys}>{t.layout.surveys}</FooterLink>
          )}
          . {t.layout.examsFrom} Canvas, <FooterLink href="https://ftek.se">ftek.se</FooterLink>,{" "}
          <FooterLink href="https://chalmerstenta.se">chalmerstenta.se</FooterLink>, {t.layout.examContributors}.
        </p>
        <p>
          <FooterLink href="https://github.com/alvesvaren/examstats">GitHub</FooterLink> ·{" "}
          <Link to="/wrapped/2026" className={FOOTER_LINK}>
            {t.wrapped.footer(WRAPPED_YEAR)}
          </Link>
        </p>
      </footer>
      <ScrollToTop />
    </div>
  );
}

const FOOTER_LINK = "underline underline-offset-4 hover:text-foreground";

function FooterLink({ className, ...props }: ComponentProps<"a">) {
  return <a className={cn(FOOTER_LINK, className)} {...props} />;
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3 pt-2">
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

export function ErrorState({ error, reset }: ErrorComponentProps) {
  const t = useMessages();
  return (
    <div className="flex flex-col items-start gap-3 py-16">
      <h1 className="text-xl font-semibold">{t.layout.loadError}</h1>
      <p className="text-muted-foreground">{error instanceof Error ? error.message : t.layout.somethingWrong}</p>
      <Button variant="outline" onClick={reset}>
        {t.layout.tryAgain}
      </Button>
    </div>
  );
}

function NotFoundState({ message }: { message: string }) {
  const t = useMessages();
  return (
    <div className="flex flex-col items-start gap-3 py-16">
      <h1 className="text-xl font-semibold">{message}</h1>
      <Button variant="outline" asChild>
        <Link to="/">{t.allCourses}</Link>
      </Button>
    </div>
  );
}

export function PageNotFound() {
  const t = useMessages();
  return <NotFoundState message={t.layout.noSuchPage} />;
}

export function CourseNotFound() {
  const t = useMessages();
  return <NotFoundState message={t.layout.noSuchCourse} />;
}
