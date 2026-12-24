import { getRouteApi } from "@tanstack/react-router";

const route = getRouteApi("/");
/** The course list's filters and order, as the URL holds them. */
export type ListSearch = ReturnType<typeof route.useSearch>;

/** What the list can be scoped to. Links to a scope keep the reader's other filters and order. */
type Scope = { programme: string } | { examiner: string };

/** The search params that show the courses of a programme or an examiner, in place of the search that found it. */
export const inScopeOf =
  (scope: Scope) =>
  (previous: ListSearch): ListSearch => ({ ...previous, q: undefined, programme: undefined, examiner: undefined, ...scope });
