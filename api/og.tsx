/**
 * The link preview image of a course page, at `/api/og?code=<code>`. Satori supports a subset of CSS (every element
 * with more than one child needs `display: flex`, and colours cannot read CSS variables). The components live in this
 * file because Vercel's file tracing follows `.ts` imports but not `.tsx` imports.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { ReactNode } from "react";
import { toCatalogCourse } from "../src/domain/catalog.ts";
import { RECENT_YEARS } from "../src/domain/course-stats.ts";
import { ANSWER_SCALE, answerFrequencies } from "../src/domain/evaluation.ts";
import { GRADES } from "../src/domain/grades.ts";
import { snapshotSchema, type CourseSummary } from "../src/domain/snapshot.ts";
import type { Frequencies } from "../src/domain/spread.ts";
import { distributionMark } from "../src/lib/distribution-mark.ts";
import { FORMATS } from "../src/lib/format.ts";
import { GRADE_COLOURS } from "../src/lib/grade-colours.ts";
import { COURSE_IMAGE_SIZE } from "../src/lib/page-meta.ts";

const FORMAT = FORMATS.en;
const FOREGROUND_RGB = "10, 10, 10";
const FOREGROUND = `rgb(${FOREGROUND_RGB})`;
const MUTED = "#737373";
const BAR = { height: 40, radius: 8, tickWidth: 6, tickOverhang: 8 };

function GradeBar({ grades }: { grades: CourseSummary["recentGrades"] }) {
  return (
    <div style={{ display: "flex", gap: 4, overflow: "hidden", borderRadius: BAR.radius }}>
      {GRADES.filter((g) => grades[g] > 0).map((grade) => (
        <div key={grade} style={{ height: BAR.height, flexGrow: grades[grade], flexBasis: 0, backgroundColor: GRADE_COLOURS[grade] }} />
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
        height: BAR.height,
        borderRadius: BAR.radius,
        backgroundColor: `rgba(${FOREGROUND_RGB}, 0.1)`,
        backgroundImage: `linear-gradient(to right, ${gradient.join(", ")})`,
      }}
    >
      {median !== null && (
        <div
          style={{
            position: "absolute",
            top: -BAR.tickOverhang,
            bottom: -BAR.tickOverhang,
            left: `${median}%`,
            marginLeft: -BAR.tickWidth / 2,
            width: BAR.tickWidth,
            borderRadius: BAR.tickWidth / 2,
            backgroundColor: FOREGROUND,
          }}
        />
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  unit,
  chart,
  missing,
}: {
  label: string;
  value: string;
  unit?: string;
  chart: ReactNode;
  missing: string;
}) {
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

function CourseImage({ course, programme }: { course: CourseSummary; programme: string | null }) {
  const { code, name, recentGrades, surveyAnswers, passRate, rating } = toCatalogCourse(course);
  const overallAnswers = surveyAnswers.overall;
  return (
    <div
      style={{
        ...COURSE_IMAGE_SIZE,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        backgroundColor: "white",
        color: FOREGROUND,
        fontFamily: "Geist",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <span style={{ fontSize: 30 }}>{[code, programme].filter(Boolean).join(" · ")}</span>
        <span style={{ display: "block", fontSize: 64, fontWeight: 600, letterSpacing: -2, lineHeight: 1.1, lineClamp: 2 }}>{name}</span>
      </div>
      <div style={{ display: "flex", gap: 96 }}>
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

/** Files read at run time (`includeFiles` in vercel.json must match). Satori needs static WOFF rather than variable WOFF2. */
const FILES = {
  snapshot: "public/data/index.json",
  regular: "node_modules/@fontsource/geist/files/geist-latin-400-normal.woff",
  semibold: "node_modules/@fontsource/geist/files/geist-latin-600-normal.woff",
};

const read = (file: string) => readFile(path.join(process.cwd(), file));

async function load() {
  const [snapshot, regular, semibold] = await Promise.all([read(FILES.snapshot), read(FILES.regular), read(FILES.semibold)]);
  return {
    snapshot: snapshotSchema.parse(JSON.parse(snapshot.toString())),
    fonts: [
      { name: "Geist", data: regular, weight: 400 as const },
      { name: "Geist", data: semibold, weight: 600 as const },
    ],
  };
}

let loaded: ReturnType<typeof load> | undefined;

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (!code) return new Response("Missing course code", { status: 400 });
  const { snapshot, fonts } = await (loaded ??= load());
  const course = snapshot.courses.find((c) => c.code === code);
  if (!course) return new Response("No such course", { status: 404 });
  const programme = course.programme && (snapshot.programmes[course.programme]?.name ?? course.programme);
  const svg = await satori(<CourseImage course={course} programme={programme} />, { ...COURSE_IMAGE_SIZE, fonts });
  const png = new Resvg(svg).render().asPng();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
  });
}
