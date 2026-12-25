import type { Language } from "../domain/names.ts";
import { STUDY_PERIODS, type StudyPeriod } from "../domain/programme-plans.ts";

const EMPTY = "–";
const opt = (fmt: Intl.NumberFormat) => (value: number | null) => (value === null ? EMPTY : fmt.format(value));

/** Numbers, dates and lists written the way `locale` writes them. Words around them live in the messages. */
function createFormat(locale: string) {
  const num = (options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options);
  const count = num();
  const change = num({ minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const number = num({ maximumFractionDigits: 2 });
  const credits = num({ maximumFractionDigits: 1 });
  // A date without a time is midnight UTC, which is the day before in time zones west of it.
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" });
  const and = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const or = new Intl.ListFormat(locale, { style: "long", type: "disjunction" });
  const plural = new Intl.PluralRules(locale);

  return {
    percent: opt(num({ style: "percent", maximumFractionDigits: 0 })),
    count: (value: number) => count.format(value),
    grade: opt(num({ minimumFractionDigits: 2, maximumFractionDigits: 2 })),
    score: opt(num({ minimumFractionDigits: 1, maximumFractionDigits: 1 })),
    /** A score's change, with its sign: "+0.4". */
    change: (value: number) => change.format(value),
    number: (value: number) => number.format(value),
    credits: (value: number) => credits.format(value),
    day: (isoDate: string) => day.format(new Date(isoDate)),
    month: (isoDate: string | null) => (isoDate === null ? EMPTY : month.format(new Date(isoDate))),
    /** A day, month or year, as exact as `isoDate` is: "2026-01-15", "2026-01" or "2026". */
    partialDate: (isoDate: string) => {
      const [, monthPart, dayPart] = isoDate.split("-");
      return dayPart ? day.format(new Date(isoDate)) : monthPart ? month.format(new Date(isoDate)) : isoDate;
    },
    academicYear: (year: number) => `${year}/${String(year + 1).slice(2)}`,
    list: (items: readonly string[]) => and.format(items),
    either: (items: readonly string[]) => or.format(items),
    /** The items and the words between them, such as ", " and " and ", to render the items as links. */
    listParts: (items: readonly string[]) => and.formatToParts(items),
    isOne: (value: number) => plural.select(value) === "one",
  };
}

export const FORMATS: Record<Language, ReturnType<typeof createFormat>> = {
  en: createFormat("en-GB"),
  sv: createFormat("sv-SE"),
};

/**
 * Writes study periods with `labels`: "LP1", "LP3–LP4" for a course that runs over neighbouring study periods, or
 * "LP1, LP3" for one that skips some.
 */
export const periodsWith = (labels: Record<StudyPeriod, string>) => (periods: readonly StudyPeriod[]) => {
  const [first = "Other", ...rest] = periods;
  const last = rest.at(-1);
  if (!last) return labels[first];
  const start = STUDY_PERIODS.indexOf(first);
  const neighbouring = periods.every((p, i) => STUDY_PERIODS.indexOf(p) === start + i);
  return neighbouring ? `${labels[first]}–${labels[last]}` : periods.map((p) => labels[p]).join(", ");
};
