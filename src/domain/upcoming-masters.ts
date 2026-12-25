import { z } from "zod";
import { normalize, type Names } from "./names.ts";
import {
  allCourses,
  comparePeriods,
  COMPULSORY,
  ELECTIVE,
  THESIS_RULE,
  tracksOf,
  type DatedPlan,
  type PlanChoice,
  type PlanCourse,
  type ProgrammePlan,
  type UpcomingMasters,
} from "./programme-plans.ts";

const REQUIREMENTS = ["compulsory", "compulsoryElective", "elective"] as const;

export const upcomingMastersFileSchema = z.object({
  academicYear: z.string(),
  matrix: z.url(),
  matrixUpdated: z.iso.date(),
  masters: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      courseList: z.url().nullable(),
      accreditations: z.array(
        z.object({ programme: z.string(), degree: z.enum(["engineering", "architect"]), specialisations: z.array(z.string()) }),
      ),
      courses: z
        .array(
          z.object({
            name: z.string(),
            requirement: z.enum(REQUIREMENTS),
            track: z.string().nullable(),
            year: z.int().positive(),
            preliminary: z.boolean(),
          }),
        )
        .nullable(),
    }),
  ),
});
export type UpcomingMastersFile = z.infer<typeof upcomingMastersFileSchema>;

const COMPULSORY_ELECTIVES: PlanChoice = { id: 1, kind: "pick", text: null, minCourses: null, minCredits: null };
const RULES = { compulsory: COMPULSORY, compulsoryElective: ELECTIVE, elective: ELECTIVE } as const;
const namesThesis = (name: string) => /\bthesis\b/i.test(name);

/** Normalizes spelling and punctuation differences between course lists and the catalogue. */
const matchName = (name: string) =>
  normalize(name)
    .replaceAll("&", " and ")
    .replace(/(optimi|visuali|characteri)z/g, "$1s")
    .replaceAll("modeling", "modelling")
    .replaceAll("centered", "centred")
    .replace(/\bai\b/g, "artificial intelligence")
    .replace(/[^a-z0-9]+/g, "");

/** Synthetic code for a pending course; Chalmers codes never contain dashes. */
const pendingCode = (name: string) =>
  `new-${normalize(name)
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

/** Matches a matrix specialisation name to the plan's track name; throws on mismatch so invalid tracks never hide. */
function trackNamed(specialisation: string, plan: ProgrammePlan | undefined) {
  const tracks = plan ? tracksOf(allCourses(plan)) : [];
  const name = matchName(specialisation);
  const same = tracks.find((track) => matchName(track) === name);
  const held = tracks.filter((track) => name.includes(matchName(track)));
  const track = same ?? (held.length === 1 ? held[0] : undefined);
  if (track === undefined) throw new Error(`${plan?.code ?? "A master's programme"} plans no specialisation "${specialisation}"`);
  return track;
}

const UNKNOWN = { credits: 0, periods: [], periodCredits: [], block: null, themes: [], examiners: [], modules: [], seats: null };

/** Builds plans for announced master's programmes by matching listed names to current course rounds. */
export function upcomingMasters(
  file: UpcomingMastersFile,
  current: readonly DatedPlan[],
  courseNames: readonly (Names & { code: string })[],
) {
  const entries = Map.groupBy(
    current.flatMap((plan) => allCourses(plan).map((course) => ({ programme: plan.code, course }))),
    (e) => e.course.code,
  );
  const masterCount = new Map([...entries].map(([code, list]) => [code, list.filter((e) => e.programme.startsWith("MP")).length]));
  const codesByName = Map.groupBy(
    [
      ...courseNames.filter(({ code }) => entries.has(code)).map(({ code, en }) => ({ code, name: en })),
      ...[...entries.values()].map(([e]) => e!.course),
    ],
    (c) => matchName(c.name),
  );
  const codeOf = (name: string) =>
    [...new Set((codesByName.get(matchName(name)) ?? []).map((c) => c.code))].toSorted(
      (a, b) => (masterCount.get(b) ?? 0) - (masterCount.get(a) ?? 0) || a.localeCompare(b),
    )[0];
  const roundsOf = (code: string) =>
    [...new Map((entries.get(code) ?? []).map(({ course }) => [course.periods.join(), course])).values()].toSorted((a, b) =>
      comparePeriods(a.periods, b.periods),
    );
  const currentPlans = new Map(current.map(({ academicYear: _, ...plan }) => [plan.code, plan]));

  const plans: ProgrammePlan[] = [];
  const masters: UpcomingMasters["masters"] = {};
  for (const master of file.masters) {
    if (!master.courses) {
      const plan = currentPlans.get(master.code);
      if (plan) plans.push(plan);
      masters[master.code] = { courseList: null };
      continue;
    }
    plans.push({
      code: master.code,
      name: master.name,
      choices: master.courses.some((c) => c.requirement === "compulsoryElective") ? [COMPULSORY_ELECTIVES] : [],
      requirements: [],
      masters: [],
      prerequisites: [],
      years: [...Map.groupBy(master.courses, (c) => c.year)]
        .toSorted(([a], [b]) => a - b)
        .map(([year, listedCourses]) => ({
          year,
          courses: listedCourses.flatMap((listed): PlanCourse[] => {
            const placement = {
              rule: namesThesis(listed.name) ? THESIS_RULE : RULES[listed.requirement],
              track: listed.track,
              choices: listed.requirement === "compulsoryElective" ? [COMPULSORY_ELECTIVES.id] : [],
              ...(listed.preliminary && { preliminary: true as const }),
            };
            const code = codeOf(listed.name);
            return code
              ? roundsOf(code).map((round) => ({ ...round, ...placement }))
              : [{ code: pendingCode(listed.name), name: listed.name, ...UNKNOWN, ...placement, pending: true }];
          }),
        })),
    });
    masters[master.code] = { courseList: master.courseList };
  }

  const plansByCode = new Map(plans.map((plan) => [plan.code, plan]));
  const accreditations: UpcomingMasters["accreditations"] = {};
  for (const { code, accreditations: rows } of file.masters) {
    for (const { programme, specialisations } of rows) {
      (accreditations[programme] ??= []).push({ code, specialisations: specialisations.map((s) => trackNamed(s, plansByCode.get(code))) });
    }
  }
  return { plans, info: { academicYear: file.academicYear, matrix: file.matrix, accreditations, masters } };
}
