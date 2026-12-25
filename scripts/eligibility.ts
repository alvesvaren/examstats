/**
 * Parses Chalmers' eligibility guide PDF ("Behörighetsguide") into `data/eligibility.json`.
 * Only fixed phrasings parse into rules, and every parsed rule must round-trip back to the guide's exact words.
 */
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";
import {
  guideCorrectionsFileSchema,
  guideCourses,
  type Admission,
  type CourseRule,
  type GuideCorrection,
  type GuideCourse,
  type GuideEntry,
  type GuideMaster,
} from "../src/domain/eligibility.ts";
import { namesFileSchema, normalize } from "../src/domain/names.ts";
import { HEADERS, TIMEOUT_MS } from "./http.ts";
import { readJson, writeJsonLines } from "./io.ts";

const CODE = "[A-Z]{3}\\d{3}";
const STARTS_WITH_CODE = new RegExp(`^${CODE}`);
const PROGRAMME_CODE = /\((T[A-Z]{3,5}[a-z]?)\)/;

export const documentLinks = (html: string, pageUrl: string): string[] =>
  [...new Set(html.match(/\/api\/media\/\?url=https:\/\/webbpublicering360\.portal\.chalmers\.se\/[^"\\\s<>]+/g) ?? [])].map(
    (link) => new URL(link, pageUrl).href,
  );

export function guideYear(pages: readonly string[]): string | null {
  // The title's font drops spaces between words.
  const start = /^Valavmasterprogram.*Behörighetsguide.*läsåret(\d{4})\/\d{2}/.exec((pages[0] ?? "").replace(/\s+/g, ""))?.[1];
  return start ? `${start}/${Number(start) + 1}` : null;
}

const space = (text: string) => text.replace(/\s+/g, " ").trim();
const isPageNumber = (line: string | undefined) => line !== undefined && /^\d+$/.test(line);

export const guideLines = (pages: readonly string[]): string[] =>
  pages.flatMap((page) => {
    const lines = page.split("\n").map(space).filter(Boolean);
    return lines.slice(isPageNumber(lines[0]) ? 1 : 0, isPageNumber(lines.at(-1)) ? -1 : undefined);
  });

const TOC_ENTRY = /^(.+?)\s*\.{3,}\s*\d+$/;
const MASTER_TITLE = /^.+ \((MP[A-Z]{3})\)(?: med specialiseringen: (.+))?$/;

function headingAt(body: readonly string[], title: string, from: number) {
  for (let start = from; start < body.length; start++) {
    let text = body[start]!;
    for (let end = start + 1; title.startsWith(text); end++) {
      if (text === title) return { start, end };
      if (end >= body.length) break;
      text = `${text} ${body[end]}`;
    }
  }
  return null;
}

function sectionsOf(lines: readonly string[]) {
  const titles = lines.flatMap((line) => TOC_ENTRY.exec(line)?.[1] ?? []);
  const body = lines.slice(lines.findLastIndex((line) => TOC_ENTRY.test(line)) + 1);
  let from = 0;
  const headings = titles.flatMap((title) => {
    const master = MASTER_TITLE.exec(title);
    if (!master) return [];
    const at = headingAt(body, title, from);
    if (!at) throw new Error(`The guide has no heading "${title}"`);
    from = at.end;
    return [{ code: master[1]!, specialisation: master[2] ?? null, ...at }];
  });
  if (!headings.length) throw new Error("The guide lists no master's programmes");
  return headings.map(({ code, specialisation, end }, i) => ({
    code,
    specialisation,
    lines: body.slice(end, headings[i + 1]?.start ?? body.length),
  }));
}

const isProgrammeLine = (line: string) => !STARTS_WITH_CODE.test(line) && PROGRAMME_CODE.test(line);
const LINE_START = new RegExp(
  `^(?:${CODE}|Kurskrav:|\\d+ av |Alternativ \\d+:|Sökande från |De särskilda behörighetskraven |Följande program |Rekommendera|\\*\\)|Observera|För sökande |Är programmet |\\(?Anmälan görs |Programmet |Den generella regeln )`,
);

/** Joins lines the PDF wrapped while keeping standalone headings, programme rows, and course rules separate. */
function logicalLines(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    const prev = joined.at(-1);
    const heads = prev?.endsWith(":") && !isProgrammeLine(prev);
    const startsOwn = LINE_START.test(line) || /^samt$/i.test(line) || isProgrammeLine(line);
    if (prev !== undefined && !heads && (/(?: eller|\/)$/.test(prev) || !startsOwn)) joined[joined.length - 1] = `${prev} ${line}`;
    else joined.push(line);
  }
  return joined.map((line) => line.replace(/\/ /g, "/").replace(/ ,/g, ","));
}

const LETTER =
  "Observera att det finns ett krav på att sökande ska ladda upp ett personligt brev\\. Urvalet baseras på det personliga brevet samt en intervju\\.";
const REGS_REF =
  "kapitlet Särskild behörighet till avancerad nivå \\(huvudområde och kurskrav specificerat för varje masterprogram\\) i Antagningsordningen\\.";

type HeadingKind = "same" | "compulsory" | "regulations";
const HEADINGS: readonly (readonly [HeadingKind, RegExp])[] = [
  [
    "same",
    new RegExp(
      `^Sökande från följande program har samma kurskrav(?::| utöver de obligatoriska kurserna i årskurs 1-3 på respektive program\\. ${LETTER})$`,
    ),
  ],
  [
    "compulsory",
    new RegExp(
      `^Sökande från (?:följande program|nedanstående civilingenjörsprogram 300hp) uppfyller (?:alla )?(?:behörigheten|särskilda förkunskapskrav) utifrån de obligatoriska kurserna i (?:årskurs 1-3(?: på(?: respektive program)?)?|respektive programs? kandidatdel|respektive program),? utan ytterligare kurskrav(?::|\\.(?: ${LETTER})?)$`,
    ),
  ],
  ["regulations", new RegExp(`^De särskilda behörighetskraven ska kontrolleras, de framgår av ${REGS_REF}$`)],
  ["regulations", /^Följande program är ackrediterade:$/],
];

const NOTES = [
  new RegExp(
    `^För sökande från andra program på grundutbildningsnivå än de som anges nedan framgår de särskilda behörighetskraven av ${REGS_REF}$`,
  ),
  /^Är programmet ackrediterat omfattas det av förtur\.(?: Om ett högskoleingenjörs- eller kandidatprogram omfattas av förtur anges det nedan\.)?$/,
  /^\(Anmälan görs samtidigt till program och specialiseringen, på antagning\.se\)$/,
  /^Observera att (?:en |två )?av programmets specialiseringar har egna behörighetskrav, som anges längre ner\.$/,
  /^Observera:$/,
  /^Den generella regeln att ackreditering likställs med förtur gäller inte till programmet\. Programmets alternativa urvalsprocess innehåller flera moment och ingen sökande kan ges en förhandsbedömning\.$/,
  new RegExp(
    `^Programmet tillämpar ett alternativt urval baserat på skriftliga reflektioner, resumé samt intervju för samtliga sökande\\. För sökande från samtliga program på grundutbildningsnivå framgår de särskilda behörighetskraven av ${REGS_REF}$`,
  ),
  new RegExp(
    `^Programmet tillämpar ett alternativt urval baserat på ett personligt brev och en godkänd personlig intervju för samtliga sökande\\. För sökande från andra program på grundutbildningsnivå än de som anges nedan framgår de särskilda behörighetskraven av ${REGS_REF}$`,
  ),
  /^Programmet är inte ackrediterat av något civilingenjörs-\/arkitektprogram\.$/,
  /^\*\) kursregistrering kontroller(?:er)?as, undantag från kravet på slutrapporterad kurs i Ladok gäller endast för anmälan i tid till höstterminen \d{4} och vid studier i nominell studietakt\. Vid sen anmälan till höstterminen \d{4} ska kursen vara slutrapporterad\. Undantag från avklarad kurs upphör efter \d{4} och gäller inte för anmälan till höstterminen \d{4}\.$/,
];

const SAME_AS_PROGRAMME =
  /^Anmälan görs samtidigt till program och specialiseringen, på antagning\.se\. Den här specialiseringen är inte valbar senare\. De särskilda behörighetskraven är desamma som till programmet, se ovan\.$/;
const RECOMMENDED_LIST = /^Rekommenderade kurser (?:för )?samtliga sökande:$/;
const RECOMMENDED_INLINE = /^Rekommendera(?:de kurser|d kurs): (.+)$/;

const COURSE = new RegExp(`^(${CODE}\\*?(?:/${CODE}\\*?)*)\\s*(?:[-–]\\s*)?(\\S.*)$`);
const OR = new RegExp(`\\s+eller\\s+(?=${CODE})`);
const AND = new RegExp(`\\s+och\\s+(?=${CODE})`);
const PICK = /^(\d+) av (\d+) valfritt? från nedan kurser$/;
const ALTERNATIVES = /^(\d+) av följande (\d+) alternativ:$/;
const ALTERNATIVE = /^Alternativ (\d+):$/;

function mapAll<T, R>(items: readonly T[], fn: (item: T, index: number) => R | null): R[] | null {
  const out: R[] = [];
  for (let i = 0; i < items.length; i++) {
    const value = fn(items[i]!, i);
    if (value === null) return null;
    out.push(value);
  }
  return out;
}

function courseOf(text: string): GuideCourse | null {
  const match = COURSE.exec(text);
  return match ? { codes: match[1]!.replaceAll("*", "").split("/"), name: match[2]!, registration: match[1]!.includes("*") } : null;
}

function orLineOf(line: string): CourseRule | null {
  const courses = mapAll(line.split(OR), courseOf);
  if (!courses) return null;
  const rules = courses.map((c) => ({ kind: "course" as const, ...c }));
  return rules.length === 1 ? rules[0]! : { kind: "any", of: rules };
}

function alternativesOf(lines: readonly string[], count: number, total: number): CourseRule | null {
  const starts = lines.flatMap((line, i) => (ALTERNATIVE.test(line) ? [i] : []));
  if (starts.length !== total || starts[0] !== 0 || !starts.every((s, k) => ALTERNATIVE.exec(lines[s]!)?.[1] === String(k + 1)))
    return null;
  const of = mapAll(starts, (start, k) => ruleOf(lines.slice(start + 1, starts[k + 1] ?? lines.length)));
  return of && (count === 1 ? { kind: "any", of } : { kind: "atLeast", count, of });
}

function ruleOf(lines: readonly string[]): CourseRule | null {
  const terms: CourseRule[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i]!;
    const alts = ALTERNATIVES.exec(line);
    const pick = PICK.exec(line);
    if (alts) {
      const rule = alternativesOf(lines.slice(i + 1), Number(alts[1]), Number(alts[2]));
      if (!rule) return null;
      terms.push(rule);
      i = lines.length;
    } else if (pick) {
      const [count, total] = [Number(pick[1]), Number(pick[2])];
      const of = total >= 2 && i + 1 + total <= lines.length ? mapAll(lines.slice(i + 1, i + 1 + total), orLineOf) : null;
      if (!of) return null;
      terms.push({ kind: "atLeast", count, of });
      i += 1 + total;
    } else {
      const item = orLineOf(line);
      if (!item) return null;
      terms.push(item);
      i += 1;
    }
    if (i < lines.length) {
      if (!/^samt$/i.test(lines[i]!) || i + 1 >= lines.length) return null;
      i += 1;
    }
  }
  return terms.length === 0 ? null : terms.length === 1 ? terms[0]! : { kind: "all", of: terms };
}

const isLine = (rule: CourseRule) => rule.kind === "course" || (rule.kind === "any" && rule.of.every((r) => r.kind === "course"));
const alternativesText = (count: number, of: readonly CourseRule[]) =>
  [`${count} av följande ${of.length} alternativ:`, ...of.flatMap((r, i) => [`Alternativ ${i + 1}:`, ruleText(r)])].join("\n");

function ruleText(rule: CourseRule): string {
  switch (rule.kind) {
    case "course":
      return `${rule.codes.join("/")}${rule.registration ? "*" : ""} ${rule.name}`;
    case "all":
      return rule.of.map(ruleText).join("\nsamt\n");
    case "any":
      return isLine(rule) ? rule.of.map(ruleText).join(" eller ") : alternativesText(1, rule.of);
    case "atLeast":
      return rule.of.every(isLine)
        ? [`${rule.count} av ${rule.of.length} valfritt från nedan kurser`, ...rule.of.map(ruleText)].join("\n")
        : alternativesText(rule.count, rule.of);
  }
}

const comparable = (lines: readonly string[]) =>
  lines
    .map((line) =>
      space(line)
        .replace(new RegExp(`(${CODE}\\*?)\\s*[-–]?\\s*(?=[A-ZÅÄÖa-zåäö])`, "g"), "$1 ")
        .replace(/^samt$/i, "samt")
        .replace(/valfrit från/, "valfritt från"),
    )
    .join("\n");

/** Parses a course-requirement block only if it matches the grammar and round-trips back to the same words. */
export function requirementOf(lines: readonly string[]): CourseRule | null {
  const rule = ruleOf(lines.map(space));
  return rule && comparable(ruleText(rule).split("\n")) === comparable(lines) ? rule : null;
}

const PATH = /\(?för student som följer programp\w* mot (civilingenjörs|högskoleingenjörs)\w*\)?/;
const PATHS: Readonly<Record<string, GuideEntry["path"]>> = { civilingenjörs: "fiveYear", högskoleingenjörs: "threeYear" };
const KNOWN_PROGRAMME_PARTS = [
  PATH,
  /med villkorad ackreditering(?: \(för civilingenjörsexamen\))? för (?:specialiseringen|följande specialiseringar): (.+?)(?=\s*(?:–|$))/,
  /\backrediterat(?: \((?:för )?(?:civilingenjörs|arkitekt)examen\))?/,
  /\bförtur(?: \(platsgaranti\))?/,
];
const CREDITS = /\s*\((?:\d+ ?hp(?:\/\d+ ?hp)?|\d+\/\d+ ?hp)\)/g;
const DASHES = /^\s*-+\s*|\s*-+–\s*|\s+-+\s+|\s*–\s*/g;

function programmeOf(line: string) {
  const code = PROGRAMME_CODE.exec(line)![1]!;
  const plain = line.replace(CREDITS, "");
  const rest = plain.slice(plain.indexOf(`(${code})`) + code.length + 2).replace(DASHES, " – ");
  const leftover = KNOWN_PROGRAMME_PARTS.reduce((text, p) => text.replace(p, ""), rest);
  return { code, path: PATHS[PATH.exec(rest)?.[1] ?? ""] ?? null, known: /^[\s–,]*$/.test(leftover) };
}

interface Group {
  heading: { kind: HeadingKind | "words"; text: string } | null;
  programmes: string[];
  requirement: string[] | null;
  recommended: string[];
}

function admissionOf(group: Group, programme: string, requirement: string[] | null, known: boolean, stray: readonly string[]) {
  const fallbackText = [
    ...stray,
    ...(group.heading ? [group.heading.text] : []),
    programme,
    ...(group.requirement ? ["Kurskrav:", ...group.requirement] : []),
  ].join("\n");
  const words = (problem: string) => ({ admission: { kind: "words" as const, text: fallbackText }, problem });
  const kind = group.heading?.kind ?? "same";
  if (!known) return words(`its line says what the parser does not know: ${programme}`);
  if (kind === "words") return words("its heading is not one the parser knows");
  if (kind !== "same") {
    if (requirement) return words(`it is listed as ${kind} but has course requirements`);
    return { admission: stray.length ? { kind: "words" as const, text: fallbackText } : ({ kind } as Admission), problem: null };
  }
  if (!requirement) return words("it has no course requirements, nor a heading that says why");
  const rule = requirementOf(requirement);
  if (!rule) return words("its course requirements do not follow the guide's grammar");
  return {
    admission: stray.length ? { kind: "words" as const, text: fallbackText } : ({ kind: "courses" as const, rule } as Admission),
    problem: null,
  };
}

export function parseGuide(pages: readonly string[], corrections: readonly GuideCorrection[] = []) {
  const problems: string[] = [];
  const applied = new Set<GuideCorrection>();
  const masters: GuideMaster[] = [];
  for (const section of sectionsOf(guideLines(pages))) {
    const label = section.specialisation ? `${section.code} (${section.specialisation})` : section.code;
    const groups: Group[] = [];
    const recommended: string[] = [];
    const stray: string[] = [];
    let sameAsProgramme = false;
    let listingRecommended = false;

    for (const line of logicalLines(section.lines)) {
      const group = groups.at(-1);
      if (listingRecommended && STARTS_WITH_CODE.test(line)) {
        recommended.push(line);
        continue;
      }
      listingRecommended = false;
      if (NOTES.some((n) => n.test(line))) continue;
      if (SAME_AS_PROGRAMME.test(line)) {
        sameAsProgramme = true;
        continue;
      }
      const heading = HEADINGS.find(([, pattern]) => pattern.test(line));
      const inlineRec = RECOMMENDED_INLINE.exec(line);
      if (heading || line.startsWith("Sökande från ")) {
        groups.push({ heading: { kind: heading?.[0] ?? "words", text: line }, programmes: [], requirement: null, recommended: [] });
      } else if (isProgrammeLine(line)) {
        if (group && !group.requirement && (group.heading || group.programmes.length === 0)) group.programmes.push(line);
        else groups.push({ heading: null, programmes: [line], requirement: null, recommended: [] });
      } else if (line === "Kurskrav:" && group && group.programmes.length > 0 && !group.requirement) {
        group.requirement = [];
      } else if (RECOMMENDED_LIST.test(line)) {
        listingRecommended = true;
      } else if (inlineRec) {
        (group ? group.recommended : recommended).push(...inlineRec[1]!.split(AND));
      } else if (group?.requirement) {
        group.requirement.push(line);
      } else if (group && group.programmes.length > 0) {
        group.programmes[group.programmes.length - 1] += ` ${line}`;
      } else {
        stray.push(line);
      }
    }

    if (sameAsProgramme) {
      const programme = masters.find((m) => m.code === section.code && m.specialisation === null);
      if (!programme) throw new Error(`${label} defers to a programme the guide has no section for`);
      masters.push({ ...programme, specialisation: section.specialisation });
      continue;
    }
    const sectionRec = mapAll(recommended, courseOf);
    if (!sectionRec) problems.push(`${label}: its recommended courses do not read as courses`);
    if (stray.length > 0) problems.push(`${label}: it says what the parser cannot place: ${stray.join(" ")}`);
    const sectionFixes = corrections.filter((c) => c.master === section.code && c.specialisation === section.specialisation);
    const seen = new Set<string>();
    const entries: GuideEntry[] = groups.flatMap((group) => {
      if (group.programmes.length === 0) problems.push(`${label}: a heading lists no programmes: ${group.heading?.text ?? ""}`);
      const groupRec = mapAll(group.recommended, courseOf);
      return group.programmes.map((line) => {
        const { code, path, known } = programmeOf(line);
        const fixes = sectionFixes.filter((c) => c.programme === code && group.requirement?.includes(c.guide));
        for (const fix of fixes) applied.add(fix);
        const fixedReq = group.requirement?.map((l) => fixes.find((f) => f.guide === l)?.corrected ?? l) ?? null;
        const { admission, problem } = admissionOf(group, line, fixedReq, known, stray);
        if (problem) problems.push(`${label} ${code}: ${problem}`);
        if (!groupRec) problems.push(`${label} ${code}: its recommended courses do not read as courses`);
        const key = `${code}:${path}`;
        if (seen.has(key)) problems.push(`${label} ${code}: the guide names it twice`);
        seen.add(key);
        return {
          programme: code,
          path,
          admission,
          recommended: groupRec ?? [],
          corrections: fixes.map(({ guide, corrected }) => ({ guide, corrected })),
        };
      });
    });
    masters.push({ code: section.code, specialisation: section.specialisation, entries, recommended: sectionRec ?? [] });
  }
  return { masters, problems, unused: corrections.filter((c) => !applied.has(c)) };
}

async function fetchOk(url: string) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`GET ${url}: ${response.status} ${response.statusText}`);
  return response;
}

const nameWords = (name: string) => space(normalize(name).replace(/[^a-z0-9]+/g, " "));
const sameName = (a: string, b: string) => nameWords(a).includes(nameWords(b)) || nameWords(b).includes(nameWords(a));

async function main() {
  const env = z
    .object({
      PAGE_URL: z
        .url()
        .default("https://www.chalmers.se/utbildning/dina-studier/rattigheter-och-skyldigheter/antagningsordning-for-grundutbildningen/"),
      OUT_FILE: z.string().default("data/eligibility.json"),
      NAMES_FILE: z.string().default("data/names.json"),
      CORRECTIONS_FILE: z.string().default("data/eligibility-corrections.json"),
    })
    .parse(process.env);
  const [names, corrections, html] = await Promise.all([
    readJson(env.NAMES_FILE, namesFileSchema),
    readJson(env.CORRECTIONS_FILE, guideCorrectionsFileSchema),
    (await fetchOk(env.PAGE_URL)).text(),
  ]);
  const docs = await Promise.all(
    documentLinks(html, env.PAGE_URL).map(async (url) => {
      const pdf = await getDocumentProxy(new Uint8Array(await (await fetchOk(url)).arrayBuffer()), { verbosity: 0 });
      const { text: pages } = await extractText(pdf, { mergePages: false });
      return { url, pages, year: guideYear(pages) };
    }),
  );
  const guide = docs
    .filter((d) => d.year !== null)
    .toSorted((a, b) => a.year!.localeCompare(b.year!))
    .at(-1);
  if (!guide) throw new Error(`${env.PAGE_URL} links to no eligibility guide among ${docs.length} documents`);

  console.log(`Reading the eligibility guide for ${guide.year} from ${guide.url}`);
  const { masters, problems, unused } = parseGuide(guide.pages, corrections);
  for (const problem of problems) console.warn(`Not checked: ${problem}`);
  for (const { master, programme, guide: line } of unused) {
    console.warn(`Correction not applied: ${master} ${programme}: the guide no longer says "${line}"`);
  }
  const byCode = new Map(names.courses.map(({ code, en, sv }) => [code, { en, sv }]));
  const courses = guideCourses(masters);
  const unknownCodes = [...new Set(courses.flatMap(({ codes }) => codes.filter((c) => !byCode.has(c))))].toSorted();
  if (unknownCodes.length) console.warn(`Codes chalmers.se has not named since 2021/2022: ${unknownCodes.join(", ")}`);
  for (const warning of new Set(
    courses.flatMap(({ codes, name }) =>
      codes.flatMap((c) => {
        const known = byCode.get(c);
        return !known || sameName(known.sv, name) || sameName(known.en, name) ? [] : [`${c} ${name}: chalmers.se names it ${known.sv}`];
      }),
    ),
  )) {
    console.warn(`Course: ${warning}`);
  }
  const unknownProgs = [...new Set(masters.flatMap((m) => m.entries.map((e) => e.programme)))].filter((c) => !names.programmes[c]);
  if (unknownProgs.length) console.warn(`Programmes chalmers.se does not name: ${unknownProgs.join(", ")}`);

  await writeJsonLines(env.OUT_FILE, { academicYear: guide.year!, source: guide.url }, "masters", masters);
  const entries = masters.reduce((sum, m) => sum + m.entries.length, 0);
  console.log(`Wrote ${masters.length} master's programmes with ${entries} programmes' requirements to ${env.OUT_FILE}`);
}

if (import.meta.main) await main();
