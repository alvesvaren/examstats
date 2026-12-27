import { createRootRouteWithContext, createRoute, createRouter, lazyRouteComponent, notFound, redirect } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { AppLayout, CourseNotFound, ErrorState, PageNotFound, PageSkeleton } from "@/components/app-layout";
import { courseQuery, eligibilityQuery, plansQuery, queryClient, snapshotQuery, wrappedQuery } from "@/data/queries";
import { SORT_KEYS, toCatalogCourse } from "@/domain/catalog";
import { PAPER_LISTS } from "@/domain/exam-papers";
import { plannerSearchSchema } from "@/domain/planner-state";
import { OTHER_QUESTIONS } from "@/domain/evaluation";
import { cohortOf, STUDY_PERIODS } from "@/domain/programme-plans";
import { WRAPPED_YEAR } from "@/domain/wrapped";
import { MAX_POINTS } from "@/domain/wrapped-exam";
import { getLanguage } from "@/hooks/use-language";
import { getMessages } from "@/hooks/use-messages";
import { CoursePage } from "@/features/course/course-page";
import { CourseListPage } from "@/features/course-list/course-list-page";
import { PlannerPage } from "@/features/planner/planner-page";
import { PlannerSkeleton } from "@/features/planner/planner-skeleton";
import { courseHeading, pageTitle } from "@/lib/page-meta";

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ title: pageTitle(getMessages().layout.siteHeading) }] }),
  component: AppLayout,
});

const opt = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

const listSearchSchema = z.object({
  q: opt(z.string()),
  programme: opt(z.string()),
  /** An examiner's name, as the plans write it. */
  examiner: opt(z.string()),
  /** Study periods this year that listed courses run in. */
  periods: opt(z.array(z.enum(STUDY_PERIODS))),
  /** Only courses with many attempts a year. */
  large: opt(z.boolean()),
  sort: opt(z.enum(SORT_KEYS)),
  dir: opt(z.enum(["asc", "desc"])),
  /** The course survey question the survey column shows, when not the overall impression. */
  survey: opt(z.enum(OTHER_QUESTIONS)),
  ended: opt(z.boolean()),
});

const listRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: listSearchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(snapshotQuery),
  component: CourseListPage,
});

const courseSearchSchema = z.object({
  part: opt(z.int().nonnegative()),
  /** A round key such as "2025-LP3". Coerced because the router reads a bare year as a number. */
  survey: opt(z.coerce.string()),
  /** The day of the exam picked in the timeline. */
  sitting: opt(z.iso.date()),
  /** Which list of the course's papers is open. A course without it, or a link that names none, shows the first one. */
  papers: opt(z.enum(PAPER_LISTS)),
});

const courseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/course/$code",
  validateSearch: courseSearchSchema,
  // Codes are in capitals, but people type links without.
  beforeLoad: ({ params, search }) => {
    const code = params.code.toUpperCase();
    if (code !== params.code) throw redirect({ to: "/course/$code", params: { code }, search, replace: true });
  },
  loader: async ({ context, params }) => {
    const snapshot = await context.queryClient.ensureQueryData(snapshotQuery);
    const course = snapshot.courses.find((c) => c.code === params.code);
    if (!course) throw notFound();
    await context.queryClient.ensureQueryData(courseQuery(params.code));
    return { course: toCatalogCourse(course, getLanguage()) };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: pageTitle(courseHeading(loaderData.course)) }] : [] }),
  notFoundComponent: CourseNotFound,
  component: CoursePage,
});

const plannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/planner",
  validateSearch: plannerSearchSchema,
  loaderDeps: ({ search }) => ({ programme: search.programme, start: search.start }),
  loader: async ({ context, deps }) => {
    const guide = context.queryClient.ensureQueryData(eligibilityQuery);
    const snapshot = await context.queryClient.ensureQueryData(snapshotQuery);
    const { start, masterPlans } = cohortOf(snapshot.plans, deps.programme, deps.start);
    // A start year this device remembers loads in the page instead.
    await Promise.all([guide, ...[start, masterPlans].map((year) => context.queryClient.ensureQueryData(plansQuery(getLanguage(), year)))]);
  },
  head: () => ({ meta: [{ title: pageTitle(getMessages().layout.plannerHeading) }] }),
  component: PlannerPage,
  // The page suspends when a remembered start year needs another plan file.
  pendingComponent: PlannerSkeleton,
});

const wrappedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/wrapped/2026",
  /** The points of whoever shared the link. */
  validateSearch: z.object({ points: opt(z.int().min(0).max(MAX_POINTS)) }),
  loader: ({ context }) => context.queryClient.ensureQueryData(wrappedQuery),
  head: () => ({ meta: [{ title: pageTitle(getMessages().wrapped.title(WRAPPED_YEAR)) }] }),
  component: lazyRouteComponent(() => import("@/features/wrapped/wrapped-page"), "WrappedPage"),
});

/** The newest wrapped year. */
const newestWrappedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/wrapped",
  beforeLoad: () => {
    throw redirect({ to: "/wrapped/2026", replace: true });
  },
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([listRoute, courseRoute, plannerRoute, wrappedRoute, newestWrappedRoute]),
  context: { queryClient },
  basepath: import.meta.env.BASE_URL,
  defaultPreload: "intent",
  // Loaders only read the query cache, and cached data never goes stale, so search changes need no reload.
  defaultStaleTime: Infinity,
  scrollRestoration: true,
  defaultPendingComponent: PageSkeleton,
  defaultErrorComponent: ErrorState,
  defaultNotFoundComponent: PageNotFound,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
