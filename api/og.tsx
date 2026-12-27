/**
 * The link preview images of course pages, at `/api/og?code=<code>`, and of the wrapped page, at `/api/og?wrapped=<year>`.
 * The page's HTML adds a `v` parameter that changes
 * with each build, so caches keep an image for as long as its URL is in use.
 *
 * Satori draws the image and supports a subset of CSS: every element with more than one child needs `display: flex`,
 * and colours cannot read the theme's CSS variables. The components live in this file because Vercel's file tracing
 * follows imports of `.ts` files but not of `.tsx` files.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { ReactNode } from "react";
import { toCatalogCourse } from "../src/domain/catalog.ts";
import { RECENT_YEARS } from "../src/domain/course-stats.ts";
import { attemptsOf, GRADES } from "../src/domain/grades.ts";
import { snapshotSchema, type CourseSummary } from "../src/domain/snapshot.ts";
import { ANSWER_SCALE, answerFrequencies } from "../src/domain/evaluation.ts";
import type { Frequencies } from "../src/domain/spread.ts";
import { WRAPPED_YEAR, wrappedSchema, type Wrapped } from "../src/domain/wrapped.ts";
import { QUESTION_COUNT } from "../src/domain/wrapped-exam.ts";
import { distributionMark } from "../src/lib/distribution-mark.ts";
import { FORMATS } from "../src/lib/format.ts";
import { GRADE_COLOURS } from "../src/lib/grade-colours.ts";
import { en } from "../src/lib/i18n/en.ts";
import { DRAWN_IMAGE_SIZE, SITE_NAME } from "../src/lib/page-meta.ts";
import { GLYPH_HEIGHT, GLYPH_WIDTH, PEN_GLYPHS, PEN_LOOPS, type PenGlyph } from "../src/lib/pen-strokes.ts";

/** Link previews know no language, so the image is in English, like the page meta the build writes. */
const FORMAT = FORMATS.en;

const FOREGROUND_RGB = "10, 10, 10";
const FOREGROUND = `rgb(${FOREGROUND_RGB})`;
const MUTED = "#737373";
const TRACK = `rgba(${FOREGROUND_RGB}, 0.1)`;

const PADDING = 72;
const COLUMN_GAP = 96;
const BAR_HEIGHT = 40;
const BAR_RADIUS = 8;
const TICK_WIDTH = 6;
const TICK_OVERHANG = 8;
/** Grade distribution as one bar, U first. Like the site's bar, only its outer corners are round. */
function GradeBar({ grades }: { grades: CourseSummary["recentGrades"] }) {
  const present = GRADES.filter((grade) => grades[grade] > 0);
  return (
    <div style={{ display: "flex", gap: 4, overflow: "hidden", borderRadius: BAR_RADIUS }}>
      {present.map((grade) => (
        <div key={grade} style={{ height: BAR_HEIGHT, flexGrow: grades[grade], flexBasis: 0, backgroundColor: GRADE_COLOURS[grade] }} />
      ))}
    </div>
  );
}

/** The course page's distribution mark, with `rgba` in place of `color-mix`, which Satori cannot draw. */
function DistributionMark({ frequencies, min, max }: { frequencies: Frequencies; min: number; max: number }) {
  const { stops, median } = distributionMark(frequencies, min, max);
  const gradient = stops.map(({ at, shade }) => `rgba(${FOREGROUND_RGB}, ${shade}) ${at}%`);
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        height: BAR_HEIGHT,
        borderRadius: BAR_RADIUS,
        backgroundColor: TRACK,
        backgroundImage: `linear-gradient(to right, ${gradient.join(", ")})`,
      }}
    >
      {median !== null && (
        <div
          style={{
            position: "absolute",
            top: -TICK_OVERHANG,
            bottom: -TICK_OVERHANG,
            left: `${median}%`,
            marginLeft: -TICK_WIDTH / 2,
            width: TICK_WIDTH,
            borderRadius: TICK_WIDTH / 2,
            backgroundColor: FOREGROUND,
          }}
        />
      )}
    </div>
  );
}

interface MetricProps {
  label: string;
  value: string;
  unit?: string;
  /** Drawn below the value, or null to say why there is no value. */
  chart: ReactNode;
  missing: string;
}

/** One headline number over the chart it comes from. */
function Metric({ label, value, unit, chart, missing }: MetricProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0 }}>
      <span style={{ fontSize: 30, color: MUTED }}>{label}</span>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, marginBottom: 24 }}>
        <span style={{ fontSize: 112, fontWeight: 600, letterSpacing: -4, lineHeight: 1 }}>{value}</span>
        {unit && <span style={{ fontSize: 44, color: MUTED, lineHeight: 1, marginBottom: 4 }}>{unit}</span>}
      </div>
      {chart ?? <span style={{ fontSize: 28, color: MUTED }}>{missing}</span>}
    </div>
  );
}

interface CourseImageProps {
  course: CourseSummary;
  programme: string | null;
}

/**
 * What a shared link most needs to answer: how hard the course is and what students think of it.
 */
function CourseImage({ course, programme }: CourseImageProps) {
  const { code, name, recentGrades, surveyAnswers, passRate, rating } = toCatalogCourse(course);
  const overallAnswers = surveyAnswers.overall;
  return (
    <div
      style={{
        ...DRAWN_IMAGE_SIZE,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: PADDING,
        backgroundColor: "white",
        color: FOREGROUND,
        fontFamily: "Geist",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <span style={{ fontSize: 30 }}>{[code, programme].filter(Boolean).join(" · ")}</span>
        <span style={{ display: "block", fontSize: 64, fontWeight: 600, letterSpacing: -2, lineHeight: 1.1, lineClamp: 2 }}>{name}</span>
      </div>

      <div style={{ display: "flex", gap: COLUMN_GAP }}>
        <Metric
          label={`Pass rate, last ${RECENT_YEARS} years`}
          value={FORMAT.percent(passRate)}
          chart={passRate === null ? null : <GradeBar grades={recentGrades} />}
          missing="No recent exam results"
        />
        <Metric
          label="Student rating"
          value={FORMAT.score(rating)}
          unit={rating === null ? undefined : `/ ${ANSWER_SCALE.max}`}
          chart={overallAnswers && <DistributionMark frequencies={answerFrequencies(overallAnswers)} {...ANSWER_SCALE} />}
          missing="Too few survey answers"
        />
      </div>
    </div>
  );
}

const PAPER = "#fffefa";
const PAPER_LINE = "#d5e0ea";
const PEN = "#d11432";
const RULE = "#d4d4d4";
const SQUARE = 30;
const SHEET_EDGES = [24, 16, 8];

/** One character in the marker's handwriting. */
function PenCharacter({ character, height }: { character: PenGlyph; height: number }) {
  return (
    <svg width={(height * GLYPH_WIDTH) / GLYPH_HEIGHT} height={height} viewBox={`-3 -3 ${GLYPH_WIDTH + 6} ${GLYPH_HEIGHT + 6}`}>
      {PEN_GLYPHS[character].map((stroke) => (
        <path key={stroke} d={stroke} fill="none" stroke={PEN} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** A column of the cover's table of points. */
function PointsColumn({ label, isLast, children }: { label: string; isLast?: boolean; children?: ReactNode }) {
  return (
    <div
      style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0, borderRight: isLast ? "none" : `2px solid ${RULE}` }}
    >
      <span
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "8px 0",
          fontSize: 24,
          color: MUTED,
          borderBottom: `2px solid ${RULE}`,
        }}
      >
        {label}
      </span>
      <div style={{ display: "flex", height: 84, alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
}

/** The exam's cover sheet with the grade still open, since the one who opens the link is to get it. */
function WrappedImage({ wrapped }: { wrapped: Wrapped }) {
  const t = en.wrapped;
  const { round } = PEN_LOOPS;
  const sheet = {
    position: "absolute",
    left: 96,
    top: 56,
    width: 984,
    height: 508,
    backgroundColor: PAPER,
    border: `2px solid ${RULE}`,
  } as const;
  return (
    <div
      style={{
        ...DRAWN_IMAGE_SIZE,
        display: "flex",
        position: "relative",
        backgroundColor: "white",
        backgroundImage: `linear-gradient(to right, ${PAPER_LINE} 1px, transparent 1px), linear-gradient(to bottom, ${PAPER_LINE} 1px, transparent 1px)`,
        backgroundSize: `${SQUARE}px ${SQUARE}px`,
        color: FOREGROUND,
        fontFamily: "Geist",
      }}
    >
      {SHEET_EDGES.map((offset) => (
        <div key={offset} style={{ ...sheet, left: sheet.left + offset, top: sheet.top + offset }} />
      ))}
      <div style={{ ...sheet, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "40px 52px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 34 }}>{SITE_NAME}</span>
            <span style={{ fontSize: 112, fontWeight: 600, letterSpacing: -4, lineHeight: 1.05 }}>{t.papers.regular}</span>
            <span style={{ fontSize: 50 }}>{t.subject(wrapped.year)}</span>
          </div>
          <div style={{ display: "flex", position: "relative", width: 220, height: 220, alignItems: "center", justifyContent: "center" }}>
            <svg width={220} height={220} viewBox={`0 0 ${round.width} ${round.height}`} style={{ position: "absolute", top: 0, left: 0 }}>
              <path d={round.path} fill="none" stroke={PEN} strokeWidth={3} strokeLinecap="round" />
            </svg>
            <PenCharacter character="?" height={120} />
          </div>
        </div>
        <div style={{ display: "flex", border: `2px solid ${RULE}` }}>
          {Array.from({ length: QUESTION_COUNT }, (_, i) => (
            <PointsColumn key={i} label={String(i + 1)} />
          ))}
          <PointsColumn label={t.total} />
          <PointsColumn label={t.grade} isLast />
        </div>
        <span style={{ fontSize: 28, color: MUTED }}>{`${t.basis} ${t.basisValue(attemptsOf(wrapped.grades), wrapped.through)}`}</span>
      </div>
    </div>
  );
}

/** Files the function reads at run time. `includeFiles` in vercel.json must match them. */
const FILES = {
  snapshot: "public/data/index.json",
  wrapped: `public/data/wrapped-${WRAPPED_YEAR}.json`,
  /** Satori needs WOFF or TTF, so the static Geist files rather than the variable WOFF2 the site uses. */
  regular: "node_modules/@fontsource/geist/files/geist-latin-400-normal.woff",
  semibold: "node_modules/@fontsource/geist/files/geist-latin-600-normal.woff",
};

const CACHE_FOREVER = "public, max-age=31536000, s-maxage=31536000, immutable";

const read = (file: string) => readFile(path.join(process.cwd(), file));

async function loadFonts() {
  const [regular, semibold] = await Promise.all([read(FILES.regular), read(FILES.semibold)]);
  return [
    { name: "Geist", data: regular, weight: 400 as const },
    { name: "Geist", data: semibold, weight: 600 as const },
  ];
}

const loadSnapshot = async () => snapshotSchema.parse(JSON.parse((await read(FILES.snapshot)).toString()));
const loadWrapped = async () => wrappedSchema.parse(JSON.parse((await read(FILES.wrapped)).toString()));

/** Each loads on the first request that needs it, and stays for the life of the instance. Each deploy starts new instances. */
const loaded: {
  fonts?: ReturnType<typeof loadFonts>;
  snapshot?: ReturnType<typeof loadSnapshot>;
  wrapped?: ReturnType<typeof loadWrapped>;
} = {};

async function draw(image: ReactNode) {
  const fonts = await (loaded.fonts ??= loadFonts());
  const svg = await satori(image, { ...DRAWN_IMAGE_SIZE, fonts });
  const png = new Resvg(svg).render().asPng();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": CACHE_FOREVER } });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("wrapped") === String(WRAPPED_YEAR)) {
    return draw(<WrappedImage wrapped={await (loaded.wrapped ??= loadWrapped())} />);
  }
  const code = searchParams.get("code");
  if (code === null) return new Response("Missing course code", { status: 400 });
  const snapshot = await (loaded.snapshot ??= loadSnapshot());
  const course = snapshot.courses.find((c) => c.code === code);
  if (!course) return new Response("No such course", { status: 404 });
  const programme = course.programme && (snapshot.programmes[course.programme]?.name ?? course.programme);
  return draw(<CourseImage course={course} programme={programme} />);
}
