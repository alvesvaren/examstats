import { QueryClient, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { toCatalog } from "@/domain/catalog";
import { publishedEligibilitySchema } from "@/domain/eligibility";
import type { Language } from "@/domain/names";
import { planInLanguage, publishedPlanSchema } from "@/domain/programme-plans";
import { courseDetailSchema, snapshotSchema } from "@/domain/snapshot";

const DATA_URL = `${import.meta.env.BASE_URL}data`;

async function getJson<T>(url: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  return schema.parse(await response.json());
}

/** The snapshot only changes when the site is rebuilt, so cached data never goes stale. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });

export const snapshotQuery = queryOptions({
  queryKey: ["snapshot"],
  queryFn: ({ signal }) => getJson(`${DATA_URL}/index.json`, snapshotSchema, signal),
});

/** One query per language so each keeps a stable `select`, which caches its result per snapshot. */
const catalogQueries: Record<Language, ReturnType<typeof makeCatalogQuery>> = {
  en: makeCatalogQuery("en"),
  sv: makeCatalogQuery("sv"),
};
function makeCatalogQuery(language: Language) {
  return queryOptions({ ...snapshotQuery, select: (snapshot) => toCatalog(snapshot, language) });
}
export const catalogQuery = (language: Language) => catalogQueries[language];

export const eligibilityQuery = queryOptions({
  queryKey: ["eligibility"],
  queryFn: ({ signal }) => getJson(`${DATA_URL}/eligibility.json`, publishedEligibilitySchema, signal),
});

export const courseQuery = (code: string) =>
  queryOptions({
    queryKey: ["course", code],
    queryFn: ({ signal }) => getJson(`${DATA_URL}/courses/${encodeURIComponent(code)}.json`, courseDetailSchema, signal),
  });

const makePlansQuery = (language: Language, start: number) =>
  queryOptions({
    queryKey: ["plans", start],
    queryFn: ({ signal }) => getJson(`${DATA_URL}/plans/${start}.json`, z.array(publishedPlanSchema), signal),
    select: (plans) => plans.map((plan) => planInLanguage(plan, language)),
  });

const plansQueries = new Map<string, ReturnType<typeof makePlansQuery>>();

/** Programme plans for a cohort start year, cached per `(language, start)` to preserve `select` identity. */
export function plansQuery(language: Language, start: number) {
  const key = `${language}.${start}`;
  let query = plansQueries.get(key);
  if (!query) plansQueries.set(key, (query = makePlansQuery(language, start)));
  return query;
}
